//! Owns the sing-box core process: validates and applies configs, starts,
//! stops and restarts the core, and streams its logs and traffic to the UI.
//!
//! sing-box on Windows has no in-process reload (SIGHUP does not exist), so
//! applying a config means `sing-box check` followed by a process restart.
//! Runtime switches (group selection, clash mode) go through the Clash API
//! and never restart anything.

use std::collections::VecDeque;
use std::fs;
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};

use crate::clash::{self, Controller};
use crate::platform;

const LOG_CAPACITY: usize = 2000;
const CORE_EXE: &str = if cfg!(windows) { "sing-box.exe" } else { "sing-box" };
pub const ELEVATION_REQUIRED: &str = "TUN 入站需要管理员权限";

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    running: bool,
    pid: Option<u32>,
    version: Option<String>,
    core_path: Option<String>,
    core_override: Option<String>,
    /// Version of the bundled / auto-discovered core, so the UI can tell a
    /// downloadable release apart from the one already shipped.
    default_core_version: Option<String>,
    data_dir: String,
    has_config: bool,
    uses_tun: bool,
    elevated: bool,
    started_at: Option<u64>,
    last_exit: Option<String>,
    controller: Option<Controller>,
    /// Release asset architecture: amd64 / arm64 / 386.
    arch: &'static str,
    deprecated_env: Vec<String>,
}

#[derive(Default)]
struct Inner {
    child: Option<Child>,
    generation: u64,
    controller: Option<Controller>,
    started_at: Option<u64>,
    last_exit: Option<String>,
}

pub struct Kernel {
    app: AppHandle,
    data_dir: PathBuf,
    /// Serializes apply/start/stop so two restarts never interleave.
    op: Mutex<()>,
    inner: Mutex<Inner>,
    logs: Mutex<VecDeque<String>>,
    /// Total lines ever logged, to slice out the current run's output.
    log_total: Mutex<u64>,
    core_override: Mutex<Option<PathBuf>>,
    /// Deprecated features the user chose to keep using: each name becomes
    /// `ENABLE_DEPRECATED_<NAME>=true` for check and run. Newer cores
    /// (notably alphas) refuse impending deprecations without it.
    deprecated_env: Mutex<Vec<String>>,
    version_cache: Mutex<std::collections::HashMap<PathBuf, String>>,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn hidden_command(program: &Path) -> Command {
    let mut command = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(platform::CORE_CREATION_FLAGS);
    }
    command
}

fn release_arch() -> &'static str {
    match std::env::consts::ARCH {
        "aarch64" => "arm64",
        "x86" => "386",
        _ => "amd64",
    }
}

/// Windows 10+ ships bsdtar, which unpacks zip archives; avoids a zip crate.
fn extract_zip(zip: &Path, into: &Path) -> Result<(), String> {
    let tar = if cfg!(windows) {
        PathBuf::from(std::env::var_os("SystemRoot").unwrap_or_else(|| r"C:\Windows".into())).join("System32").join("tar.exe")
    } else {
        PathBuf::from("tar")
    };
    let output = hidden_command(&tar).arg("-xf").arg(zip).arg("-C").arg(into).output().map_err(|error| format!("无法解压：{error}"))?;
    if output.status.success() {
        Ok(())
    } else {
        Err(format!("解压失败：{}", String::from_utf8_lossy(&output.stderr).trim()))
    }
}

/// Paths from resource_dir() are verbatim (`\\?\C:\...`); show them plainly.
fn display_path(path: &Path) -> String {
    let text = path.display().to_string();
    text.strip_prefix(r"\\?\").map(str::to_owned).unwrap_or(text)
}

fn random_secret() -> String {
    let mut bytes = [0u8; 16];
    if getrandom::getrandom(&mut bytes).is_err() {
        let seed = now_ms() ^ (std::process::id() as u64) << 32;
        bytes[..8].copy_from_slice(&seed.to_le_bytes());
    }
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn free_loopback_port() -> Result<u16, String> {
    std::net::TcpListener::bind("127.0.0.1:0")
        .and_then(|listener| listener.local_addr())
        .map(|address| address.port())
        .map_err(|error| format!("无法分配本地端口：{error}"))
}

fn uses_tun(config: &Value) -> bool {
    config["inbounds"]
        .as_array()
        .is_some_and(|inbounds| inbounds.iter().any(|inbound| inbound["type"] == "tun"))
}

/// Reads the Clash API address the core will listen on. Wildcard listens
/// are reached over loopback.
fn controller_from(config: &Value) -> Option<Controller> {
    let api = config.get("experimental")?.get("clash_api")?;
    let address = api.get("external_controller")?.as_str()?.trim();
    if address.is_empty() {
        return None;
    }
    let address = address
        .strip_prefix("0.0.0.0:")
        .map(|port| format!("127.0.0.1:{port}"))
        .or_else(|| address.strip_prefix("[::]:").map(|port| format!("[::1]:{port}")))
        .or_else(|| address.strip_prefix(':').map(|port| format!("127.0.0.1:{port}")))
        .unwrap_or_else(|| address.to_owned());
    Some(Controller {
        base: format!("http://{address}"),
        secret: api.get("secret").and_then(Value::as_str).unwrap_or_default().to_owned(),
    })
}

/// The desktop client needs a control channel. Keep the user's own
/// clash_api when the config has one; otherwise add a private loopback one
/// with a random secret. The generated config itself never contains it.
fn ensure_controller(config: &mut Value) -> Result<(), String> {
    if controller_from(config).is_some() {
        return Ok(());
    }
    let root = config.as_object_mut().ok_or("配置根节点必须是对象")?;
    let experimental = root.entry("experimental").or_insert_with(|| json!({}));
    let experimental = experimental.as_object_mut().ok_or("experimental 必须是对象")?;
    let port = free_loopback_port()?;
    experimental.insert(
        "clash_api".into(),
        json!({ "external_controller": format!("127.0.0.1:{port}"), "secret": random_secret() }),
    );
    Ok(())
}

impl Kernel {
    pub fn new(app: AppHandle) -> Result<Self, String> {
        let data_dir = app.path().app_data_dir().map_err(|error| error.to_string())?;
        fs::create_dir_all(data_dir.join("work")).map_err(|error| error.to_string())?;
        let core_override = fs::read_to_string(data_dir.join("desktop.json"))
            .ok()
            .and_then(|text| serde_json::from_str::<Value>(&text).ok())
            .and_then(|value| value["corePath"].as_str().map(PathBuf::from));
        Ok(Self {
            app,
            data_dir,
            op: Mutex::new(()),
            inner: Mutex::new(Inner::default()),
            logs: Mutex::new(VecDeque::new()),
            log_total: Mutex::new(0),
            core_override: Mutex::new(core_override),
            version_cache: Mutex::new(Default::default()),
            deprecated_env: Mutex::new(Vec::new()),
        })
    }

    fn config_path(&self) -> PathBuf {
        self.data_dir.join("config.json")
    }

    fn work_dir(&self) -> PathBuf {
        self.data_dir.join("work")
    }

    pub fn data_dir(&self) -> &Path {
        &self.data_dir
    }

    // ---- core binary -------------------------------------------------

    fn locate_core(&self) -> Option<PathBuf> {
        if let Some(path) = lock(&self.core_override).clone() {
            return path.is_file().then_some(path);
        }
        self.locate_default_core()
    }

    /// The bundled / auto-discovered core, ignoring any override.
    fn locate_default_core(&self) -> Option<PathBuf> {
        let mut candidates = Vec::new();
        if let Ok(resources) = self.app.path().resource_dir() {
            candidates.push(resources.join("core").join(CORE_EXE));
        }
        if let Some(exe_dir) = std::env::current_exe().ok().and_then(|exe| exe.parent().map(Path::to_path_buf)) {
            candidates.push(exe_dir.join("core").join(CORE_EXE));
            candidates.push(exe_dir.join(CORE_EXE));
        }
        if cfg!(debug_assertions) {
            candidates.push(Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join("core").join(CORE_EXE));
        }
        candidates.push(self.data_dir.join(CORE_EXE));
        if let Some(paths) = std::env::var_os("PATH") {
            candidates.extend(std::env::split_paths(&paths).map(|dir| dir.join(CORE_EXE)));
        }
        candidates.into_iter().find(|path| path.is_file())
    }

    fn core_or_error(&self) -> Result<PathBuf, String> {
        self.locate_core().ok_or_else(|| {
            format!("未找到 {CORE_EXE}。请放到程序目录的 core 子目录，或在客户端页指定内核路径。")
        })
    }

    fn core_version(&self, core: &Path) -> Option<String> {
        if let Some(version) = lock(&self.version_cache).get(core) {
            return Some(version.clone());
        }
        let output = hidden_command(core).arg("version").output().ok()?;
        let text = String::from_utf8_lossy(&output.stdout);
        let version = text.lines().next()?.trim().strip_prefix("sing-box version ")?.to_owned();
        lock(&self.version_cache).insert(core.to_path_buf(), version.clone());
        Some(version)
    }

    fn core_command(&self, core: &Path) -> Command {
        let mut command = hidden_command(core);
        for name in lock(&self.deprecated_env).iter() {
            command.env(format!("ENABLE_DEPRECATED_{name}"), "true");
        }
        command
    }

    pub fn set_deprecated_env(&self, names: Vec<String>) {
        let names = names
            .into_iter()
            .map(|name| name.trim().to_ascii_uppercase())
            .filter(|name| !name.is_empty() && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_'))
            .collect();
        *lock(&self.deprecated_env) = names;
    }

    // ---- installed cores (data_dir/cores/<version>/sing-box.exe) ------

    fn cores_dir(&self) -> PathBuf {
        self.data_dir.join("cores")
    }

    pub fn installed_cores(&self) -> Vec<Value> {
        let mut cores: Vec<Value> = fs::read_dir(self.cores_dir())
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|entry| {
                let path = entry.path().join(CORE_EXE);
                path.is_file().then(|| json!({ "version": entry.file_name().to_string_lossy(), "path": display_path(&path) }))
            })
            .collect();
        cores.sort_by(|a, b| b["version"].as_str().cmp(&a["version"].as_str()));
        cores
    }

    /// Download an official release from SagerNet/sing-box on GitHub and
    /// unpack it to `cores/<version>/`. Emits `core://download` progress.
    pub fn install_core(&self, version: &str) -> Result<Value, String> {
        let valid = !version.is_empty() && version.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-');
        if !valid {
            return Err(format!("invalid version: {version}"));
        }
        let asset = format!("sing-box-{version}-windows-{}", release_arch());
        let url = format!("https://github.com/SagerNet/sing-box/releases/download/v{version}/{asset}.zip");
        let target_dir = self.cores_dir().join(version);
        let staging = self.cores_dir().join(format!(".{version}.download"));
        let _ = fs::remove_dir_all(&staging);
        fs::create_dir_all(&staging).map_err(|error| error.to_string())?;
        let result = (|| {
            let zip = staging.join("core.zip");
            clash::download(&url, &zip, |received, total| {
                let _ = self.app.emit("core://download", json!({ "version": version, "received": received, "total": total }));
            })?;
            extract_zip(&zip, &staging)?;
            let exe = staging.join(&asset).join(CORE_EXE);
            if !exe.is_file() {
                return Err("压缩包中没有 sing-box.exe".to_owned());
            }
            let _ = fs::remove_dir_all(&target_dir);
            fs::create_dir_all(&target_dir).map_err(|error| error.to_string())?;
            fs::rename(&exe, target_dir.join(CORE_EXE)).map_err(|error| error.to_string())
        })();
        let _ = fs::remove_dir_all(&staging);
        result?;
        let path = target_dir.join(CORE_EXE);
        self.log(format!("[desktop] 已安装 sing-box {version}"));
        Ok(json!({ "version": version, "path": display_path(&path) }))
    }

    pub fn remove_core(&self, version: &str) -> Result<(), String> {
        let dir = self.cores_dir().join(version);
        if !dir.starts_with(self.cores_dir()) || version.contains(['/', '\\']) || version.starts_with('.') {
            return Err("invalid version".into());
        }
        let exe = dir.join(CORE_EXE);
        let in_use = lock(&self.inner).child.is_some() && self.locate_core().as_deref() == Some(exe.as_path());
        if in_use {
            return Err("该内核正在运行，请先断开".into());
        }
        if lock(&self.core_override).as_deref() == Some(exe.as_path()) {
            self.set_core_override(None)?;
        }
        fs::remove_dir_all(&dir).map_err(|error| error.to_string())
    }

    pub fn set_core_override(&self, path: Option<String>) -> Result<Status, String> {
        let path = path.map(|value| value.trim().trim_matches('"').to_owned()).filter(|value| !value.is_empty());
        if let Some(value) = &path {
            if !Path::new(value).is_file() {
                return Err(format!("文件不存在：{value}"));
            }
        }
        let settings = json!({ "corePath": path });
        fs::write(self.data_dir.join("desktop.json"), settings.to_string()).map_err(|error| error.to_string())?;
        *lock(&self.core_override) = path.map(PathBuf::from);
        Ok(self.status())
    }

    // ---- status and logs ---------------------------------------------

    pub fn status(&self) -> Status {
        let core = self.locate_core();
        let version = core.as_deref().and_then(|path| self.core_version(path));
        let default_core_version = self.locate_default_core().and_then(|path| self.core_version(&path));
        let config = fs::read_to_string(self.config_path()).ok().and_then(|text| serde_json::from_str::<Value>(&text).ok());
        let inner = lock(&self.inner);
        Status {
            running: inner.child.is_some(),
            pid: inner.child.as_ref().map(Child::id),
            version,
            core_path: core.as_deref().map(display_path),
            core_override: lock(&self.core_override).as_deref().map(display_path),
            default_core_version,
            data_dir: display_path(&self.data_dir),
            has_config: config.is_some(),
            uses_tun: config.as_ref().is_some_and(uses_tun),
            elevated: platform::is_elevated(),
            started_at: inner.started_at,
            last_exit: inner.last_exit.clone(),
            controller: inner.controller.clone(),
            arch: release_arch(),
            deprecated_env: lock(&self.deprecated_env).clone(),
        }
    }

    fn emit_status(&self) {
        let _ = self.app.emit("kernel://status", self.status());
    }

    pub fn log(&self, line: impl Into<String>) {
        let line = line.into();
        {
            let mut logs = lock(&self.logs);
            logs.push_back(line.clone());
            while logs.len() > LOG_CAPACITY {
                logs.pop_front();
            }
            *lock(&self.log_total) += 1;
        }
        let _ = self.app.emit("kernel://log", line);
    }

    pub fn logs(&self) -> Vec<String> {
        lock(&self.logs).iter().cloned().collect()
    }

    pub fn clear_logs(&self) {
        lock(&self.logs).clear();
    }

    fn log_count(&self) -> u64 {
        *lock(&self.log_total)
    }

    /// Lines logged since `since` (a log_count() value), at most 40.
    fn log_since(&self, since: u64) -> String {
        let count = (self.log_count().saturating_sub(since) as usize).min(40);
        let logs = lock(&self.logs);
        let skip = logs.len().saturating_sub(count);
        logs.iter().skip(skip).cloned().collect::<Vec<_>>().join("\n")
    }

    pub fn controller(&self) -> Option<Controller> {
        lock(&self.inner).controller.clone()
    }

    fn generation(&self) -> u64 {
        lock(&self.inner).generation
    }

    // ---- apply / start / stop ---------------------------------------

    /// Validate `config` with `sing-box check`, store it, and restart the
    /// core when it is running (or when `start` is set). An invalid config
    /// never replaces the stored one and never stops a running core; one that
    /// passes check but fails to start is rolled back to the running config.
    pub fn apply(&self, config: &str, start: bool) -> Result<Status, String> {
        let _op = lock(&self.op);
        let core = self.core_or_error()?;
        let mut value: Value = serde_json::from_str(config).map_err(|error| format!("配置不是合法 JSON：{error}"))?;
        ensure_controller(&mut value)?;
        let text = serde_json::to_string_pretty(&value).map_err(|error| error.to_string())?;

        let pending = self.data_dir.join("config.pending.json");
        fs::write(&pending, &text).map_err(|error| error.to_string())?;
        if let Err(error) = self.check(&core, &pending) {
            let _ = fs::remove_file(&pending);
            self.log(format!("[desktop] 配置校验失败：{error}"));
            return Err(format!("配置校验失败：{error}"));
        }

        let running = lock(&self.inner).child.is_some();
        if (running || start) && uses_tun(&value) && !platform::is_elevated() {
            let _ = fs::remove_file(&pending);
            return Err(ELEVATION_REQUIRED.into());
        }
        let previous = if running { fs::read_to_string(self.config_path()).ok() } else { None };
        fs::rename(&pending, self.config_path()).map_err(|error| error.to_string())?;
        self.log("[desktop] 配置校验通过，已保存");

        if running || start {
            self.stop_locked();
            if let Err(error) = self.start_locked(&core) {
                // `sing-box check` neither resolves outbound dependencies nor
                // binds ports, so a checked config can still fail to start.
                // Bring back the config that was running rather than leave
                // the user offline.
                let Some(previous) = previous else { return Err(error) };
                if let Err(restore) = fs::write(self.config_path(), previous).map_err(|e| e.to_string()).and_then(|()| self.start_locked(&core)) {
                    self.log(format!("[desktop] 恢复上一份配置失败：{restore}"));
                    return Err(error);
                }
                self.log("[desktop] 新配置启动失败，已恢复并重启上一份配置");
                return Err(format!("{error}\n\n已恢复并重启上一份配置，内核仍按原配置运行。"));
            }
        } else {
            self.emit_status();
        }
        Ok(self.status())
    }

    /// `sing-box check` only, for the profile editor.
    pub fn check_config(&self, config: &str) -> Result<(), String> {
        let core = self.core_or_error()?;
        serde_json::from_str::<Value>(config).map_err(|error| format!("不是合法 JSON：{error}"))?;
        let path = self.data_dir.join("config.check.json");
        fs::write(&path, config).map_err(|error| error.to_string())?;
        let result = self.check(&core, &path);
        let _ = fs::remove_file(&path);
        result
    }

    /// Remove the core's cache file (selected outbounds, DNS/Fake-IP cache,
    /// downloaded rule sets). Only while stopped, since the core holds it.
    pub fn clear_cache(&self) -> Result<(), String> {
        let _op = lock(&self.op);
        if lock(&self.inner).child.is_some() {
            return Err("请先停止内核".into());
        }
        let work = self.work_dir();
        if work.exists() {
            fs::remove_dir_all(&work).map_err(|error| error.to_string())?;
        }
        fs::create_dir_all(&work).map_err(|error| error.to_string())?;
        self.log("[desktop] 已清除内核缓存");
        Ok(())
    }

    pub fn start(&self) -> Result<Status, String> {
        let _op = lock(&self.op);
        if lock(&self.inner).child.is_some() {
            return Ok(self.status());
        }
        let core = self.core_or_error()?;
        self.start_locked(&core)?;
        Ok(self.status())
    }

    pub fn stop(&self) -> Status {
        let _op = lock(&self.op);
        self.stop_locked();
        self.status()
    }

    fn check(&self, core: &Path, config: &Path) -> Result<(), String> {
        let output = self.core_command(core)
            .args(["check", "--disable-color", "-c"])
            .arg(config)
            .arg("-D")
            .arg(self.work_dir())
            .stdin(Stdio::null())
            .output()
            .map_err(|error| format!("无法运行内核：{error}"))?;
        if output.status.success() {
            return Ok(());
        }
        let mut message = String::from_utf8_lossy(&output.stderr).trim().to_owned();
        if message.is_empty() {
            message = String::from_utf8_lossy(&output.stdout).trim().to_owned();
        }
        Err(message)
    }

    fn start_locked(&self, core: &Path) -> Result<(), String> {
        let text = fs::read_to_string(self.config_path()).map_err(|_| "还没有已应用的配置，请先在客户端页应用配置".to_owned())?;
        let config: Value = serde_json::from_str(&text).map_err(|error| error.to_string())?;
        if uses_tun(&config) && !platform::is_elevated() {
            return Err(ELEVATION_REQUIRED.into());
        }
        let controller = controller_from(&config).ok_or("配置缺少 Clash API 控制接口")?;

        let mut child = self.core_command(core)
            .args(["run", "--disable-color", "-c"])
            .arg(self.config_path())
            .arg("-D")
            .arg(self.work_dir())
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|error| format!("无法启动内核：{error}"))?;
        platform::bind_to_app_lifetime(&child);
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();

        let log_start = self.log_count();
        let generation = {
            let mut inner = lock(&self.inner);
            inner.generation += 1;
            inner.child = Some(child);
            inner.controller = Some(controller.clone());
            inner.started_at = Some(now_ms());
            inner.last_exit = None;
            inner.generation
        };
        self.log(format!("[desktop] 内核已启动：{}", display_path(core)));
        if let Some(stdout) = stdout {
            self.spawn_reader(stdout, generation, true);
        }
        if let Some(stderr) = stderr {
            self.spawn_reader(stderr, generation, false);
        }

        // Ready once the Clash API answers; fail fast if the process exits.
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            if lock(&self.inner).child.is_none() || self.generation() != generation {
                let tail = self.log_since(log_start);
                self.emit_status();
                return Err(format!("内核启动失败：\n{tail}"));
            }
            if clash::request(&controller, "GET", "/version", None, Duration::from_millis(800)).is_ok() {
                break;
            }
            if Instant::now() > deadline {
                self.log("[desktop] Clash API 未在 10 秒内就绪");
                break;
            }
            std::thread::sleep(Duration::from_millis(150));
        }
        self.spawn_stream(controller.clone(), generation, "/traffic", "kernel://traffic");
        self.spawn_stream(controller, generation, "/memory", "kernel://memory");
        self.emit_status();
        Ok(())
    }

    fn stop_locked(&self) {
        let child = {
            let mut inner = lock(&self.inner);
            inner.generation += 1;
            inner.controller = None;
            inner.started_at = None;
            inner.child.take()
        };
        let Some(mut child) = child else { return };
        let graceful = platform::request_graceful_exit(child.id());
        let deadline = Instant::now() + Duration::from_secs(6);
        while graceful && Instant::now() < deadline {
            if matches!(child.try_wait(), Ok(Some(_))) {
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        if !matches!(child.try_wait(), Ok(Some(_))) {
            self.log("[desktop] 内核未在时限内退出，强制结束");
            let _ = child.kill();
        }
        let _ = child.wait();
        self.log("[desktop] 内核已停止");
        self.emit_status();
    }

    fn spawn_reader(&self, pipe: impl Read + Send + 'static, generation: u64, watches_exit: bool) {
        let app = self.app.clone();
        std::thread::spawn(move || {
            let kernel = app.state::<Kernel>();
            let mut reader = BufReader::new(pipe);
            let mut buffer = Vec::new();
            while matches!(reader.read_until(b'\n', &mut buffer), Ok(read) if read > 0) {
                let line = String::from_utf8_lossy(&buffer).trim_end().to_owned();
                if !line.is_empty() {
                    kernel.log(line);
                }
                buffer.clear();
            }
            if watches_exit {
                kernel.on_pipe_closed(generation);
            }
        });
    }

    /// stdout closing means the core exited on its own (stop_locked bumps
    /// the generation first, so deliberate stops are ignored here).
    fn on_pipe_closed(&self, generation: u64) {
        let exited = {
            let mut inner = lock(&self.inner);
            if inner.generation != generation {
                return;
            }
            let Some(mut child) = inner.child.take() else { return };
            let status = child.wait().ok();
            inner.generation += 1;
            inner.controller = None;
            inner.started_at = None;
            let message = match status.and_then(|status| status.code()) {
                Some(code) => format!("内核已退出（退出码 {code}）"),
                None => "内核已退出".to_owned(),
            };
            inner.last_exit = Some(message.clone());
            message
        };
        self.log(format!("[desktop] {exited}"));
        self.emit_status();
    }

    /// Forwards a Clash API JSON-lines stream (`/traffic`, `/memory`) as
    /// UI events until the core restarts or stops.
    fn spawn_stream(&self, controller: Controller, generation: u64, path: &'static str, event: &'static str) {
        let app = self.app.clone();
        std::thread::spawn(move || {
            let kernel = app.state::<Kernel>();
            let Ok(response) = clash::stream(&controller, path) else { return };
            for line in BufReader::new(response.into_reader()).lines() {
                let Ok(line) = line else { break };
                if kernel.generation() != generation {
                    break;
                }
                if let Ok(value) = serde_json::from_str::<Value>(&line) {
                    let _ = app.emit(event, value);
                }
            }
        });
    }
}

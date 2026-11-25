#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod clash;
mod kernel;
mod mcp;
mod platform;
mod profiles;
mod tray;

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use serde_json::Value;
use tauri::{AppHandle, Manager, RunEvent, WindowEvent};

use kernel::{Kernel, Status};

/// Set by `--connect` (an elevated relaunch made to start TUN); the UI
/// takes it once at boot.
static CONNECT_ON_LAUNCH: AtomicBool = AtomicBool::new(false);

/// Kernel work (process spawn, `sing-box check`, HTTP) blocks, so keep it
/// off both the main thread and the async runtime workers.
async fn blocking<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&Kernel) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || work(&app.state::<Kernel>()))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn kernel_status(app: AppHandle) -> Result<Status, String> {
    blocking(app, |kernel| Ok(kernel.status())).await
}

#[tauri::command]
async fn kernel_apply(app: AppHandle, config: String, start: bool) -> Result<Status, String> {
    blocking(app, move |kernel| kernel.apply(&config, start)).await
}

#[tauri::command]
async fn kernel_start(app: AppHandle) -> Result<Status, String> {
    blocking(app, |kernel| kernel.start()).await
}

#[tauri::command]
async fn kernel_stop(app: AppHandle) -> Result<Status, String> {
    blocking(app, |kernel| Ok(kernel.stop())).await
}

#[tauri::command]
fn kernel_logs(kernel: tauri::State<'_, Kernel>) -> Vec<String> {
    kernel.logs()
}

#[tauri::command]
fn kernel_clear_logs(kernel: tauri::State<'_, Kernel>) {
    kernel.clear_logs();
}

#[tauri::command]
async fn kernel_check(app: AppHandle, config: String) -> Result<(), String> {
    blocking(app, move |kernel| kernel.check_config(&config)).await
}

#[tauri::command]
async fn kernel_clear_cache(app: AppHandle) -> Result<(), String> {
    blocking(app, |kernel| kernel.clear_cache()).await
}

#[tauri::command]
fn kernel_set_deprecated_env(kernel: tauri::State<'_, Kernel>, names: Vec<String>) {
    kernel.set_deprecated_env(names);
}

#[tauri::command]
fn core_list(kernel: tauri::State<'_, Kernel>) -> Vec<Value> {
    kernel.installed_cores()
}

#[tauri::command]
async fn core_install(app: AppHandle, version: String) -> Result<Value, String> {
    blocking(app, move |kernel| kernel.install_core(&version)).await
}

#[tauri::command]
async fn core_remove(app: AppHandle, version: String) -> Result<(), String> {
    blocking(app, move |kernel| kernel.remove_core(&version)).await
}

#[tauri::command]
fn profiles_load(kernel: tauri::State<'_, Kernel>) -> Value {
    profiles::load_index(kernel.data_dir())
}

#[tauri::command]
fn profiles_save(kernel: tauri::State<'_, Kernel>, index: Value) -> Result<(), String> {
    profiles::save_index(kernel.data_dir(), &index)
}

#[tauri::command]
async fn profile_read(app: AppHandle, id: String) -> Result<String, String> {
    blocking(app, move |kernel| profiles::read(kernel.data_dir(), &id)).await
}

#[tauri::command]
async fn profile_write(app: AppHandle, id: String, content: String) -> Result<(), String> {
    blocking(app, move |kernel| profiles::write(kernel.data_dir(), &id, &content)).await
}

#[tauri::command]
fn profile_delete(kernel: tauri::State<'_, Kernel>, id: String) -> Result<(), String> {
    profiles::delete(kernel.data_dir(), &id)
}

#[tauri::command]
async fn kernel_set_core_path(app: AppHandle, path: Option<String>) -> Result<Status, String> {
    blocking(app, move |kernel| kernel.set_core_override(path)).await
}

/// Proxy to the running core's Clash API. The UI never sees the secret.
#[tauri::command]
async fn clash_request(app: AppHandle, method: String, path: String, body: Option<Value>) -> Result<Value, String> {
    if !path.starts_with('/') {
        return Err("invalid path".into());
    }
    blocking(app, move |kernel| {
        let controller = kernel.controller().ok_or("内核未运行")?;
        clash::request(&controller, &method, &path, body, Duration::from_secs(15))
    })
    .await
}

#[tauri::command]
async fn http_fetch(request: clash::FetchRequest) -> Result<clash::FetchResponse, String> {
    tauri::async_runtime::spawn_blocking(move || clash::fetch(request))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn relaunch_as_admin(app: AppHandle, connect: bool) -> Result<(), String> {
    blocking(app.clone(), move |kernel| {
        platform::relaunch_elevated(connect)?;
        kernel.stop();
        app.exit(0);
        Ok(())
    })
    .await
}

#[tauri::command]
fn take_launch_connect() -> bool {
    CONNECT_ON_LAUNCH.swap(false, Ordering::SeqCst)
}

#[tauri::command]
fn tray_sync(app: AppHandle, state: tray::TrayState) {
    app.state::<tray::Tray>().sync(&app, state);
}

#[tauri::command]
fn show_window(app: AppHandle) {
    tray::show_main(&app);
}

#[tauri::command]
fn open_data_dir(kernel: tauri::State<'_, Kernel>) -> Result<(), String> {
    let program = if cfg!(windows) { "explorer" } else { "xdg-open" };
    std::process::Command::new(program).arg(kernel.data_dir()).spawn().map(|_| ()).map_err(|error| error.to_string())
}

#[tauri::command]
fn mcp_configure(app: AppHandle, mcp: tauri::State<'_, mcp::Mcp>, enabled: bool, port: u16) -> mcp::McpInfo {
    mcp.configure(&app, app.state::<Kernel>().data_dir(), enabled, port)
}

#[tauri::command]
fn mcp_respond(mcp: tauri::State<'_, mcp::Mcp>, id: u64, body: String) {
    mcp.respond(id, body);
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if !(url.starts_with("http://") || url.starts_with("https://")) {
        return Err("只能打开 http(s) 链接".into());
    }
    let program = if cfg!(windows) { "explorer" } else { "xdg-open" };
    std::process::Command::new(program).arg(url).spawn().map(|_| ()).map_err(|error| error.to_string())
}

#[tauri::command]
async fn save_text_file(
    window: tauri::WebviewWindow,
    default_name: String,
    content: String,
) -> Result<Option<String>, String> {
    #[cfg(windows)]
    let hwnd = window.hwnd().map(|h| h.0 as isize).unwrap_or(0);
    #[cfg(not(windows))]
    let hwnd = {
        let _ = window;
        0isize
    };
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = platform::save_file_dialog(hwnd, &default_name)? else {
            return Ok(None);
        };
        std::fs::write(&path, content.as_bytes()).map_err(|error| error.to_string())?;
        Ok(Some(path.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|error| error.to_string())?
}

fn main() {
    // `--mcp`: a stdio bridge an MCP client launches; it talks to the
    // running instance and never starts a window or takes the instance lock.
    if std::env::args().any(|arg| arg == "--mcp") {
        std::process::exit(mcp::run_stdio_bridge());
    }
    // An elevated relaunch waits for the old instance to release the
    // single-instance lock first.
    if let Some(pid) = std::env::args().find_map(|arg| arg.strip_prefix("--wait-pid=").and_then(|v| v.parse().ok())) {
        platform::wait_for_pid(pid, 15_000);
    }
    CONNECT_ON_LAUNCH.store(std::env::args().any(|arg| arg == "--connect"), Ordering::SeqCst);

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| tray::show_main(app)))
        .setup(|app| {
            let kernel = Kernel::new(app.handle().clone())?;
            app.manage(kernel);
            app.manage(mcp::Mcp::default());
            tray::create(app.handle())?;
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the window keeps the core running in the tray, like
            // the official clients; quit from the tray menu.
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            kernel_status,
            kernel_apply,
            kernel_start,
            kernel_stop,
            kernel_logs,
            kernel_clear_logs,
            kernel_set_core_path,
            kernel_check,
            kernel_clear_cache,
            kernel_set_deprecated_env,
            core_list,
            core_install,
            core_remove,
            profiles_load,
            profiles_save,
            profile_read,
            profile_write,
            profile_delete,
            clash_request,
            http_fetch,
            relaunch_as_admin,
            take_launch_connect,
            tray_sync,
            show_window,
            open_data_dir,
            open_url,
            save_text_file,
            mcp_configure,
            mcp_respond,
        ])
        .build(tauri::generate_context!())
        .expect("failed to build app")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                app.state::<Kernel>().stop();
            }
        });
}

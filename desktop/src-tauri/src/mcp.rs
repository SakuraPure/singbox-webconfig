//! MCP for AI assistants. The UI (client.js) implements every tool; this
//! module only carries JSON-RPC between MCP clients and the UI:
//!
//! - an HTTP endpoint on 127.0.0.1 (Streamable HTTP with plain JSON
//!   responses), guarded by a bearer token kept in `<data>/mcp.json`;
//! - `sarrange --mcp`, a stdio bridge to that endpoint for clients that
//!   launch MCP servers as processes. It reads the port and token itself.
//!
//! Off by default; the UI turns it on from 设置.

use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{self, SyncSender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};

pub const DEFAULT_PORT: u16 = 47821;
/// Must match `identifier` in tauri.conf.json: the bridge runs without Tauri.
const APP_IDENTIFIER: &str = "io.github.singbox-webconfig.desktop";
const SETTINGS_FILE: &str = "mcp.json";
const MAX_HEAD: usize = 64 * 1024;
const MAX_BODY: usize = 8 * 1024 * 1024;
/// Subscription fetches run inside a tool call, so allow for slow servers.
const UI_TIMEOUT: Duration = Duration::from_secs(180);

type Pending = Arc<Mutex<HashMap<u64, SyncSender<String>>>>;

#[derive(Default)]
pub struct Mcp {
    server: Mutex<Option<Server>>,
    pending: Pending,
    next_id: Arc<AtomicU64>,
}

struct Server {
    port: u16,
    stop: Arc<AtomicBool>,
    thread: thread::JoinHandle<()>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct McpInfo {
    running: bool,
    port: u16,
    url: String,
    token: String,
    /// This executable, for the `--mcp` bridge command shown in 设置.
    exe: String,
    error: Option<String>,
}

#[derive(Clone)]
struct Shared {
    app: AppHandle,
    port: u16,
    token: String,
    pending: Pending,
    next_id: Arc<AtomicU64>,
}

fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

impl Mcp {
    /// Starts, restarts (new port) or stops the endpoint.
    pub fn configure(&self, app: &AppHandle, data_dir: &Path, enabled: bool, port: u16) -> McpInfo {
        let port = if port == 0 { DEFAULT_PORT } else { port };
        let mut server = lock(&self.server);
        if server.as_ref().is_some_and(|current| !enabled || current.port != port) {
            stop(server.take().unwrap());
        }

        let mut error = None;
        let token = match load_or_create_token(data_dir) {
            Ok(token) => token,
            Err(message) => {
                error = Some(message);
                String::new()
            }
        };
        if enabled && server.is_none() && error.is_none() {
            match TcpListener::bind(("127.0.0.1", port)) {
                Ok(listener) => {
                    let stop = Arc::new(AtomicBool::new(false));
                    let shared = Shared {
                        app: app.clone(),
                        port,
                        token: token.clone(),
                        pending: self.pending.clone(),
                        next_id: self.next_id.clone(),
                    };
                    let flag = stop.clone();
                    let thread = thread::spawn(move || serve(listener, flag, shared));
                    *server = Some(Server { port, stop, thread });
                }
                Err(bind_error) => error = Some(format!("无法监听 127.0.0.1:{port}：{bind_error}")),
            }
        }
        // The bridge reads this to find the endpoint.
        let _ = write_settings(data_dir, &json!({ "enabled": server.is_some(), "port": port, "token": token }));

        McpInfo {
            running: server.is_some(),
            port,
            url: format!("http://127.0.0.1:{port}/mcp"),
            token,
            exe: std::env::current_exe().map(|path| path.display().to_string()).unwrap_or_default(),
            error,
        }
    }

    /// The UI's answer to a forwarded request.
    pub fn respond(&self, id: u64, body: String) {
        if let Some(sender) = lock(&self.pending).remove(&id) {
            let _ = sender.try_send(body);
        }
    }
}

fn stop(server: Server) {
    server.stop.store(true, Ordering::SeqCst);
    // Wake the blocking accept() so the thread sees the flag; joining it
    // frees the port before a restart binds it again.
    if TcpStream::connect_timeout(&([127, 0, 0, 1], server.port).into(), Duration::from_millis(500)).is_ok() {
        let _ = server.thread.join();
    }
}

// ---- token and settings file ------------------------------------------

fn settings_path(data_dir: &Path) -> PathBuf {
    data_dir.join(SETTINGS_FILE)
}

fn read_settings(data_dir: &Path) -> Option<Value> {
    fs::read_to_string(settings_path(data_dir)).ok().and_then(|text| serde_json::from_str(&text).ok())
}

fn write_settings(data_dir: &Path, value: &Value) -> Result<(), String> {
    let path = settings_path(data_dir);
    let temp = path.with_extension("tmp");
    fs::write(&temp, value.to_string()).map_err(|error| error.to_string())?;
    fs::rename(&temp, &path).map_err(|error| error.to_string())
}

/// Kept across restarts so configured HTTP clients keep working.
fn load_or_create_token(data_dir: &Path) -> Result<String, String> {
    if let Some(token) = read_settings(data_dir).and_then(|value| value["token"].as_str().map(str::to_owned)) {
        if token.len() >= 32 && token.chars().all(|c| c.is_ascii_hexdigit()) {
            return Ok(token);
        }
    }
    let mut bytes = [0u8; 32];
    getrandom::getrandom(&mut bytes).map_err(|error| format!("无法生成访问令牌：{error}"))?;
    Ok(bytes.iter().map(|byte| format!("{byte:02x}")).collect())
}

// ---- HTTP endpoint ------------------------------------------------------

fn serve(listener: TcpListener, stop: Arc<AtomicBool>, shared: Shared) {
    for stream in listener.incoming() {
        if stop.load(Ordering::SeqCst) {
            break;
        }
        if let Ok(stream) = stream {
            let shared = shared.clone();
            thread::spawn(move || {
                let _ = handle_connection(stream, &shared);
            });
        }
    }
}

struct Request {
    method: String,
    path: String,
    headers: Vec<(String, String)>,
    body: Vec<u8>,
}

impl Request {
    fn header(&self, name: &str) -> Option<&str> {
        self.headers.iter().find(|(key, _)| key.eq_ignore_ascii_case(name)).map(|(_, value)| value.as_str())
    }
}

struct Reply {
    status: u16,
    body: String,
    headers: Vec<(&'static str, &'static str)>,
}

impl Reply {
    fn new(status: u16, body: impl Into<String>) -> Self {
        Self { status, body: body.into(), headers: Vec::new() }
    }

    fn rpc_error(status: u16, id: &Value, code: i64, message: &str) -> Self {
        Self::new(status, json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } }).to_string())
    }
}

fn handle_connection(mut stream: TcpStream, shared: &Shared) -> std::io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(30)))?;
    let reply = match read_request(&mut stream) {
        Ok(request) => route(&request, shared),
        Err(status) => Reply::new(status, ""),
    };
    write_reply(&mut stream, &reply)
}

fn read_request(stream: &mut TcpStream) -> Result<Request, u16> {
    let mut buffer = Vec::new();
    let mut chunk = [0u8; 8192];
    let head_end = loop {
        if let Some(position) = buffer.windows(4).position(|window| window == b"\r\n\r\n") {
            break position;
        }
        if buffer.len() > MAX_HEAD {
            return Err(431);
        }
        let read = stream.read(&mut chunk).map_err(|_| 408u16)?;
        if read == 0 {
            return Err(400);
        }
        buffer.extend_from_slice(&chunk[..read]);
    };
    let head = std::str::from_utf8(&buffer[..head_end]).map_err(|_| 400u16)?;
    let (method, path, headers) = parse_head(head)?;
    let length = match headers.iter().find(|(key, _)| key.eq_ignore_ascii_case("content-length")) {
        Some((_, value)) => value.trim().parse::<usize>().map_err(|_| 400u16)?,
        None if method == "POST" => return Err(411),
        None => 0,
    };
    if length > MAX_BODY {
        return Err(413);
    }
    let mut body = buffer[head_end + 4..].to_vec();
    while body.len() < length {
        let read = stream.read(&mut chunk).map_err(|_| 408u16)?;
        if read == 0 {
            return Err(400);
        }
        body.extend_from_slice(&chunk[..read]);
    }
    body.truncate(length);
    Ok(Request { method, path, headers, body })
}

fn parse_head(head: &str) -> Result<(String, String, Vec<(String, String)>), u16> {
    let mut lines = head.split("\r\n");
    let mut start = lines.next().ok_or(400u16)?.split(' ');
    let method = start.next().filter(|value| !value.is_empty()).ok_or(400u16)?.to_owned();
    let target = start.next().ok_or(400u16)?;
    let path = target.split('?').next().unwrap_or("").to_owned();
    let headers = lines
        .filter_map(|line| line.split_once(':'))
        .map(|(key, value)| (key.trim().to_owned(), value.trim().to_owned()))
        .collect();
    Ok((method, path, headers))
}

/// Everything a request must pass before its body reaches the UI.
fn check(request: &Request, token: &str, port: u16) -> Result<(), Reply> {
    if request.path != "/mcp" {
        return Err(Reply::new(404, ""));
    }
    // A browser page could reach 127.0.0.1 through DNS rebinding or a plain
    // cross-origin POST: only accept our own Host and no Origin at all.
    let host = request.header("host").unwrap_or("");
    if host != format!("127.0.0.1:{port}") && host != format!("localhost:{port}") {
        return Err(Reply::new(403, ""));
    }
    if request.header("origin").is_some() {
        return Err(Reply::new(403, ""));
    }
    if request.method != "POST" {
        let mut reply = Reply::new(405, "");
        reply.headers.push(("Allow", "POST"));
        return Err(reply);
    }
    let expected = format!("Bearer {token}");
    let given = request.header("authorization").unwrap_or("");
    if token.is_empty() || !constant_time_eq(given.as_bytes(), expected.as_bytes()) {
        let mut reply = Reply::rpc_error(401, &Value::Null, -32001, "访问令牌无效");
        reply.headers.push(("WWW-Authenticate", "Bearer"));
        return Err(reply);
    }
    Ok(())
}

fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    left.len() == right.len() && left.iter().zip(right).fold(0u8, |diff, (a, b)| diff | (a ^ b)) == 0
}

fn route(request: &Request, shared: &Shared) -> Reply {
    if let Err(reply) = check(request, &shared.token, shared.port) {
        return reply;
    }
    let message: Value = match serde_json::from_slice(&request.body) {
        Ok(value) => value,
        Err(_) => return Reply::rpc_error(400, &Value::Null, -32700, "Parse error"),
    };
    if !message.is_object() {
        return Reply::rpc_error(400, &Value::Null, -32600, "不支持批量请求");
    }
    // Notifications and responses need no answer.
    if message.get("method").is_none() || message.get("id").is_none() {
        return Reply::new(202, "");
    }
    Reply::new(200, forward(shared, &message))
}

/// Hands the request to the UI and waits for `mcp_respond`.
fn forward(shared: &Shared, message: &Value) -> String {
    let id = shared.next_id.fetch_add(1, Ordering::SeqCst);
    let (sender, receiver) = mpsc::sync_channel(1);
    lock(&shared.pending).insert(id, sender);
    let reply = match shared.app.emit_to("main", "mcp://request", json!({ "id": id, "message": message })) {
        Ok(()) => receiver.recv_timeout(UI_TIMEOUT).ok(),
        Err(_) => None,
    };
    lock(&shared.pending).remove(&id);
    reply.unwrap_or_else(|| Reply::rpc_error(200, &message["id"], -32603, "Sarrange 界面没有响应").body)
}

fn write_reply(stream: &mut TcpStream, reply: &Reply) -> std::io::Result<()> {
    let reason = match reply.status {
        200 => "OK",
        202 => "Accepted",
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        408 => "Request Timeout",
        411 => "Length Required",
        413 => "Payload Too Large",
        431 => "Request Header Fields Too Large",
        _ => "Error",
    };
    let mut head = format!("HTTP/1.1 {} {reason}\r\nContent-Length: {}\r\nConnection: close\r\n", reply.status, reply.body.len());
    if !reply.body.is_empty() {
        head.push_str("Content-Type: application/json\r\n");
    }
    for (name, value) in &reply.headers {
        head.push_str(&format!("{name}: {value}\r\n"));
    }
    head.push_str("\r\n");
    stream.write_all(head.as_bytes())?;
    stream.write_all(reply.body.as_bytes())?;
    stream.flush()
}

// ---- stdio bridge (`sarrange --mcp`) --------------------------------------

/// Tauri's app_data_dir() (`dirs::data_dir()/<identifier>`), resolved
/// without a running Tauri app.
fn bridge_data_dir() -> Option<PathBuf> {
    dirs::data_dir().map(|dir| dir.join(APP_IDENTIFIER))
}

fn bridge_post(data_dir: Option<&Path>, body: &str) -> Result<Option<String>, String> {
    let not_enabled = "Sarrange 没有开启 MCP：请打开 Sarrange，在「设置 → MCP」中开启";
    let settings = data_dir.and_then(read_settings).ok_or(not_enabled)?;
    if settings["enabled"] != Value::Bool(true) {
        return Err(not_enabled.into());
    }
    let port = settings["port"].as_u64().unwrap_or(DEFAULT_PORT as u64);
    let token = settings["token"].as_str().unwrap_or("");
    // Re-read per request: Sarrange may start, or change port, while the
    // MCP client keeps this bridge running.
    let response = ureq::post(&format!("http://127.0.0.1:{port}/mcp"))
        .set("Authorization", &format!("Bearer {token}"))
        .set("Content-Type", "application/json")
        .set("Accept", "application/json, text/event-stream")
        .timeout(UI_TIMEOUT + Duration::from_secs(10))
        .send_string(body);
    match response {
        Ok(response) if response.status() == 202 => Ok(None),
        Ok(response) => response.into_string().map(Some).map_err(|error| error.to_string()),
        Err(ureq::Error::Status(code, response)) => {
            let detail = response.into_string().unwrap_or_default();
            Err(format!("Sarrange 拒绝了请求（HTTP {code}）{detail}"))
        }
        Err(ureq::Error::Transport(_)) => Err("连接不到 Sarrange：请先打开 Sarrange，并在「设置 → MCP」中开启".into()),
    }
}

pub fn run_stdio_bridge() -> i32 {
    let data_dir = bridge_data_dir();
    let stdin = std::io::stdin();
    let mut stdout = std::io::stdout();
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        if line.trim().is_empty() {
            continue;
        }
        let reply = match serde_json::from_str::<Value>(&line) {
            Err(_) => Some(Reply::rpc_error(200, &Value::Null, -32700, "Parse error").body),
            Ok(message) => match bridge_post(data_dir.as_deref(), &line) {
                Ok(body) => body,
                // Only requests expect an answer, so only they get the error.
                Err(error) if message.get("method").is_some() && message.get("id").is_some() => {
                    Some(Reply::rpc_error(200, &message["id"], -32603, &error).body)
                }
                Err(_) => None,
            },
        };
        if let Some(body) = reply.filter(|body| !body.trim().is_empty()) {
            if writeln!(stdout, "{}", body.trim_end()).and_then(|_| stdout.flush()).is_err() {
                break;
            }
        }
    }
    0
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request(method: &str, headers: &[(&str, &str)]) -> Request {
        Request {
            method: method.into(),
            path: "/mcp".into(),
            headers: headers.iter().map(|(key, value)| (key.to_string(), value.to_string())).collect(),
            body: Vec::new(),
        }
    }

    #[test]
    fn parses_request_head() {
        let (method, path, headers) = parse_head("POST /mcp?x=1 HTTP/1.1\r\nHost: 127.0.0.1:47821\r\nContent-Length: 2").unwrap();
        assert_eq!((method.as_str(), path.as_str()), ("POST", "/mcp"));
        assert_eq!(headers[1], ("Content-Length".to_owned(), "2".to_owned()));
        assert_eq!(parse_head("").unwrap_err(), 400);
    }

    #[test]
    fn accepts_only_authorized_local_posts() {
        let token = "ab".repeat(32);
        let auth = format!("Bearer {token}");
        let ok = request("POST", &[("Host", "127.0.0.1:47821"), ("Authorization", &auth)]);
        assert!(check(&ok, &token, 47821).is_ok());
        assert!(check(&request("POST", &[("Host", "localhost:47821"), ("authorization", &auth)]), &token, 47821).is_ok());

        let status = |request: Request| check(&request, &token, 47821).unwrap_err().status;
        assert_eq!(status(request("POST", &[("Host", "127.0.0.1:47821")])), 401);
        assert_eq!(status(request("POST", &[("Host", "127.0.0.1:47821"), ("Authorization", "Bearer wrong")])), 401);
        assert_eq!(status(request("POST", &[("Host", "evil.example:47821"), ("Authorization", &auth)])), 403);
        assert_eq!(status(request("POST", &[("Host", "127.0.0.1:47821"), ("Origin", "https://evil.example"), ("Authorization", &auth)])), 403);
        assert_eq!(status(request("GET", &[("Host", "127.0.0.1:47821"), ("Authorization", &auth)])), 405);
        let mut other_path = request("POST", &[("Host", "127.0.0.1:47821"), ("Authorization", &auth)]);
        other_path.path = "/".into();
        assert_eq!(status(other_path), 404);
        assert!(check(&ok, "", 47821).is_err());
    }

    #[test]
    fn creates_and_keeps_a_random_token() {
        let dir = std::env::temp_dir().join(format!("sarrange-mcp-test-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let token = load_or_create_token(&dir).unwrap();
        assert_eq!(token.len(), 64);
        write_settings(&dir, &json!({ "token": token })).unwrap();
        assert_eq!(load_or_create_token(&dir).unwrap(), token);
        let _ = fs::remove_dir_all(&dir);
    }
}

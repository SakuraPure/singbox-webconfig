//! Minimal HTTP helpers: the core's Clash API (always loopback) and plain
//! fetches for subscriptions, which in the desktop app skip browser CORS.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Controller {
    pub base: String,
    #[serde(skip_serializing)]
    pub secret: String,
}

fn agent() -> ureq::Agent {
    // Built without proxy settings: loopback API calls and subscription
    // fetches must never loop back through the core itself.
    ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(5)).build()
}

fn authorize(request: ureq::Request, controller: &Controller) -> ureq::Request {
    if controller.secret.is_empty() {
        request
    } else {
        request.set("Authorization", &format!("Bearer {}", controller.secret))
    }
}

pub fn request(controller: &Controller, method: &str, path: &str, body: Option<Value>, timeout: Duration) -> Result<Value, String> {
    let url = format!("{}{}", controller.base, path);
    let request = authorize(agent().request(method, &url).timeout(timeout), controller);
    let response = match body {
        Some(body) => request.send_json(body),
        None => request.call(),
    };
    match response {
        Ok(response) => {
            let text = response.into_string().map_err(|error| error.to_string())?;
            if text.trim().is_empty() {
                Ok(Value::Null)
            } else {
                Ok(serde_json::from_str(&text).unwrap_or(Value::String(text)))
            }
        }
        Err(ureq::Error::Status(code, response)) => {
            let text = response.into_string().unwrap_or_default();
            let message = serde_json::from_str::<Value>(&text)
                .ok()
                .and_then(|value| value.get("message").and_then(Value::as_str).map(str::to_owned))
                .unwrap_or(text);
            Err(format!("Clash API {code}: {message}"))
        }
        Err(error) => Err(error.to_string()),
    }
}

/// Opens a long-lived streaming endpoint such as `/traffic`.
pub fn stream(controller: &Controller, path: &str) -> Result<ureq::Response, String> {
    let url = format!("{}{}", controller.base, path);
    authorize(agent().get(&url), controller).call().map_err(|error| error.to_string())
}

#[derive(Deserialize)]
pub struct FetchRequest {
    pub url: String,
    #[serde(default)]
    pub headers: Vec<(String, String)>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchResponse {
    pub status: u16,
    pub status_text: String,
    pub body: String,
}

pub fn fetch(request: FetchRequest) -> Result<FetchResponse, String> {
    if !(request.url.starts_with("http://") || request.url.starts_with("https://")) {
        return Err("只支持 http/https 链接".into());
    }
    let mut call = agent().get(&request.url).timeout(Duration::from_secs(30));
    for (name, value) in &request.headers {
        call = call.set(name, value);
    }
    let response = match call.call() {
        Ok(response) => response,
        Err(ureq::Error::Status(_, response)) => response,
        Err(error) => return Err(error.to_string()),
    };
    let status = response.status();
    let status_text = response.status_text().to_owned();
    let body = response.into_string().map_err(|error| error.to_string())?;
    Ok(FetchResponse { status, status_text, body })
}

/// Streams `url` to `path`, reporting (received, total) about every 256 KB.
pub fn download(url: &str, path: &std::path::Path, mut progress: impl FnMut(u64, u64)) -> Result<(), String> {
    use std::io::{Read, Write};
    let response = agent().get(url).timeout(Duration::from_secs(600)).call().map_err(|error| match error {
        ureq::Error::Status(code, _) => format!("下载失败：HTTP {code}（该版本可能没有当前架构的 Windows 构建）"),
        other => format!("下载失败：{other}"),
    })?;
    let total = response.header("Content-Length").and_then(|value| value.parse().ok()).unwrap_or(0);
    let mut reader = response.into_reader();
    let mut file = std::fs::File::create(path).map_err(|error| error.to_string())?;
    let mut buffer = vec![0u8; 64 * 1024];
    let (mut received, mut reported) = (0u64, 0u64);
    loop {
        let read = reader.read(&mut buffer).map_err(|error| format!("下载中断：{error}"))?;
        if read == 0 {
            break;
        }
        file.write_all(&buffer[..read]).map_err(|error| error.to_string())?;
        received += read as u64;
        if received - reported >= 256 * 1024 {
            reported = received;
            progress(received, total);
        }
    }
    progress(received, total);
    Ok(())
}

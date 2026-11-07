//! Profile storage. The UI owns the index schema (profile list, selection,
//! client settings); this module only persists it and the profile contents
//! as files under `<data>/profiles/`.

use std::fs;
use std::path::{Path, PathBuf};

use serde_json::{json, Value};

fn profiles_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("profiles")
}

fn content_path(data_dir: &Path, id: &str) -> Result<PathBuf, String> {
    let valid = !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if !valid {
        return Err(format!("invalid profile id: {id}"));
    }
    Ok(profiles_dir(data_dir).join(format!("{id}.json")))
}

/// Write via a temp file so a crash never leaves a half-written profile.
fn write_atomic(path: &Path, content: &str) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let temp = path.with_extension("tmp");
    fs::write(&temp, content).map_err(|error| error.to_string())?;
    fs::rename(&temp, path).map_err(|error| error.to_string())
}

pub fn load_index(data_dir: &Path) -> Value {
    fs::read_to_string(data_dir.join("profiles.json"))
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_else(|| json!({ "selected": null, "settings": {}, "profiles": [] }))
}

pub fn save_index(data_dir: &Path, index: &Value) -> Result<(), String> {
    let text = serde_json::to_string_pretty(index).map_err(|error| error.to_string())?;
    write_atomic(&data_dir.join("profiles.json"), &text)
}

pub fn read(data_dir: &Path, id: &str) -> Result<String, String> {
    fs::read_to_string(content_path(data_dir, id)?).map_err(|_| "配置内容不存在".to_owned())
}

pub fn write(data_dir: &Path, id: &str, content: &str) -> Result<(), String> {
    write_atomic(&content_path(data_dir, id)?, content)
}

pub fn delete(data_dir: &Path, id: &str) -> Result<(), String> {
    match fs::remove_file(content_path(data_dir, id)?) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.to_string()),
        _ => Ok(()),
    }
}

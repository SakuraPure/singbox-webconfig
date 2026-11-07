use std::time::Duration;

use serde_json::json;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};

use crate::clash;
use crate::kernel::Kernel;

pub fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn quit(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        app.state::<Kernel>().stop();
        app.exit(0);
    });
}

pub fn set_mode(app: &AppHandle, mode: &str) {
    let app = app.clone();
    let mode = mode.to_owned();
    std::thread::spawn(move || {
        let kernel = app.state::<Kernel>();
        let Some(controller) = kernel.controller() else { return };
        match clash::request(&controller, "PATCH", "/configs", Some(json!({ "mode": mode })), Duration::from_secs(5)) {
            Ok(_) => {
                let _ = app.emit("kernel://mode", mode);
            }
            Err(error) => kernel.log(format!("[desktop] 切换模式失败：{error}")),
        }
    });
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let item = |id: &str, text: &str| MenuItem::with_id(app, id, text, true, None::<&str>);
    let menu = Menu::with_items(
        app,
        &[
            &item("show", "显示主窗口")?,
            &PredefinedMenuItem::separator(app)?,
            &item("start", "启动内核")?,
            &item("stop", "停止内核")?,
            &PredefinedMenuItem::separator(app)?,
            &item("mode:Rule", "规则模式")?,
            &item("mode:Global", "全局模式")?,
            &item("mode:Direct", "直连模式")?,
            &PredefinedMenuItem::separator(app)?,
            &item("quit", "退出")?,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("sing-box 工坊客户端")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => show_main(app),
            // The UI owns profiles and overrides, so it builds the config.
            "start" => {
                let _ = app.emit("tray://start", ());
            }
            "stop" => {
                let app = app.clone();
                std::thread::spawn(move || {
                    app.state::<Kernel>().stop();
                });
            }
            "quit" => quit(app),
            id => {
                if let Some(mode) = id.strip_prefix("mode:") {
                    set_mode(app, mode);
                }
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

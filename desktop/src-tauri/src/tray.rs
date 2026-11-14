use std::sync::Mutex;
use std::time::Duration;

use serde::Deserialize;
use serde_json::json;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Wry};

use crate::clash;
use crate::kernel::Kernel;

const TITLE: &str = "sing-box 工坊客户端";
const MODES: [(&str, &str); 3] = [("Rule", "规则模式"), ("Global", "全局模式"), ("Direct", "直连模式")];

/// What the UI last reported; the tray mirrors it.
#[derive(Clone, Default, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TrayState {
    pub running: bool,
    pub applying: bool,
    pub mode: String,
    pub profile: String,
}

pub struct Tray {
    start: MenuItem<Wry>,
    stop: MenuItem<Wry>,
    modes: Vec<(String, CheckMenuItem<Wry>)>,
    state: Mutex<TrayState>,
}

impl Tray {
    pub fn sync(&self, app: &AppHandle, next: TrayState) {
        *self.state.lock().unwrap() = next.clone();
        let _ = self.start.set_enabled(!next.running && !next.applying);
        let _ = self.stop.set_enabled(next.running && !next.applying);
        self.check_mode(&next.mode, next.running);
        let mode = MODES
            .iter()
            .find(|(id, _)| id.eq_ignore_ascii_case(&next.mode))
            .map(|(_, label)| *label)
            .unwrap_or("");
        let line = if next.applying {
            "正在应用配置…".to_owned()
        } else if next.running {
            [Some("已连接"), (!next.profile.is_empty()).then_some(next.profile.as_str()), (!mode.is_empty()).then_some(mode)]
                .into_iter()
                .flatten()
                .collect::<Vec<_>>()
                .join(" · ")
        } else {
            "未连接".to_owned()
        };
        if let Some(tray) = app.tray_by_id("main") {
            let _ = tray.set_tooltip(Some(format!("{TITLE}\n{line}")));
        }
    }

    // Windows toggles a check item on click by itself, so always rewrite
    // every mode item from the known mode.
    fn check_mode(&self, mode: &str, running: bool) {
        for (id, item) in &self.modes {
            let _ = item.set_enabled(running);
            let _ = item.set_checked(running && id.eq_ignore_ascii_case(mode));
        }
    }

    fn restore_mode(&self) {
        let state = self.state.lock().unwrap().clone();
        self.check_mode(&state.mode, state.running);
    }
}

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

fn set_mode(app: &AppHandle, mode: &str) {
    app.state::<Tray>().restore_mode();
    let app = app.clone();
    let mode = mode.to_owned();
    std::thread::spawn(move || {
        let kernel = app.state::<Kernel>();
        let Some(controller) = kernel.controller() else { return };
        match clash::request(&controller, "PATCH", "/configs", Some(json!({ "mode": mode })), Duration::from_secs(5)) {
            // The UI re-renders on this event and syncs the tray back.
            Ok(_) => {
                let _ = app.emit("kernel://mode", mode);
            }
            Err(error) => kernel.log(format!("[desktop] 切换模式失败：{error}")),
        }
    });
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let item = |id: &str, text: &str| MenuItem::with_id(app, id, text, true, None::<&str>);
    let show = item("show", "显示主窗口")?;
    let start = item("start", "连接")?;
    let stop = item("stop", "断开")?;
    let quit_item = item("quit", "退出")?;
    let modes = MODES
        .iter()
        .map(|(id, label)| {
            CheckMenuItem::with_id(app, format!("mode:{id}"), *label, false, false, None::<&str>)
                .map(|item| (id.to_string(), item))
        })
        .collect::<tauri::Result<Vec<_>>>()?;
    stop.set_enabled(false)?;

    let menu = Menu::new(app)?;
    menu.append_items(&[&show, &PredefinedMenuItem::separator(app)?, &start, &stop, &PredefinedMenuItem::separator(app)?])?;
    for (_, mode) in &modes {
        menu.append(mode)?;
    }
    menu.append_items(&[&PredefinedMenuItem::separator(app)?, &quit_item])?;

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip(format!("{TITLE}\n未连接"))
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
    app.manage(Tray { start, stop, modes, state: Mutex::new(TrayState::default()) });
    Ok(())
}

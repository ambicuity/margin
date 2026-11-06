//! The Settings window (⌘,). macOS apps keep settings in their own non-modal
//! window rather than a sheet; this opens it, or brings it forward if it is
//! already open. The page is the same app bundle with `?window=settings`
//! (src/main.tsx renders SettingsWindow for it).

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

const LABEL: &str = "settings";
const WIDTH: f64 = 600.0;
const HEIGHT: f64 = 640.0;

#[tauri::command]
pub fn open_settings(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(LABEL) {
        window.unminimize().ok();
        return window.set_focus().map_err(|e| format!("Can’t show Settings: {e}"));
    }
    WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::App("index.html?window=settings".into()))
        .title("Settings")
        .inner_size(WIDTH, HEIGHT)
        .resizable(false)
        .minimizable(false)
        .maximizable(false)
        .center()
        .build()
        .map(|_| ())
        .map_err(|e| format!("Can’t open Settings: {e}"))
}

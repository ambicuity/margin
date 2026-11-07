//! The Settings window (⌘,). macOS apps keep settings in their own non-modal
//! window rather than a sheet; this opens it, or brings it forward if it is
//! already open. The page is the same app bundle with `?window=settings`
//! (src/main.tsx renders SettingsWindow for it).

use crate::i18n::{tr, trf};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

const LABEL: &str = "settings";
const MAIN_LABEL: &str = "main";
const WIDTH: f64 = 600.0;
const HEIGHT: f64 = 640.0;

#[tauri::command]
pub fn open_settings(app: AppHandle) -> Result<(), String> {
    // Settings could turn the lock off: not while Margin is locked.
    crate::lock::refuse_if_locked()?;
    if let Some(window) = app.get_webview_window(LABEL) {
        // Also the safety net if the page never showed itself (see below).
        window.show().ok();
        window.unminimize().ok();
        return window.set_focus().map_err(|e| trf("Can’t show Settings: {error}", &[("error", &e.to_string())]));
    }
    WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::App("index.html?window=settings".into()))
        .title(tr("Settings"))
        .inner_size(WIDTH, HEIGHT)
        .resizable(false)
        .minimizable(false)
        .maximizable(false)
        .center()
        // Hidden until the page has rendered (SettingsWindow.tsx calls show), so
        // a dark Mac never sees a white window first.
        .visible(false)
        .build()
        .map(|_| ())
        .map_err(|e| trf("Can’t open Settings: {error}", &[("error", &e.to_string())]))
}

/// True while the Settings window is the key window.
pub fn is_focused(app: &AppHandle) -> bool {
    app.get_webview_window(LABEL).and_then(|w| w.is_focused().ok()).unwrap_or(false)
}

pub fn close(app: &AppHandle) {
    if let Some(Err(err)) = app.get_webview_window(LABEL).map(|w| w.close()) {
        log::warn!("could not close Settings: {err}");
    }
}

/// Brings the main window forward, so a command run there is seen.
pub fn raise_main(app: &AppHandle) {
    if let Some(Err(err)) = app.get_webview_window(MAIN_LABEL).map(|w| w.set_focus()) {
        log::warn!("could not bring the main window forward: {err}");
    }
}

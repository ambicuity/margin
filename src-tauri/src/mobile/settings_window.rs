//! iPhone and iPad show Settings as a sheet inside the one window (the page
//! knows: src/platform), so there is no separate Settings window to manage.

use crate::i18n::tr;
use tauri::AppHandle;

#[tauri::command]
pub fn open_settings(_app: AppHandle) -> Result<(), String> {
    Err(tr("Settings open inside the window on this device."))
}

pub fn close(_app: &AppHandle) {}

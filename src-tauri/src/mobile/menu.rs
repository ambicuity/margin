//! iPhone and iPad have no menu bar. Margin's commands are reached from the
//! toolbar, the command palette and the keyboard's own shortcut list instead,
//! so these keep the Mac's command surface (the page calls them the same way)
//! and do nothing.

use tauri::{App, AppHandle};

pub fn attach(_app: &App) -> tauri::Result<()> {
    Ok(())
}

#[tauri::command]
pub fn set_menu_checked(_app: AppHandle, _id: String, _checked: bool) -> Result<(), String> {
    Ok(())
}

#[tauri::command]
pub fn set_menu_label(_app: AppHandle, _id: String, _label: String) -> Result<(), String> {
    Ok(())
}

//! Apple's Writing Tools (Proofread, Rewrite, Summarise…), on-device with
//! Apple Intelligence. WebKit already offers them for the selected text; this
//! opens them from Margin's own menu and palette.

/// Asks AppKit to show Writing Tools for the focused text; false when nothing
/// in the app can (macOS before 15.1, or Apple Intelligence turned off).
#[tauri::command]
pub async fn show_writing_tools(app: tauri::AppHandle) -> Result<bool, String> {
    #[cfg(target_os = "macos")]
    {
        let (tx, rx) = std::sync::mpsc::channel();
        app.run_on_main_thread(move || {
            let _ = tx.send(send_show_writing_tools());
        })
        .map_err(|e| e.to_string())?;
        Ok(rx.recv_timeout(std::time::Duration::from_secs(2)).unwrap_or(false))
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = app;
        Ok(false)
    }
}

#[cfg(target_os = "macos")]
fn send_show_writing_tools() -> bool {
    use objc2::sel;
    use objc2_app_kit::NSApplication;
    use objc2_foundation::MainThreadMarker;

    let Some(mtm) = MainThreadMarker::new() else { return false };
    let app = NSApplication::sharedApplication(mtm);
    // Safety: a nil target sends the action up the responder chain; the
    // selector takes one object argument (the sender), here nil.
    unsafe { app.sendAction_to_from(sel!(showWritingTools:), None, None) }
}

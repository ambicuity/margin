//! PDF export goes through the system print panel. Tauri's print() never names
//! the print job, so the Save as PDF dialog always suggested "Margin.pdf"; on
//! macOS the job is created here so it carries the document's name.

#[tauri::command]
pub fn print_page(window: tauri::WebviewWindow, title: Option<String>) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        print_named(&window, title.unwrap_or_default())
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = title;
        window.print().map_err(|e| format!("Can’t open the print panel: {e}"))
    }
}

#[cfg(target_os = "macos")]
fn print_named(window: &tauri::WebviewWindow, title: String) -> Result<(), String> {
    use objc2_app_kit::NSPrintInfo;
    use objc2_foundation::NSString;
    use objc2_web_kit::WKWebView;

    window
        .with_webview(move |webview| {
            // Safety: on macOS the platform webview is a live WKWebView, and this
            // closure runs on the main thread, as AppKit requires.
            unsafe {
                let view: &WKWebView = &*(webview.inner() as *const WKWebView);
                let info = NSPrintInfo::sharedPrintInfo();
                // The page's @page rule sets the margins, as with Tauri's own print().
                info.setTopMargin(0.0);
                info.setRightMargin(0.0);
                info.setBottomMargin(0.0);
                info.setLeftMargin(0.0);
                let operation = view.printOperationWithPrintInfo(&info);
                if !title.trim().is_empty() {
                    operation.setJobTitle(Some(&NSString::from_str(title.trim())));
                }
                operation.setCanSpawnSeparateThread(true);
                if let Some(ns_window) = view.window() {
                    operation.runOperationModalForWindow_delegate_didRunSelector_contextInfo(
                        &ns_window,
                        None,
                        None,
                        std::ptr::null_mut(),
                    );
                }
            }
        })
        .map_err(|e| format!("Can’t open the print panel: {e}"))
}

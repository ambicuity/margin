//! iPhone and iPad: the view controller to present system sheets from (share
//! sheet, folder picker): the one on top of the window's stack — the window's
//! root, or whatever it already presents — so a sheet opened while another is
//! showing still appears.

use objc2::rc::Retained;
use objc2_ui_kit::{UIView, UIViewController};

/// The topmost presented controller of the window showing `webview` (Tauri's WKWebView).
///
/// # Safety
/// `webview` must be the live WKWebView Tauri hands to `with_webview`, used on the main thread.
pub unsafe fn top_controller(webview: *mut std::ffi::c_void, fallback: *mut std::ffi::c_void) -> Option<Retained<UIViewController>> {
    // SAFETY: per the contract above.
    let view: &UIView = unsafe { &*(webview as *const UIView) };
    let mut top = match view.window().and_then(|w| w.rootViewController()) {
        Some(root) => root,
        // SAFETY: Tauri's controller for this webview, live on the main thread.
        None => unsafe { Retained::retain(fallback as *mut UIViewController)? },
    };
    while let Some(next) = top.presentedViewController() {
        top = next;
    }
    Some(top)
}

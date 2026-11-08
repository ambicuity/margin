//! Scan Text (iPhone and iPad): text from the camera, typed where the caret
//! is — iOS's Live Text camera input, as iA Writer offers it. The editor is the
//! web view's text input, so the request goes up the responder chain from the
//! first responder (`captureTextFromCamera:` sent to nil), which is that input
//! while the editor has focus. iOS shows the camera inside the keyboard area
//! and inserts what it reads; nothing is stored or seen by Margin. No camera
//! permission is needed: the camera runs in the system's own process.

/// Whether something took the request (false without a camera, or on the Mac).
/// Synchronous, so Tauri runs it on the main thread, as UIKit requires.
#[tauri::command]
pub fn scan_text() -> bool {
    scan()
}

#[cfg(target_os = "ios")]
fn scan() -> bool {
    use objc2::runtime::{AnyObject, Sel};
    use objc2::{msg_send, sel, MainThreadMarker};
    use objc2_ui_kit::UIApplication;
    let Some(mtm) = MainThreadMarker::new() else {
        log::warn!("scan text asked for off the main thread");
        return false;
    };
    let app = UIApplication::sharedApplication(mtm);
    let action: Sel = sel!(captureTextFromCamera:);
    let nil: *const AnyObject = std::ptr::null();
    // SAFETY: `sendAction:to:from:forEvent:` is UIApplication's public API; a nil target,
    // sender and event are documented as allowed (nil target = the responder chain).
    unsafe { msg_send![&*app, sendAction: action, to: nil, from: nil, forEvent: nil] }
}

#[cfg(not(target_os = "ios"))]
fn scan() -> bool {
    false
}

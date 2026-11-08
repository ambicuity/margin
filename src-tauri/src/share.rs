//! The share sheet (iPhone, iPad): exports leave the app the iOS way — Save to
//! Files, AirDrop, Mail, another app — instead of a save dialog, which iOS
//! doesn't have. The file is written to a private temporary folder first, so
//! the sheet shares a real, named file (`Essay.docx`, not raw bytes).

use std::path::{Path, PathBuf};

use crate::commands::files::MAX_SAVE_BYTES;
use crate::commands::valid_name;
#[cfg(not(target_os = "ios"))]
use crate::i18n::tr;
use crate::i18n::trf;
use crate::lock::refuse_if_locked;

/// Where shared files wait for the sheet: emptied before each share.
#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
fn share_dir(temp: &Path) -> PathBuf {
    temp.join("Margin Share")
}

/// Writes `bytes` as `name` in a fresh share folder under `temp`; returns the file.
#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
pub fn stage(temp: &Path, name: &str, bytes: &[u8]) -> Result<PathBuf, String> {
    valid_name(name)?;
    if bytes.len() > MAX_SAVE_BYTES {
        return Err(trf("Can’t save {path}: it is larger than 200 MB", &[("path", name)]));
    }
    let dir = share_dir(temp);
    // Last time's file goes: one shared file at a time, nothing piling up.
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).map_err(|e| trf("Can’t share {name}: {error}", &[("name", name), ("error", &e.to_string())]))?;
    let path = dir.join(name.trim());
    std::fs::write(&path, bytes).map_err(|e| trf("Can’t share {name}: {error}", &[("name", name), ("error", &e.to_string())]))?;
    Ok(path)
}

/// Shows the share sheet for a file named `name` with these contents.
#[tauri::command]
pub fn share_file(window: tauri::WebviewWindow, name: String, bytes: Vec<u8>) -> Result<(), String> {
    refuse_if_locked()?;
    #[cfg(target_os = "ios")]
    {
        let path = stage(&std::env::temp_dir(), &name, &bytes)?;
        present_file(&window, &path)
    }
    #[cfg(not(target_os = "ios"))]
    {
        let _ = (window, name, bytes);
        Err(tr("Sharing isn’t available on this device."))
    }
}

/// Shows the share sheet for a file already on disk (iOS); elsewhere it says sharing isn't here.
pub fn present_file(window: &tauri::WebviewWindow, path: &Path) -> Result<(), String> {
    #[cfg(target_os = "ios")]
    {
        ios::present(window, path)
    }
    #[cfg(not(target_os = "ios"))]
    {
        let _ = (window, path);
        Err(tr("Sharing isn’t available on this device."))
    }
}

#[cfg(target_os = "ios")]
mod ios {
    use std::path::Path;

    use objc2::rc::Retained;
    use objc2::runtime::AnyObject;
    use objc2::{MainThreadMarker, MainThreadOnly};
    use objc2_foundation::{NSArray, NSString, NSURL};
    use objc2_ui_kit::{UIActivityViewController, UIDevice, UIModalPresentationStyle, UIUserInterfaceIdiom};

    use crate::i18n::trf;

    pub fn present(window: &tauri::WebviewWindow, path: &Path) -> Result<(), String> {
        let path = path.to_string_lossy().into_owned();
        let shown = path.clone();
        window
            .with_webview(move |webview| {
                let Some(mtm) = MainThreadMarker::new() else { return };
                // SAFETY: Tauri's live WKWebView and controller, on the main thread (with_webview).
                let Some(host) = (unsafe { crate::presenter::top_controller(webview.inner(), webview.view_controller()) }) else { return };
                let url = NSURL::fileURLWithPath(&NSString::from_str(&path));
                let item: Retained<AnyObject> = url.into();
                let items = NSArray::from_retained_slice(&[item]);
                // SAFETY: activity items may be any objects; a file URL is the documented kind.
                let sheet = unsafe {
                    UIActivityViewController::initWithActivityItems_applicationActivities(UIActivityViewController::alloc(mtm), &items, None)
                };
                // iPhone: a page sheet from the bottom (the standard look); iPad: a popover
                // anchored at the bottom centre, where the toolbar is. (The sheet needs the
                // UIScene lifecycle — Info.ios.plist — or it gets landscape geometry and
                // shows half off the screen.)
                let is_pad = UIDevice::currentDevice(mtm).userInterfaceIdiom() == UIUserInterfaceIdiom::Pad;
                if !is_pad {
                    sheet.setModalPresentationStyle(UIModalPresentationStyle::PageSheet);
                }
                if let (true, Some(popover), Some(view)) = (is_pad, sheet.popoverPresentationController(), host.view()) {
                    let b = view.bounds();
                    popover.setSourceView(Some(&view));
                    popover.setSourceRect(objc2_foundation::NSRect::new(
                        objc2_foundation::NSPoint::new(b.size.width / 2.0, b.size.height - 60.0),
                        objc2_foundation::NSSize::new(1.0, 1.0),
                    ));
                }
                host.presentViewController_animated_completion(&sheet, true, None);
            })
            .map_err(|e| trf("Can’t share {name}: {error}", &[("name", &shown), ("error", &e.to_string())]))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stages_one_named_file_and_clears_the_last_one() {
        let temp = tempfile::tempdir().unwrap();
        let first = stage(temp.path(), "Essay.docx", b"one").unwrap();
        assert_eq!(first.file_name().unwrap(), "Essay.docx");
        assert_eq!(std::fs::read(&first).unwrap(), b"one");
        let second = stage(temp.path(), "Notes.md", b"two").unwrap();
        assert!(!first.exists(), "the previous share is cleared");
        assert_eq!(std::fs::read(second).unwrap(), b"two");
    }

    #[test]
    fn refuses_names_that_are_paths() {
        let temp = tempfile::tempdir().unwrap();
        assert!(stage(temp.path(), "../escape.md", b"x").is_err());
        assert!(stage(temp.path(), "a/b.md", b"x").is_err());
        assert!(stage(temp.path(), "", b"x").is_err());
    }
}

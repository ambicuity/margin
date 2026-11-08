//! macOS display settings the web view cannot read itself, and trackpad feedback. WebKit may not
//! implement `prefers-reduced-transparency`, so the frontend asks here
//! (src/app/useDisplayOptions.ts) and mirrors the answer onto <html>.

/// Reduce transparency: on the Mac System Settings ▸ Accessibility ▸ Display,
/// on iPhone and iPad Settings ▸ Accessibility ▸ Display & Text Size. Liquid
/// Glass and every blurred surface turn opaque when it is on.
///
/// A synchronous command: Tauri runs it on the main thread, where AppKit and
/// UIKit expect to be called.
#[tauri::command]
pub fn reduce_transparency() -> bool {
    #[cfg(target_os = "macos")]
    {
        objc2_app_kit::NSWorkspace::sharedWorkspace().accessibilityDisplayShouldReduceTransparency()
    }
    #[cfg(target_os = "ios")]
    {
        objc2_ui_kit::UIAccessibilityIsReduceTransparencyEnabled()
    }
    #[cfg(not(any(target_os = "macos", target_os = "ios")))]
    {
        false
    }
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    #[test]
    fn reads_the_system_setting_without_panicking() {
        // The value depends on this Mac; the call itself must be safe to make.
        let _ = super::reduce_transparency();
    }

    #[test]
    fn system_accent_is_none_or_valid_srgb() {
        if let Some(rgb) = super::system_accent() {
            assert!(rgb.iter().all(|c| (0.0..=1.0).contains(c)), "{rgb:?}");
        }
    }
}

/// The macOS accent colour as sRGB 0–1 channels, or `None` when the person has
/// chosen Multicolor (System Settings ▸ Appearance), which lets each app keep its
/// own accent. The frontend keeps only hue and chroma (src/app/systemAccent.ts).
#[tauri::command]
pub fn system_accent() -> Option<[f64; 3]> {
    #[cfg(target_os = "macos")]
    {
        use objc2_app_kit::{NSColor, NSColorSpace};
        use objc2_foundation::{NSString, NSUserDefaults};

        // Multicolor is the absence of a choice: the global key is not set.
        let chosen = NSUserDefaults::standardUserDefaults().objectForKey(&NSString::from_str("AppleAccentColor"));
        chosen?;
        let srgb = NSColor::controlAccentColor().colorUsingColorSpace(&NSColorSpace::sRGBColorSpace())?;
        Some([srgb.redComponent(), srgb.greenComponent(), srgb.blueComponent()])
    }
    #[cfg(not(target_os = "macos"))]
    {
        None
    }
}

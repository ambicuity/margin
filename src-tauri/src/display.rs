//! macOS display settings the web view cannot read itself, and trackpad feedback. WebKit may not
//! implement `prefers-reduced-transparency`, so the frontend asks here
//! (src/app/useDisplayOptions.ts) and mirrors the answer onto <html>.

/// System Settings ▸ Accessibility ▸ Display ▸ Reduce transparency.
///
/// A synchronous command: Tauri runs it on the main thread, where AppKit
/// expects to be called.
#[tauri::command]
pub fn reduce_transparency() -> bool {
    #[cfg(target_os = "macos")]
    {
        objc2_app_kit::NSWorkspace::sharedWorkspace().accessibilityDisplayShouldReduceTransparency()
    }
    #[cfg(not(target_os = "macos"))]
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

/// One "alignment" tap on a Force Touch trackpad, played when a panel divider
/// settles on its default width. Synchronous, so it runs on the main thread.
#[tauri::command]
pub fn haptic_align() {
    #[cfg(target_os = "macos")]
    {
        use objc2_app_kit::{NSHapticFeedbackManager, NSHapticFeedbackPattern, NSHapticFeedbackPerformanceTime, NSHapticFeedbackPerformer};
        NSHapticFeedbackManager::defaultPerformer()
            .performFeedbackPattern_performanceTime(NSHapticFeedbackPattern::Alignment, NSHapticFeedbackPerformanceTime::Now);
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

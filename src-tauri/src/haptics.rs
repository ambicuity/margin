//! Haptic feedback, where Apple's HIG uses it: the Mac's Force Touch trackpad
//! taps on alignment (a panel divider settling on its default width); iPhone
//! answers a long-press menu, a swipe crossing into the Trash, and success or
//! warning. Each platform plays what it has and ignores the rest.

/// The feedback the page asks for (src/app/haptics.ts).
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Haptic {
    /// Something snapped into place (Mac trackpad: alignment).
    Alignment,
    /// A choice changed or a menu opened (iPhone: selection).
    Selection,
    /// A threshold was crossed, e.g. a swipe arming the Trash (iPhone: medium impact).
    Impact,
    Success,
    Warning,
}

/// Synchronous, so Tauri runs it on the main thread, as AppKit and UIKit require.
#[tauri::command]
pub fn haptic(kind: Haptic) {
    play(kind);
}

#[cfg(target_os = "macos")]
fn play(kind: Haptic) {
    use objc2_app_kit::{NSHapticFeedbackManager, NSHapticFeedbackPattern, NSHapticFeedbackPerformanceTime, NSHapticFeedbackPerformer};
    let pattern = match kind {
        Haptic::Alignment => NSHapticFeedbackPattern::Alignment,
        Haptic::Impact => NSHapticFeedbackPattern::LevelChange,
        // The trackpad has no selection tick; the HIG keeps Mac haptics to alignment and levels.
        Haptic::Selection | Haptic::Success | Haptic::Warning => return,
    };
    NSHapticFeedbackManager::defaultPerformer().performFeedbackPattern_performanceTime(pattern, NSHapticFeedbackPerformanceTime::Now);
}

#[cfg(target_os = "ios")]
// initWithStyle: is deprecated from iOS 17.5 in favour of a view-bound
// generator; Margin supports iOS 16, where only this one exists.
#[allow(deprecated)]
fn play(kind: Haptic) {
    use objc2::{MainThreadMarker, MainThreadOnly};
    use objc2_ui_kit::{
        UIImpactFeedbackGenerator, UIImpactFeedbackStyle, UINotificationFeedbackGenerator, UINotificationFeedbackType,
        UISelectionFeedbackGenerator,
    };
    let Some(mtm) = MainThreadMarker::new() else {
        log::warn!("haptic asked for off the main thread");
        return;
    };
    match kind {
        Haptic::Selection => UISelectionFeedbackGenerator::new(mtm).selectionChanged(),
        Haptic::Alignment => UIImpactFeedbackGenerator::initWithStyle(UIImpactFeedbackGenerator::alloc(mtm), UIImpactFeedbackStyle::Light).impactOccurred(),
        Haptic::Impact => UIImpactFeedbackGenerator::initWithStyle(UIImpactFeedbackGenerator::alloc(mtm), UIImpactFeedbackStyle::Medium).impactOccurred(),
        Haptic::Success => UINotificationFeedbackGenerator::new(mtm).notificationOccurred(UINotificationFeedbackType::Success),
        Haptic::Warning => UINotificationFeedbackGenerator::new(mtm).notificationOccurred(UINotificationFeedbackType::Warning),
    }
}

#[cfg(not(any(target_os = "macos", target_os = "ios")))]
fn play(_kind: Haptic) {}

#[cfg(test)]
mod tests {
    use super::Haptic;

    #[test]
    fn the_page_names_kinds_in_camel_case() {
        let kinds: Vec<Haptic> = serde_json::from_str(r#"["alignment","selection","impact","success","warning"]"#).unwrap();
        assert_eq!(kinds, vec![Haptic::Alignment, Haptic::Selection, Haptic::Impact, Haptic::Success, Haptic::Warning]);
        assert!(serde_json::from_str::<Haptic>(r#""boom""#).is_err());
    }
}

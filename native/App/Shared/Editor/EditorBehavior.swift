import MarginKit
import SwiftUI
#if os(macOS)
import AppKit
#else
import UIKit
#endif

/// Focus mode: off, or what stays bright (Settings and the View menu).
enum FocusMode: String, CaseIterable, Identifiable {
    case off, sentence, paragraph
    var id: String { rawValue }
    var unit: FocusUnit? {
        switch self {
        case .off: nil
        case .sentence: .sentence
        case .paragraph: .paragraph
        }
    }
    var label: LocalizedStringKey {
        switch self {
        case .off: "Off"
        case .sentence: "Sentence"
        case .paragraph: "Paragraph"
        }
    }
}

/// How the editor behaves beyond its look.
struct EditorBehavior: Equatable {
    var focus: FocusMode = .off
    var typewriter = false
}

extension SettingsKey {
    /// What Focus last kept bright (sentence or paragraph), for turning it on again with ⌘D.
    static let focusUnit = "focusUnit"
    static let focus = "focusMode"
    static let typewriter = "typewriter"
}

extension NSTextLayoutManager {
    /// The top of the line fragment holding `location`, in text-container coordinates.
    func lineTop(at location: Int) -> CGFloat? {
        guard let content = textContentManager,
              let at = content.location(documentRange.location, offsetBy: location) else { return nil }
        ensureLayout(for: NSTextRange(location: at))
        return textLayoutFragment(for: at)?.layoutFragmentFrame.minY
    }
}

/// View ▸ Enable Focus Mode (⌘D, the Tauri app's): on with the unit last used, and off.
enum FocusToggle {
    static func toggle(defaults: UserDefaults = .standard) {
        let current = FocusMode(rawValue: defaults.string(forKey: SettingsKey.focus) ?? "") ?? .off
        if current == .off {
            let last = FocusMode(rawValue: defaults.string(forKey: SettingsKey.focusUnit) ?? "") ?? .sentence
            defaults.set((last == .off ? FocusMode.sentence : last).rawValue, forKey: SettingsKey.focus)
        } else {
            defaults.set(current.rawValue, forKey: SettingsKey.focusUnit)
            defaults.set(FocusMode.off.rawValue, forKey: SettingsKey.focus)
        }
    }
}

extension EditorController {
    /// Format ▸ Heading 1, 2, 3.
    func heading(_ level: Int) {
        guard let (text, selection) = textAndSelection else { return }
        apply(MarkdownEditing.heading(level, text: text, selection: selection))
    }
}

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

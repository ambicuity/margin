import MarginKit
import SwiftUI
#if os(macOS)
import AppKit
#else
import UIKit
#endif

/// View ▸ Fold Section, Unfold Section, Fold All Sections, Unfold All Sections (⌥⌘← → and
/// ⌥⇧⌘← →, the Tauri app's). MarginKit's `Folds` decides what is hidden; the editors draw it.
enum FoldCommand: String, CaseIterable, Identifiable {
    case fold, unfold, foldAll, unfoldAll
    var id: String { rawValue }

    var title: String {
        switch self {
        case .fold: String(localized: "Fold Section")
        case .unfold: String(localized: "Unfold Section")
        case .foldAll: String(localized: "Fold All Sections")
        case .unfoldAll: String(localized: "Unfold All Sections")
        }
    }

    var symbol: String {
        switch self {
        case .fold: "chevron.right"
        case .unfold: "chevron.down"
        case .foldAll: "rectangle.compress.vertical"
        case .unfoldAll: "rectangle.expand.vertical"
        }
    }
}

extension EditorController {
    func perform(_ command: FoldCommand) {
        guard let (text, selection) = textAndSelection else { return }
        let caret = selection.location
        let changed: Bool
        switch command {
        case .fold: changed = folds.fold(at: caret, in: text)
        case .unfold: changed = folds.unfold(at: caret, in: text)
        case .foldAll: changed = folds.foldAll(in: text)
        case .unfoldAll: changed = folds.unfoldAll()
        }
        guard changed else { return }
        parkCaret()
        showFolds?()
    }

    /// The fold marker ("⋯ 12 lines") and the fold button beside a heading.
    func toggleFold(heading: Int) {
        guard let (text, _) = textAndSelection else { return }
        folds.toggle(heading: heading, in: text)
        parkCaret()
        showFolds?()
    }

    /// A caret inside lines that just folded waits on their heading.
    private func parkCaret() {
        guard let textView, let (text, selection) = textAndSelection else { return }
        let parked = folds.parked(selection.location, in: text)
        guard parked != selection.location || (selection.length > 0 && folds.parked(NSMaxRange(selection), in: text) != NSMaxRange(selection)) else { return }
        let range = NSRange(location: parked, length: 0)
        #if os(macOS)
        textView.setSelectedRange(range)
        #else
        textView.selectedRange = range
        #endif
    }

    /// A jump into folded lines (the outline, a Find match, a palette hit) opens them first.
    func open(foldsTouching range: NSRange) {
        guard !folds.isEmpty, let (text, _) = textAndSelection, folds.unfold(touching: range, in: text) else { return }
        showFolds?()
    }

    /// The selection changed from `old`: a caret that stepped into a fold steps over it (the
    /// returned place, when it must move), and a selection reaching into one opens it.
    func selectionMoved(from old: NSRange, to new: NSRange, in text: String) -> NSRange? {
        guard !folds.isEmpty else { return nil }
        if new.length == 0 {
            let stepped = folds.stepped(from: old.location, to: new.location, in: text)
            return stepped == new.location ? nil : NSRange(location: stepped, length: 0)
        }
        if folds.unfold(touching: new, in: text) { showFolds?() }
        return nil
    }
}

extension NSTextLayoutManager {
    /// Where the caret would be drawn at `location`, in text-container coordinates.
    func caretFrame(at location: Int) -> CGRect? {
        guard let content = textContentManager, let at = content.location(documentRange.location, offsetBy: location) else { return nil }
        ensureLayout(for: NSTextRange(location: at))
        var frame: CGRect?
        enumerateTextSegments(in: NSTextRange(location: at), type: .standard, options: [.rangeNotRequired]) { _, segment, _, _ in
            frame = segment
            return false
        }
        return frame
    }
}

/// What a fold marker says: "⋯ 12 lines".
enum FoldMarker {
    static func title(_ fold: Fold) -> String { "⋯ " + String(localized: "\(fold.lines) lines") }
    static var hint: String { String(localized: "Unfold Section") }
}

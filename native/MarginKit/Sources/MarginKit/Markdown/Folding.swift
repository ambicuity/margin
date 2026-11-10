import Foundation

/// One folded section: its heading, and the lines under it that aren't shown.
public struct Fold: Equatable, Sendable {
    /// Where the heading's line starts.
    public let heading: Int
    /// The end of the heading's text (before its line break): where a caret waits.
    public let headingEnd: Int
    /// The hidden lines, whole: from the line after the heading to the end of the section's
    /// last line with text (blank lines before the next heading stay).
    public let range: NSRange
    public let lines: Int
    /// Whether the hidden lines end with a line break (false only at the very end of the text).
    public let endsWithBreak: Bool
}

/// Section folding (the Tauri app's src/editor/extensions/sectionFolding.ts): a heading's
/// section — up to the next heading of the same or a higher level — folds away. Only what is
/// shown changes; the text is whole. Folded headings are kept by where their line starts
/// (UTF-16) and follow the text as it changes.
public struct Folds: Equatable, Sendable {
    public private(set) var headings: [Int] = []
    /// Not part of what a `Folds` is: two with the same headings are equal.
    private let memo = Memo()

    public init() {}

    public static func == (a: Folds, b: Folds) -> Bool { a.headings == b.headings }

    private final class Memo: @unchecked Sendable {
        // Read and written only where the editor is (one thread); the lock makes that a fact.
        private let lock = NSLock()
        private var value: (text: String, headings: [Int], folds: [Fold])?
        var last: (text: String, headings: [Int], folds: [Fold])? {
            get { lock.withLock { value } }
            set { lock.withLock { value = newValue } }
        }
    }

    public var isEmpty: Bool { headings.isEmpty }

    // MARK: What a heading hides

    static func fold(_ items: [OutlineItem], _ index: Int, text: String) -> Fold? {
        let ns = text as NSString
        let section = Sections.range(items, index, text: text)
        let line = ns.lineRange(for: NSRange(location: items[index].location, length: 0))
        var end = NSMaxRange(section)
        // Blank lines at the section's end stay visible.
        while end > NSMaxRange(line) {
            let last = ns.lineRange(for: NSRange(location: end - 1, length: 0))
            guard ns.substring(with: last).trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { break }
            end = last.location
        }
        guard end > NSMaxRange(line) else { return nil }
        let range = NSRange(location: NSMaxRange(line), length: end - NSMaxRange(line))
        let hidden = ns.substring(with: range)
        let breaks = hidden.utf16.reduce(0) { $0 + ($1 == 10 ? 1 : 0) }
        var headingEnd = NSMaxRange(line)
        while headingEnd > line.location, let scalar = Unicode.Scalar(ns.character(at: headingEnd - 1)), CharacterSet.newlines.contains(scalar) {
            headingEnd -= 1
        }
        let endsWithBreak = hidden.hasSuffix("\n")
        return Fold(heading: line.location, headingEnd: headingEnd, range: range, lines: breaks + (endsWithBreak ? 0 : 1), endsWithBreak: endsWithBreak)
    }

    /// The foldable section the caret is in: its own heading's line, or the nearest heading
    /// above whose section reaches it.
    static func section(at caret: Int, items: [OutlineItem], text: String) -> Fold? {
        let length = (text as NSString).length
        for index in items.indices.reversed() where items[index].location <= caret {
            guard let fold = fold(items, index, text: text) else { continue }
            let section = Sections.range(items, index, text: text)
            if caret < NSMaxRange(section) || NSMaxRange(section) == length { return fold }
        }
        return nil
    }

    /// The heading whose line holds `location`, when it has lines under it to fold (the fold
    /// button beside a heading): where its line starts.
    public static func foldableHeading(at location: Int, in text: String) -> Int? {
        let ns = text as NSString
        let start = Sections.lineStart(ns, max(0, min(location, ns.length)))
        let items = Outline.items(text)
        guard let index = items.firstIndex(where: { $0.location == start }), fold(items, index, text: text) != nil else { return nil }
        return start
    }

    /// The folded sections, in order. Asked on every move of the caret while something is
    /// folded, so the answer for the last text is remembered.
    public func hidden(in text: String) -> [Fold] {
        guard !headings.isEmpty else { return [] }
        if let last = memo.last, last.headings == headings, last.text == text { return last.folds }
        let items = Outline.items(text)
        let folds = headings.compactMap { heading in
            items.firstIndex { $0.location == heading }.flatMap { Self.fold(items, $0, text: text) }
        }
        memo.last = (text, headings, folds)
        return folds
    }

    // MARK: Commands

    /// View ▸ Fold Section; false when there is nothing to fold or it is folded already.
    public mutating func fold(at caret: Int, in text: String) -> Bool {
        guard let fold = Self.section(at: caret, items: Outline.items(text), text: text), !headings.contains(fold.heading) else { return false }
        insert(fold.heading)
        return true
    }

    /// View ▸ Unfold Section: opens the folded section the caret is on.
    public mutating func unfold(at caret: Int, in text: String) -> Bool {
        guard let fold = Self.section(at: caret, items: Outline.items(text), text: text), headings.contains(fold.heading) else { return false }
        headings.removeAll { $0 == fold.heading }
        return true
    }

    /// View ▸ Fold All Sections: every top-level section (subsections fold with their parent).
    public mutating func foldAll(in text: String) -> Bool {
        let items = Outline.items(text)
        var changed = false
        var covered = 0
        for index in items.indices where items[index].location >= covered {
            guard let fold = Self.fold(items, index, text: text) else { continue }
            covered = NSMaxRange(fold.range)
            if !headings.contains(fold.heading) {
                insert(fold.heading)
                changed = true
            }
        }
        return changed
    }

    public mutating func unfoldAll() -> Bool {
        guard !headings.isEmpty else { return false }
        headings = []
        return true
    }

    /// The fold button and the "⋯ n lines" marker: folds or opens the heading whose line starts at `heading`.
    public mutating func toggle(heading: Int, in text: String) {
        if headings.contains(heading) {
            headings.removeAll { $0 == heading }
        } else {
            let items = Outline.items(text)
            guard let index = items.firstIndex(where: { $0.location == heading }), Self.fold(items, index, text: text) != nil else { return }
            insert(heading)
        }
    }

    private mutating func insert(_ heading: Int) {
        headings = (headings + [heading]).sorted()
    }

    // MARK: The caret and the selection

    private static func isInside(_ location: Int, _ fold: Fold, length: Int) -> Bool {
        let end = NSMaxRange(fold.range)
        // A fold that reaches the very end of the text (no line break after it) holds the end too.
        return location >= fold.range.location && (location < end || (location == end && end == length && !fold.endsWithBreak))
    }

    /// Where a caret may be: unchanged, or on the heading of the fold that would hide it.
    public func parked(_ caret: Int, in text: String) -> Int {
        let length = (text as NSString).length
        return hidden(in: text).first { Self.isInside(caret, $0, length: length) }?.headingEnd ?? caret
    }

    /// A caret moved from `old` to `new` (an arrow key): into a fold from its heading it lands
    /// after the hidden lines, otherwise on the heading.
    public func stepped(from old: Int, to new: Int, in text: String) -> Int {
        let length = (text as NSString).length
        guard let fold = hidden(in: text).first(where: { Self.isInside(new, $0, length: length) }) else { return new }
        let after = NSMaxRange(fold.range)
        return old <= fold.headingEnd && !Self.isInside(after, fold, length: length) ? after : fold.headingEnd
    }

    /// A selection that reaches into a fold, or across one (a Find match, a jump, Shift with an
    /// arrow), opens it: what would be typed over or deleted is seen first. The whole text
    /// selected (Select All) opens nothing — replacing everything is what was asked for.
    public mutating func unfold(touching selection: NSRange, in text: String) -> Bool {
        let length = (text as NSString).length
        if selection.location == 0, selection.length >= length { return false }
        let opened = hidden(in: text).filter { fold in
            Self.isInside(selection.location, fold, length: length) || Self.isInside(NSMaxRange(selection), fold, length: length)
                || NSIntersectionRange(selection, fold.range).length > 0
        }
        guard !opened.isEmpty else { return false }
        headings.removeAll { heading in opened.contains { $0.heading == heading } }
        return true
    }

    // MARK: Following the text

    /// The text changed: `range` of the old text became `replacement`; `text` is the new text.
    /// Folds move with their headings; a change inside a fold, or a line break typed at the end
    /// of its heading, opens it; a fold whose heading is gone is forgotten.
    public mutating func edited(range: NSRange, replacement: String, in text: String) {
        guard !headings.isEmpty else { return }
        let ns = text as NSString
        let delta = (replacement as NSString).length - range.length
        let moved = headings.map { heading -> Int in
            let at = NSMaxRange(range) <= heading ? heading + delta : range.location >= heading ? heading : range.location
            return Sections.lineStart(ns, max(0, min(at, ns.length)))
        }
        let items = Outline.items(text)
        headings = Array(Set(moved)).sorted().filter { heading in
            guard let index = items.firstIndex(where: { $0.location == heading }), let fold = Self.fold(items, index, text: text) else { return false }
            let inside = range.location >= fold.headingEnd && range.location < NSMaxRange(fold.range)
            return !(inside && (range.location > fold.headingEnd || replacement.contains("\n")))
        }
    }

    /// Without knowing the change (an Undo on iOS): keeps the folds whose headings still stand.
    public mutating func validate(in text: String) {
        guard !headings.isEmpty else { return }
        headings = hidden(in: text).map(\.heading)
    }
}

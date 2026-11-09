import Foundation

/// A heading and everything up to the next heading of the same or higher level (subsections move
/// with it): the outline shows which one the caret is in, and moves them — ⌥↑ / ⌥↓ among their
/// siblings, or dragged before another heading. UTF-16 offsets. The Tauri app's
/// src/lib/markdown/sections.ts.
public enum Sections {
    public struct Moved: Equatable, Sendable {
        public let text: String
        /// Where the moved section now starts.
        public let offset: Int
    }

    /// The start of the line holding `offset` (an indented heading's offset may point past its indent).
    static func lineStart(_ text: NSString, _ offset: Int) -> Int {
        let newline = text.range(of: "\n", options: .backwards, range: NSRange(location: 0, length: min(offset, text.length)))
        return newline.location == NSNotFound ? 0 : newline.location + 1
    }

    public static func range(_ items: [OutlineItem], _ index: Int, text: String) -> NSRange {
        let ns = text as NSString
        let item = items[index]
        let next = items[(index + 1)...].first { $0.level <= item.level }
        let from = lineStart(ns, item.location)
        let to = next.map { lineStart(ns, $0.location) } ?? ns.length
        return NSRange(location: from, length: to - from)
    }

    /// The section the caret is in; -1 above the first heading.
    public static func current(_ items: [OutlineItem], caret: Int) -> Int {
        var found = -1
        for (i, item) in items.enumerated() where item.location <= caret { found = i }
        return found
    }

    /// Moves section `index` before the heading at `target` (or to the end, at the text's length).
    /// Sections are joined by one blank line; the document keeps its own ending.
    public static func move(_ text: String, _ items: [OutlineItem], _ index: Int, before target: Int) -> Moved? {
        let ns = text as NSString
        let section = range(items, index, text: text)
        let (from, to) = (section.location, NSMaxRange(section))
        let start = target >= ns.length ? ns.length : lineStart(ns, target)
        if start >= from && start <= to { return nil }
        var block = ns.substring(with: section)
        while block.hasSuffix("\n") { block.removeLast() }
        let rest = ns.substring(to: from) + ns.substring(from: to)
        let at = start > to ? start - (to - from) : start
        let before = (rest as NSString).substring(to: at)
        let lead = at == 0 || before.hasSuffix("\n\n") ? "" : before.hasSuffix("\n") ? "\n" : "\n\n"
        var joined = before + lead + block + "\n\n" + (rest as NSString).substring(from: at)
        let ending = String(text.reversed().prefix(while: { $0 == "\n" }))
        while joined.hasSuffix("\n") { joined.removeLast() }
        return Moved(text: joined + ending, offset: at + (lead as NSString).length)
    }

    /// ⌥↑ / ⌥↓: swaps a section with its previous or next sibling, never past its parent.
    public static func step(_ text: String, _ items: [OutlineItem], _ index: Int, down: Bool) -> Moved? {
        let level = items[index].level
        var k = index + (down ? 1 : -1)
        var sibling: Int?
        while k >= 0 && k < items.count {
            if items[k].level < level { break }
            if items[k].level == level { sibling = k; break }
            k += down ? 1 : -1
        }
        guard let sibling else { return nil }
        let target = down ? NSMaxRange(range(items, sibling, text: text)) : items[sibling].location
        return move(text, items, index, before: target)
    }
}

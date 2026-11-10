import Foundation

/// The editor's formatting commands as pure text changes: given the text and the selection
/// (UTF-16, as text views count), they return the change to make and the selection after it.
/// Both apps' editors apply the edit through their text view, so it can be undone.
public struct TextEdit: Equatable, Sendable {
    /// The range of the old text to replace.
    public let range: NSRange
    public let replacement: String
    /// The selection afterwards.
    public let selection: NSRange

    public init(range: NSRange, replacement: String, selection: NSRange) {
        self.range = range
        self.replacement = replacement
        self.selection = selection
    }

    /// The text after the edit (tests, previews).
    public func applied(to text: String) -> String {
        (text as NSString).replacingCharacters(in: range, with: replacement)
    }
}

public enum MarkdownCommand: String, CaseIterable, Sendable {
    case bold, italic, strikethrough, code, link
    case heading, bulletList, numberedList, taskList, quote, codeBlock

    /// In the writer's language (menus, the palette, the markup bar's VoiceOver labels).
    public var title: String {
        switch self {
        case .bold: .kit("Bold")
        case .italic: .kit("Italic")
        case .strikethrough: .kit("Strikethrough")
        case .code: .kit("Inline Code")
        case .link: .kit("Link")
        case .heading: .kit("Heading")
        case .bulletList: .kit("Bulleted List")
        case .numberedList: .kit("Numbered List")
        case .taskList: .kit("Task List")
        case .quote: .kit("Quote")
        case .codeBlock: .kit("Code Block")
        }
    }

    /// SF Symbols for buttons.
    public var symbol: String {
        switch self {
        case .bold: "bold"
        case .italic: "italic"
        case .strikethrough: "strikethrough"
        case .code: "chevron.left.forwardslash.chevron.right"
        case .link: "link"
        case .heading: "number"
        case .bulletList: "list.bullet"
        case .numberedList: "list.number"
        case .taskList: "checklist"
        case .quote: "text.quote"
        case .codeBlock: "curlybraces"
        }
    }
}

public enum MarkdownEditing {
    public static func edit(_ command: MarkdownCommand, text: String, selection: NSRange) -> TextEdit {
        switch command {
        case .bold: wrap(text, selection, "**")
        case .italic: wrap(text, selection, "*")
        case .strikethrough: wrap(text, selection, "~~")
        case .code: wrap(text, selection, "`")
        case .link: link(text, selection)
        case .heading: cycleHeading(text, selection)
        case .bulletList: toggleLinePrefix(text, selection, "- ")
        case .numberedList: toggleLinePrefix(text, selection, "1. ")
        case .taskList: toggleLinePrefix(text, selection, "- [ ] ")
        case .quote: toggleLinePrefix(text, selection, "> ")
        case .codeBlock: codeBlock(text, selection)
        }
    }

    /// Wraps the selection in `marker` (an empty selection gets an empty pair, caret inside);
    /// a selection already wrapped — inside or just outside the markers — is unwrapped.
    static func wrap(_ text: String, _ sel: NSRange, _ marker: String) -> TextEdit {
        let ns = text as NSString
        let m = (marker as NSString).length
        let inner = ns.substring(with: sel)
        if inner.count >= 2 * marker.count, inner.hasPrefix(marker), inner.hasSuffix(marker) {
            let unwrapped = String(inner.dropFirst(marker.count).dropLast(marker.count))
            return TextEdit(range: sel, replacement: unwrapped, selection: NSRange(location: sel.location, length: (unwrapped as NSString).length))
        }
        if sel.location >= m, NSMaxRange(sel) + m <= ns.length,
           ns.substring(with: NSRange(location: sel.location - m, length: m)) == marker,
           ns.substring(with: NSRange(location: NSMaxRange(sel), length: m)) == marker {
            let outer = NSRange(location: sel.location - m, length: sel.length + 2 * m)
            return TextEdit(range: outer, replacement: inner, selection: NSRange(location: sel.location - m, length: sel.length))
        }
        return TextEdit(range: sel, replacement: marker + inner + marker, selection: NSRange(location: sel.location + m, length: sel.length))
    }

    static func link(_ text: String, _ sel: NSRange) -> TextEdit {
        let inner = (text as NSString).substring(with: sel)
        if inner.hasPrefix("http://") || inner.hasPrefix("https://") {
            // A selected address becomes the target; the caret goes to the label.
            return TextEdit(range: sel, replacement: "[](\(inner))", selection: NSRange(location: sel.location + 1, length: 0))
        }
        let replacement = "[\(inner)]()"
        // The caret goes between the parentheses, ready for the address.
        return TextEdit(range: sel, replacement: replacement, selection: NSRange(location: sel.location + (replacement as NSString).length - 1, length: 0))
    }

    /// The full lines the selection touches, without the final line break.
    static func lines(_ ns: NSString, _ sel: NSRange) -> NSRange {
        var range = ns.lineRange(for: sel)
        if range.length > 0, ns.character(at: NSMaxRange(range) - 1) == 10 { range.length -= 1 }
        return range
    }

    /// Adds `prefix` to every touched line, or removes it when all of them have it.
    static func toggleLinePrefix(_ text: String, _ sel: NSRange, _ prefix: String) -> TextEdit {
        let ns = text as NSString
        let range = lines(ns, sel)
        let block = ns.substring(with: range).components(separatedBy: "\n")
        let all = block.allSatisfy { $0.hasPrefix(prefix) }
        let changed = block.map { line -> String in
            if all { return String(line.dropFirst(prefix.count)) }
            // Replace another list or quote marker rather than stacking markers.
            let stripped = line.replacing(/^(?:[-*+] \[[ xX]\] |[-*+] |\d+[.)] |> )/, with: "")
            return prefix + stripped
        }
        let replacement = changed.joined(separator: "\n")
        let delta = (replacement as NSString).length - range.length
        let selection = sel.length == 0
            ? NSRange(location: max(range.location, sel.location + (block.count == 1 ? (replacement as NSString).length - range.length : 0)), length: 0)
            : NSRange(location: range.location, length: range.length + delta)
        return TextEdit(range: range, replacement: replacement, selection: selection)
    }

    /// No heading → "# " → "## " → "### " → no heading.
    static func cycleHeading(_ text: String, _ sel: NSRange) -> TextEdit {
        let ns = text as NSString
        let range = lines(ns, sel)
        let line = ns.substring(with: range)
        let hashes = line.prefix { $0 == "#" }.count
        let body = line.replacing(/^#{1,6}\s+/, with: "")
        let next = hashes == 0 ? 1 : hashes >= 3 ? 0 : hashes + 1
        let replacement = (next == 0 ? "" : String(repeating: "#", count: next) + " ") + body
        let caret = range.location + (replacement as NSString).length
        return TextEdit(range: range, replacement: replacement, selection: NSRange(location: caret, length: 0))
    }

    /// Format ▸ Heading 1, 2, 3 (⌥⌘1 2 3, the Tauri app's): the caret's line becomes a heading of
    /// that level; chosen again, it is plain text again.
    public static func heading(_ level: Int, text: String, selection: NSRange) -> TextEdit {
        let ns = text as NSString
        let range = lines(ns, NSRange(location: selection.location, length: 0))
        var line = ns.substring(with: range)
        let ending = line.hasSuffix("\n") ? "\n" : ""
        if !ending.isEmpty { line.removeLast() }
        let hashes = line.prefix { $0 == "#" }.count
        let isHeading = line.prefixMatch(of: /#{1,6}\s+/) != nil
        let body = isHeading ? line.replacing(/^#{1,6}\s+/, with: "") : line
        let wanted = min(max(level, 1), 6)
        let replacement = (isHeading && hashes == wanted ? "" : String(repeating: "#", count: wanted) + " ") + body
        return TextEdit(range: range, replacement: replacement + ending, selection: NSRange(location: range.location + (replacement as NSString).length, length: 0))
    }

    static func codeBlock(_ text: String, _ sel: NSRange) -> TextEdit {
        let ns = text as NSString
        let range = lines(ns, sel)
        let body = ns.substring(with: range)
        let replacement = "```\n\(body)\n```"
        return TextEdit(range: range, replacement: replacement, selection: NSRange(location: range.location + 4, length: (body as NSString).length))
    }
}

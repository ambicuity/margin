import Foundation

/// Return inside a list item or quote: the next line starts with the same marker (numbers count
/// up, a ticked task starts unticked); Return on an empty item ends the list instead. Inside a
/// code block Return is just Return. As the Tauri app's editor (CodeMirror's Markdown keymap).
public enum ListContinuation {
    nonisolated(unsafe) static let item = /^(\s*)(?:([-*+])|(\d{1,9})([.)]))(\s+)(\[[ xX]\]\s+)?/
    nonisolated(unsafe) static let quote = /^(\s*(?:>\s?)+)/

    public static func newline(_ text: String, selection: NSRange) -> TextEdit? {
        let ns = text as NSString
        guard selection.length == 0, selection.location <= ns.length else { return nil }
        let caret = selection.location
        let lineRange = ns.lineRange(for: NSRange(location: caret, length: 0))
        let line = ns.substring(with: NSRange(location: lineRange.location, length: caret - lineRange.location))
        if insideFence(ns.substring(to: lineRange.location)) { return nil }
        let marker: String, full: Substring
        if let m = line.prefixMatch(of: item) {
            full = m.0
            let indent = String(m.1)
            if let bullet = m.2 {
                marker = indent + bullet + String(m.5) + (m.6 != nil ? "[ ] " : "")
            } else {
                marker = indent + String((Int(m.3!) ?? 0) + 1) + String(m.4!) + String(m.5) + (m.6 != nil ? "[ ] " : "")
            }
        } else if let m = line.prefixMatch(of: quote) {
            full = m.0
            marker = String(m.1)
        } else {
            return nil
        }
        let rest = line.dropFirst(full.count)
        let afterCaret = ns.substring(with: NSRange(location: caret, length: NSMaxRange(lineRange) - caret)).trimmingCharacters(in: .newlines)
        if rest.trimmingCharacters(in: .whitespaces).isEmpty && afterCaret.trimmingCharacters(in: .whitespaces).isEmpty {
            // An empty item: Return ends the list (the marker goes).
            let range = NSRange(location: lineRange.location, length: caret - lineRange.location)
            return TextEdit(range: range, replacement: "", selection: NSRange(location: lineRange.location, length: 0))
        }
        let insert = "\n" + marker
        return TextEdit(range: NSRange(location: caret, length: 0), replacement: insert,
                        selection: NSRange(location: caret + (insert as NSString).length, length: 0))
    }

    static func insideFence(_ before: String) -> Bool {
        before.split(separator: "\n", omittingEmptySubsequences: false)
            .filter { $0.trimmingCharacters(in: .whitespaces).hasPrefix("```") || $0.trimmingCharacters(in: .whitespaces).hasPrefix("~~~") }
            .count % 2 == 1
    }
}

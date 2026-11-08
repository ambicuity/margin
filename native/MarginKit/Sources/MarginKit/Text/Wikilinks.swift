import Foundation

/// `[[Name]]` links between documents: found ignoring case and the .md/.txt extension, offered
/// while typing (prefix, then word start, then anywhere; six at most), and Backlinks — documents
/// that link to one or embed it with `/name` on its own line. The Tauri app's
/// src/lib/text/wikilinks.ts.
public enum Wikilinks {
    nonisolated(unsafe) public static let pattern = /\[\[([^\[\]\n]+)\]\]/
    public static let maxSuggestions = 6

    public static func names(in text: String) -> [String] { text.matches(of: pattern).map { String($0.1) } }

    static func key(_ name: String) -> String { LibraryPath.title(of: name.trimmingCharacters(in: .whitespaces)).lowercased() }

    /// The document `name` links to, by id.
    public static func resolve(_ name: String, in files: [(id: String, name: String)]) -> String? {
        let wanted = key(name)
        return files.first { key($0.name) == wanted }?.id
    }

    public static func suggestions(_ query: String, in files: [(id: String, name: String)], excluding: String? = nil) -> [(id: String, name: String)] {
        let q = query.lowercased()
        func tier(_ name: String) -> Int? {
            let lower = name.lowercased()
            if q.isEmpty || lower.hasPrefix(q) { return 0 }
            if lower.split(whereSeparator: { !($0.isASCII && ($0.isLetter || $0.isNumber)) }).contains(where: { $0.hasPrefix(q) }) { return 1 }
            return lower.contains(q) ? 2 : nil
        }
        return files.enumerated()
            .filter { $0.element.id != excluding }
            .compactMap { entry in tier(entry.element.name).map { (entry.offset, $0, entry.element) } }
            .sorted { ($0.1, $0.0) < ($1.1, $1.0) }
            .prefix(maxSuggestions)
            .map(\.2)
    }

    public static func backlinks(to doc: (id: String, name: String), in files: [(id: String, name: String, text: String)]) -> [String] {
        let wanted = key(doc.name)
        let embed = "/" + doc.name.lowercased()
        return files.filter { file in
            file.id != doc.id && (names(in: file.text).contains { key($0) == wanted }
                || file.text.split(whereSeparator: \.isNewline).contains { $0.trimmingCharacters(in: .whitespaces).lowercased() == embed })
        }.map(\.id)
    }

    /// The link whose brackets hold `offset` (UTF-16), for clicking or ⌘-clicking it.
    public static func link(in text: String, at offset: Int) -> String? {
        for match in text.matches(of: pattern) {
            let range = NSRange(match.range, in: text)
            if offset >= range.location && offset <= NSMaxRange(range) { return String(match.1) }
        }
        return nil
    }

    /// An unclosed `[[` on the caret's line, just before `offset`: where it starts and what's
    /// typed after it (for completion).
    public static func openLink(in text: String, at offset: Int) -> (start: Int, query: String)? {
        let ns = text as NSString
        guard offset <= ns.length else { return nil }
        let line = ns.lineRange(for: NSRange(location: offset, length: 0))
        let before = ns.substring(with: NSRange(location: line.location, length: offset - line.location))
        guard let open = before.range(of: "[[", options: .backwards) else { return nil }
        let typed = String(before[open.upperBound...])
        guard !typed.contains("]"), !typed.contains("[") else { return nil }
        return (line.location + (String(before[..<open.lowerBound]) as NSString).length + 2, typed)
    }
}

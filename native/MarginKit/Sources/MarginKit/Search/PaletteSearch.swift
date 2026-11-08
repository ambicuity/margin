import Foundation

/// The rows of the command palette (⇧⌘P) and Open Quickly (⌘O): documents (newest first), the
/// app's commands, and words found in documents, scored as the Tauri app does
/// (src/features/palette/paletteItems.ts): prefix 4, substring 3, letters in order 1; a match
/// in a document's folder ½; a text hit 0.9.
public enum PaletteSearch {
    public struct File: Sendable {
        public let id: String, name: String, folder: String, modified: Double
        public init(id: String, name: String, folder: String, modified: Double) {
            (self.id, self.name, self.folder, self.modified) = (id, name, folder, modified)
        }
    }

    public struct Command: Sendable {
        public let id: String, title: String, group: String, shortcut: String
        public init(id: String, title: String, group: String, shortcut: String = "") {
            (self.id, self.title, self.group, self.shortcut) = (id, title, group, shortcut)
        }
    }

    public struct Row: Identifiable, Equatable, Sendable {
        public enum Kind: Sendable { case file, command, text }
        public let id: String
        public let kind: Kind
        public let label: String
        public let detail: String
        public let shortcut: String
        public let target: String
        /// For a text hit: where the words are (UTF-16), and how long.
        public var offset: Int?
        public var length: Int?
        public var score: Double
    }

    public static let maxRows = 60
    static let maxHits = 30, hitsPerFile = 3, recentWithoutQuery = 6

    public static func score(_ query: String, _ string: String) -> Int {
        if query.isEmpty { return 1 }
        let lower = string.lowercased()
        if lower.hasPrefix(query) { return 4 }
        if lower.contains(query) { return 3 }
        var rest = lower[...]
        for ch in query {
            guard let i = rest.firstIndex(of: ch) else { return 0 }
            rest = rest[rest.index(after: i)...]
        }
        return 1
    }

    public static func rows(query: String, files: [File], texts: [String: String], commands: [Command], documentsOnly: Bool) -> [Row] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        let documents = files.sorted { $0.modified > $1.modified }.map {
            Row(id: "f:" + $0.id, kind: .file, label: LibraryPath.title(of: $0.name), detail: $0.folder, shortcut: "", target: $0.id, score: 0)
        }
        let actions = documentsOnly ? [] : commands.map {
            Row(id: "c:" + $0.id, kind: .command, label: $0.title.replacingOccurrences(of: "…", with: ""), detail: $0.group,
                shortcut: $0.shortcut, target: $0.id, score: 0)
        }
        let base: [Row]
        if q.isEmpty {
            base = documentsOnly ? documents : Array(documents.prefix(recentWithoutQuery)) + actions
        } else {
            base = documents + actions + hits(q, files: files, texts: texts)
        }
        var scored = base.compactMap { row -> Row? in
            var row = row
            if row.kind == .text {
                row.score = 0.9
            } else {
                let own = Double(score(q, row.label))
                row.score = own > 0 ? own : (score(q, row.detail) > 0 && !row.detail.isEmpty ? 0.5 : 0)
            }
            return row.score > 0 ? row : nil
        }
        if !q.isEmpty {
            scored = scored.enumerated().sorted { ($0.element.score, -$0.offset) > ($1.element.score, -$1.offset) }.map(\.element)
        }
        return Array(scored.prefix(maxRows))
    }

    static func hits(_ q: String, files: [File], texts: [String: String]) -> [Row] {
        guard q.count >= 2 else { return [] }
        var rows: [Row] = []
        for file in files {
            guard let text = texts[file.id] else { continue }
            let ns = text as NSString
            var from = 0
            for _ in 0..<hitsPerFile where rows.count < maxHits {
                let found = ns.range(of: q, options: [.caseInsensitive], range: NSRange(location: from, length: ns.length - from))
                guard found.location != NSNotFound else { break }
                let line = ns.lineRange(for: found)
                let start = max(line.location, found.location - 30)
                let end = min(NSMaxRange(line), NSMaxRange(found) + 50)
                let snippet = (start > line.location ? "…" : "") + ns.substring(with: NSRange(location: start, length: end - start)).trimmingCharacters(in: .newlines)
                rows.append(Row(id: "t:\(file.id):\(found.location)", kind: .text, label: snippet,
                                detail: .kit("in \(LibraryPath.title(of: file.name))"), shortcut: "", target: file.id,
                                offset: found.location, length: found.length, score: 0))
                from = NSMaxRange(found)
            }
        }
        return rows
    }
}

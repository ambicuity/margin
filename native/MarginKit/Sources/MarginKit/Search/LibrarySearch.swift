import Foundation

/// A document that matched a search, with the line it matched on.
public struct SearchHit: Hashable, Identifiable, Sendable {
    public let id: String
    public let title: String
    /// The matching line, trimmed around the match ("" when only the name matched).
    public let snippet: String
}

/// Search across the library: every word must appear in the name or the text, ignoring case
/// and accents (as the Tauri app's filter does for plain words).
public enum LibrarySearch {
    public static func matches(_ query: String, name: String, text: String) -> Bool {
        let words = terms(query)
        if words.isEmpty { return true }
        return words.allSatisfy { name.range(of: $0, options: options) != nil || text.range(of: $0, options: options) != nil }
    }

    public static func search(_ query: String, in documents: [(node: Node, text: String)]) -> [SearchHit] {
        let words = terms(query)
        guard !words.isEmpty else { return [] }
        return documents.compactMap { doc in
            guard matches(query, name: doc.node.name, text: doc.text) else { return nil }
            return SearchHit(id: doc.node.id, title: doc.node.title, snippet: snippet(for: words[0], in: doc.text))
        }
    }

    static let options: String.CompareOptions = [.caseInsensitive, .diacriticInsensitive]

    static func terms(_ query: String) -> [String] {
        query.split(whereSeparator: \.isWhitespace).map(String.init)
    }

    static func snippet(for word: String, in text: String) -> String {
        for line in text.split(separator: "\n") where line.range(of: word, options: options) != nil {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            return trimmed.count > 120 ? String(trimmed.prefix(120)) + "…" : trimmed
        }
        return ""
    }
}

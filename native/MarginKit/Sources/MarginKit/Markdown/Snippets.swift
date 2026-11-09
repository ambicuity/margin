import Foundation

/// The writer's own abbreviations (Settings ▸ Snippets) that become longer text when Tab is
/// pressed after them, or when chosen in the palette; {date}, {time} and {cursor} are filled in
/// then. The Tauri app's src/lib/text/snippets.ts, and its settings' shape (`abbr`, `text`).
public struct Snippet: Codable, Equatable, Hashable, Sendable {
    public var abbr: String
    public var text: String

    public init(abbr: String, text: String) {
        self.abbr = abbr
        self.text = text
    }

    public static let maxCount = 200
    public static let maxAbbreviation = 32
    public static let maxText = 5_000
    /// Where an abbreviation may start: the line start, a space, an opening bracket or quote.
    static let wordStarts: Set<Character> = [" ", "\t", "\n", "(", "[", "{", "\"", "“", "‘", "'", "«"]

    /// Valid, unique (the first wins), capped: one word of up to 32 characters, with text.
    public static func clean(_ input: [Snippet]) -> [Snippet] {
        var seen = Set<String>()
        var out: [Snippet] = []
        for item in input {
            let key = item.abbr.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !key.isEmpty, key.count <= maxAbbreviation, !key.contains(where: \.isWhitespace),
                  !item.text.isEmpty, seen.insert(key).inserted else { continue }
            out.append(Snippet(abbr: key, text: String(item.text.prefix(maxText))))
            if out.count == maxCount { break }
        }
        return out
    }

    /// The text with {date} and {time} filled in, and where {cursor} was (else the end), in UTF-16.
    public static func expand(_ text: String, now: Date, locale: Locale) -> (text: String, cursor: Int) {
        let date = now.formatted(Date.FormatStyle(date: .long, time: .omitted).locale(locale))
        let time = now.formatted(Date.FormatStyle(date: .omitted, time: .shortened).locale(locale))
            .replacingOccurrences(of: "\u{202F}", with: " ").replacingOccurrences(of: "\u{00A0}", with: " ")
        let filled = text.replacingOccurrences(of: "{date}", with: date).replacingOccurrences(of: "{time}", with: time)
        let at = (filled as NSString).range(of: "{cursor}").location
        let out = filled.replacingOccurrences(of: "{cursor}", with: "")
        return (out, at == NSNotFound ? (out as NSString).length : at)
    }

    /// The snippet whose abbreviation ends at `column` (UTF-16) in `line` and starts a word there;
    /// the longest wins.
    public static func before(_ line: String, at column: Int, in snippets: [Snippet]) -> Snippet? {
        let ns = line as NSString
        var best: Snippet?
        for snippet in snippets {
            let length = (snippet.abbr as NSString).length
            let start = column - length
            guard start >= 0, column <= ns.length, ns.substring(with: NSRange(location: start, length: length)) == snippet.abbr else { continue }
            if start > 0, let previous = ns.substring(with: NSRange(location: start - 1, length: 1)).first, !wordStarts.contains(previous) { continue }
            if best.map({ length > ($0.abbr as NSString).length }) ?? true { best = snippet }
        }
        return best
    }

    /// Tab after an abbreviation: the edit that puts the snippet in, or nil (Tab does its usual job).
    public static func expansion(in text: String, caret: Int, snippets: [Snippet], now: Date, locale: Locale) -> TextEdit? {
        let ns = text as NSString
        guard caret <= ns.length else { return nil }
        let line = ns.lineRange(for: NSRange(location: caret, length: 0))
        let lineText = ns.substring(with: NSRange(location: line.location, length: caret - line.location))
        guard let snippet = before(lineText, at: (lineText as NSString).length, in: snippets) else { return nil }
        let length = (snippet.abbr as NSString).length
        let filled = expand(snippet.text, now: now, locale: locale)
        let from = caret - length
        return TextEdit(range: NSRange(location: from, length: length), replacement: filled.text,
                        selection: NSRange(location: from + filled.cursor, length: 0))
    }
}

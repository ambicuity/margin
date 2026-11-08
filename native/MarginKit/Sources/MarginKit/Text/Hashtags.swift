import Foundation

/// Hashtags as the Tauri app finds them (src/lib/text/tags.ts): `#` then a letter, at the start
/// of a line or after a space or "("; never inside code, URLs or link targets; a heading's
/// "# " is never a tag. Lowercase, unique, in first-seen order.
public enum Hashtags {
    public static func extract(_ text: String) -> [String] {
        var source = text
        for pattern in [#"```[\s\S]*?(?:```|$)"#, #"`[^`\n]*`"#, #"\]\([^)\n]*\)"#, #"https?://\S+"#] {
            source = blank(source, pattern)
        }
        var seen = Set<String>()
        var tags: [String] = []
        for match in source.matches(of: /(?:^|[\s(])#([A-Za-z][\w-]*)/.anchorsMatchLineEndings()) {
            let tag = String(match.output.1).lowercased()
            if seen.insert(tag).inserted { tags.append(tag) }
        }
        return tags
    }

    /// Replaces each match with spaces of the same length, so offsets stay stable.
    static func blank(_ text: String, _ pattern: String) -> String {
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return text }
        let ns = NSMutableString(string: text)
        for match in regex.matches(in: text, range: NSRange(location: 0, length: ns.length)).reversed() {
            ns.replaceCharacters(in: match.range, with: String(repeating: " ", count: match.range.length))
        }
        return ns as String
    }
}

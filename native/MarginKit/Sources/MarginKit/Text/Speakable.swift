import Foundation

/// Listen: the text as paragraphs of plain words for the voice — no content-block paths, table
/// pipes, tag signs or emphasis marks; code, rules and tag-only lines skipped. The Tauri app's
/// `speakable` (src/features/speech/listen.ts), its patterns through ICU.
public enum Speakable {
    static func re(_ pattern: String) -> NSRegularExpression { try! NSRegularExpression(pattern: pattern) }
    static let fence = re(#"^\s*(```|~~~)"#)
    static let rule = re(#"^\s*([-*_])(\s*\1){2,}\s*$"#)
    static let embed = re(#"^\s*/\S+\s*$"#)
    static let tableSeparator = re(#"^\s*\|?[\s:|-]+\|[\s:|-]*$"#)
    static let tableRow = re(#"^\s*\|.*\|\s*$"#)
    static let tagOnly = re(#"^(\s*#[\p{L}\p{N}_/-]+)+\s*$"#)
    static let tag = re(#"(^|\s)#([\p{L}\p{N}_/-]+)"#)
    static let linePrefix = re(#"^\s*(?:#{1,6}\s+|>\s?|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+(?:\[[ xX]\]\s+)?)"#)
    static let inline: [(NSRegularExpression, String)] = [
        (re(#"!\[([^\]]*)\]\([^)]*\)"#), "$1"),
        (re(#"\[([^\]]+)\]\([^)]*\)"#), "$1"),
        (re(#"\[\[([^\]|]+)\|([^\]]+)\]\]"#), "$2"),
        (re(#"\[\[([^\]|]+)\]\]"#), "$1"),
        (re(#"`([^`]*)`"#), "$1"),
        // Emphasis only where Markdown sees it: not inside words (snake_case) or around spaces (2 * 3).
        (re(#"(^|[^\p{L}\p{N}*_])(\*\*|__)(\S(?:.*?\S)?)\2(?![\p{L}\p{N}*_])"#), "$1$3"),
        (re(#"(^|[^\p{L}\p{N}*_])([*_])(\S(?:.*?\S)?)\2(?![\p{L}\p{N}*_])"#), "$1$3"),
        (re(#"~~(.+?)~~"#), "$1"),
    ]

    static func matches(_ regex: NSRegularExpression, _ s: String) -> Bool {
        regex.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) != nil
    }

    static func replace(_ regex: NSRegularExpression, _ s: String, _ template: String) -> String {
        regex.stringByReplacingMatches(in: s, range: NSRange(s.startIndex..., in: s), withTemplate: template)
    }

    public static func paragraphs(_ markdown: String) -> [String] {
        var out: [String] = []
        var inFence = false
        for raw in markdown.replacingOccurrences(of: "\r", with: "").split(separator: "\n", omittingEmptySubsequences: false).map(String.init) {
            if matches(fence, raw) { inFence.toggle(); continue }
            if inFence || matches(rule, raw) || matches(embed, raw) || matches(tableSeparator, raw) || matches(tagOnly, raw) { continue }
            // A table row is read as its cells, not its pipes.
            var line = matches(tableRow, raw)
                ? raw.trimmingCharacters(in: .whitespaces).trimmingCharacters(in: CharacterSet(charactersIn: "|")).split(separator: "|")
                    .map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }.joined(separator: ", ")
                : replace(linePrefix, raw, "")
            line = replace(tag, line, "$1$2")
            for (regex, template) in inline { line = replace(regex, line, template) }
            line = line.trimmingCharacters(in: .whitespaces)
            if !line.isEmpty { out.append(line) }
        }
        return out
    }
}

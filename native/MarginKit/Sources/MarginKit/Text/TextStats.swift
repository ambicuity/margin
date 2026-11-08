import Foundation

/// Word counts, reading time and list excerpts, as the Tauri app computes them
/// (src/lib/text/words.ts), so both apps show the same numbers.
public enum TextStats {
    /// A word: a letter followed by letters, marks, apostrophes or hyphens, in any script; each
    /// Chinese or Japanese character counts as one word (as word processors count them).
    nonisolated(unsafe) static let word = try! Regex(#"[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|\p{L}[\p{L}\p{M}’'-]*"#)
    public static let wordsPerMinute = 220
    public static let excerptLength = 160

    public static func words(_ text: String) -> Int {
        text.matches(of: word).count
    }

    public static func characters(_ text: String) -> Int {
        text.replacingOccurrences(of: "\r", with: "").count
    }

    /// Whole minutes, never less than one.
    public static func readingMinutes(words: Int) -> Int {
        max(1, Int((Double(words) / Double(wordsPerMinute)).rounded(.up)))
    }

    /// "288 words · 2 min read", in the writer's language (with its plural forms).
    public static func label(words: Int) -> String {
        // One count per phrase, so each language's plural forms apply to it alone.
        .kit("\(words) words") + " · " + .kit("\(readingMinutes(words: words)) min read")
    }

    /// With a word goal: "120 of 500 words · 24%" (the Tauri app's status line); without, `label(words:)`.
    public static func label(words: Int, goal: Int) -> String {
        guard goal > 0 else { return label(words: words) }
        let percent = Int((min(1, Double(words) / Double(goal)) * 100).rounded())
        // "500 words" is the plural phrase; "120 of …" places it in each language's word order.
        let goalWords: String = .kit("\(goal) words")
        return .kit("\(words) of \(goalWords)") + " · \(percent)%"
    }

    /// A short plain-prose preview for list rows: no headings, tag lines, markup or code.
    public static func excerpt(_ text: String, name: String) -> String {
        let normalized = text.replacingOccurrences(of: "\r", with: "")
        if name.lowercased().hasSuffix(".csv") {
            let first = normalized.split(separator: "\n", omittingEmptySubsequences: false).first.map(String.init) ?? ""
            return first.replacingOccurrences(of: ",", with: " · ")
        }
        var inFence = false
        var prose: [String] = []
        for raw in normalized.split(separator: "\n", omittingEmptySubsequences: false) {
            let line = raw.trimmingCharacters(in: .whitespaces)
            if line.hasPrefix("```") || line.hasPrefix("~~~") { inFence.toggle(); continue }
            if inFence || line.isEmpty || isHeading(line) || isTagOnly(line) || isSkipped(line) { continue }
            let plain = clean(stripLineMarks(line)).trimmingCharacters(in: .whitespaces)
            if !plain.isEmpty { prose.append(plain) }
        }
        let joined = String(prose.joined(separator: " ").prefix(excerptLength))
        if !joined.isEmpty { return joined }
        return String(normalized.replacing(/^#+\s*/, with: "").trimmingCharacters(in: .whitespacesAndNewlines).prefix(excerptLength))
    }

    static func isHeading(_ line: String) -> Bool { line.firstMatch(of: /^#{1,6}\s/) != nil }
    static func isTagOnly(_ line: String) -> Bool { line.wholeMatch(of: /(#[A-Za-z][\w-]*\s*)+/) != nil }
    static func isSkipped(_ line: String) -> Bool {
        line.wholeMatch(of: /\/\S+/) != nil || line.wholeMatch(of: /\|?[\s:|-]+\|[\s:|-]*/) != nil
            || line.wholeMatch(of: /([-*_])(?:\s*\1){2,}/) != nil
    }
    static func stripLineMarks(_ line: String) -> String {
        line.replacing(/^(?:>\s*)*(?:[-*+]\s+|\d+[.)]\s+)?(?:\[[ xX]\]\s+)?/, with: "")
    }
    static func clean(_ line: String) -> String {
        var s = line
        s = s.replacing(/!?\[([^\]]*)\]\([^)]*\)/) { String($0.output.1) }
        s = s.replacing(/\[\^[^\]]+\]/, with: "")
        s = s.replacing(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/) { String($0.output.1) }
        s = s.replacing(/<\/?[a-zA-Z][^>]*>/, with: "")
        s = s.replacing(/`([^`]*)`/) { String($0.output.1) }
        s = s.replacing(/~~(.+?)~~/) { String($0.output.1) }
        s = s.replacing(/[*\[\]|]/, with: "")
        return s
    }
}

import Foundation
import NaturalLanguage

/// What Style Check marks (the Tauri app's src/lib/style/styleCheck.ts).
public enum StyleKind: String, CaseIterable, Sendable { case filler, repeat_ = "repeat", cliche, weak, redundant, custom }

public struct StyleIssue: Equatable, Sendable {
    /// UTF-16 range in the text (as text views count, and as the Tauri app's offsets are).
    public let range: NSRange
    public let kind: StyleKind
    public let word: String
}

/// The rule lists for one language (rules*.json, the Tauri app's own files).
public struct StyleRules: Decodable, Sendable {
    public let fillers: [String]
    public let cliches: [String]
    public let weakVerbs: [String]
    public let redundancies: [String]
    public let stopWords: [String]

    /// English, German, Spanish, French and Italian; English for anything else.
    public static func forLanguage(_ code: String) -> StyleRules {
        let file = ["de", "es", "fr", "it"].contains(code) ? "rules.\(code)" : "rules"
        if let cached = cache.withLock({ $0[file] }) { return cached }
        let url = Bundle.module.url(forResource: file, withExtension: "json", subdirectory: "Rules")
        let rules = url.flatMap { try? JSONDecoder().decode(StyleRules.self, from: Data(contentsOf: $0)) }
            ?? StyleRules(fillers: [], cliches: [], weakVerbs: [], redundancies: [], stopWords: [])
        cache.withLock { $0[file] = rules }
        return rules
    }

    static let cache = LockedBox<[String: StyleRules]>([:])
}

/// A value behind a lock.
public final class LockedBox<Value>: @unchecked Sendable {
    private var value: Value
    private let lock = NSLock()
    public init(_ value: Value) { self.value = value }
    public func withLock<T>(_ body: (inout Value) -> T) -> T {
        lock.lock(); defer { lock.unlock() }
        return body(&value)
    }
}

public enum StyleCheck {
    /// Minimum length for the paragraph-level repeat rule (immediate doubles ignore it).
    static let minRepeatLength = 4

    /// The document's main language, for picking the rule lists ("en" when unsure).
    public static func language(of text: String) -> String {
        let recognizer = NLLanguageRecognizer()
        recognizer.languageConstraints = [.english, .german, .french, .spanish, .italian]
        recognizer.processString(String(text.prefix(4_000)))
        return recognizer.dominantLanguage?.rawValue ?? "en"
    }

    /// Issues in `text`, sorted; only the kinds asked for. `custom` is the Settings list
    /// (words, phrases, /regular expressions/, and -exceptions that silence marks they cover).
    public static func issues(in text: String, rules: StyleRules, kinds: Set<StyleKind> = Set(StyleKind.allCases), custom: [String] = []) -> [StyleIssue] {
        let masked = CodeMask.mask(text) as NSString
        var found: [StyleIssue] = []
        let lists: [(StyleKind, [String])] = [(.filler, rules.fillers), (.cliche, rules.cliches), (.weak, rules.weakVerbs), (.redundant, rules.redundancies)]
        for (kind, list) in lists where kinds.contains(kind) {
            if let regex = Phrases.compile(list) { found += Phrases.spans(regex, in: masked).map { StyleIssue(range: $0.range, kind: kind, word: $0.text) } }
        }
        if kinds.contains(.repeat_) { found += repeats(masked, rules: rules) }
        let compiled = CustomPatterns.compile(custom)
        if kinds.contains(.custom) {
            for matcher in compiled.include { found += matcher(masked).map { StyleIssue(range: $0.range, kind: .custom, word: $0.text) } }
        }
        if !compiled.exclude.isEmpty {
            let exceptions = compiled.exclude.flatMap { $0(masked) }.map(\.range)
            found = found.filter { issue in !exceptions.contains { NSLocationInRange(issue.range.location, $0) && NSMaxRange(issue.range) <= NSMaxRange($0) } }
        }
        return found.sorted { $0.range.location != $1.range.location ? $0.range.location < $1.range.location : $0.range.length < $1.range.length }
    }

    /// Immediate doubles, and 4+ letter words (not stop words or fillers) seen twice in a paragraph.
    static func repeats(_ text: NSString, rules: StyleRules) -> [StyleIssue] {
        let stop = Set(rules.stopWords.map { $0.lowercased() })
        let fillers = Set(rules.fillers.map { $0.lowercased() }.filter { !$0.contains(" ") })
        let word = try! NSRegularExpression(pattern: #"\p{L}[\p{L}\p{M}’'-]*"#)
        var out: [StyleIssue] = []
        var seen = Set<String>()
        var previous = ""
        var previousEnd = 0
        for m in word.matches(in: text as String, range: NSRange(location: 0, length: text.length)) {
            let w = text.substring(with: m.range)
            let lower = w.lowercased()
            let gap = text.substring(with: NSRange(location: previousEnd, length: m.range.location - previousEnd))
            if gap.range(of: #"\n[ \t\r]*\n"#, options: .regularExpression) != nil { seen = []; previous = "" }
            let isDouble = lower == previous && gap.trimmingCharacters(in: .whitespaces).isEmpty && !gap.contains("\n")
            let isCandidate = lower.count >= minRepeatLength && !stop.contains(lower) && !fillers.contains(lower)
            if isDouble || (isCandidate && seen.contains(lower)) { out.append(StyleIssue(range: m.range, kind: .repeat_, word: w)) }
            if isCandidate { seen.insert(lower) }
            previous = lower
            previousEnd = NSMaxRange(m.range)
        }
        return out
    }
}

/// Code is not prose: fenced blocks and code spans become spaces (same length, same offsets).
public enum CodeMask {
    public static func mask(_ text: String) -> String {
        guard text.contains("`") || text.contains("~~~") else { return text }
        let ns = NSMutableString(string: text)
        for pattern in [#"(?m)^[ \t]{0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]{0,3}\1[ \t]*$|\z)"#, #"(`+)[^`\n][^\n]*?\1"#] {
            let regex = try! NSRegularExpression(pattern: pattern)
            for m in regex.matches(in: ns as String, range: NSRange(location: 0, length: ns.length)).reversed() {
                let blank = (ns.substring(with: m.range) as NSString).replacingOccurrences(of: #"[^\n]"#, with: " ", options: .regularExpression, range: NSRange(location: 0, length: m.range.length))
                ns.replaceCharacters(in: m.range, with: blank)
            }
        }
        return ns as String
    }
}

/// Word-bounded, case-insensitive phrase lists (any script; ' and ’ alike), longest first.
public enum Phrases {
    public struct Span: Equatable, Sendable { public let range: NSRange; public let text: String }

    public static func compile(_ list: [String]) -> NSRegularExpression? {
        let cleaned = list.map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        guard !cleaned.isEmpty else { return nil }
        let alternatives = cleaned.sorted { $0.count > $1.count }.map { phrase in
            phrase.split(whereSeparator: \.isWhitespace).map { NSRegularExpression.escapedPattern(for: String($0)).replacingOccurrences(of: "'", with: "['’]").replacingOccurrences(of: "’", with: "['’]") }.joined(separator: #"\s+"#)
        }
        return try? NSRegularExpression(pattern: #"(?<![\p{L}\p{M}\p{N}_])(?:"# + alternatives.joined(separator: "|") + #")(?![\p{L}\p{M}\p{N}_])"#, options: [.caseInsensitive])
    }

    public static func spans(_ regex: NSRegularExpression, in text: NSString) -> [Span] {
        regex.matches(in: text as String, range: NSRange(location: 0, length: text.length)).filter { $0.range.length > 0 }.map { Span(range: $0.range, text: text.substring(with: $0.range)) }
    }
}

/// The writer's own Style Check entries (Settings): words and phrases, /regular expressions/ (a
/// repeat inside a repeat is refused: it could freeze the editor), and -exceptions.
public enum CustomPatterns {
    public typealias Matcher = (NSString) -> [Phrases.Span]

    public static func compile(_ entries: [String]) -> (include: [Matcher], exclude: [Matcher]) {
        var include: [Matcher] = [], exclude: [Matcher] = []
        var includeWords: [String] = [], excludeWords: [String] = []
        for raw in entries {
            var entry = raw.trimmingCharacters(in: .whitespaces)
            let isException = entry.hasPrefix("-")
            if isException { entry = String(entry.dropFirst()).trimmingCharacters(in: .whitespaces) }
            guard !entry.isEmpty else { continue }
            if let regex = regex(entry) {
                let matcher: Matcher = { text in Phrases.spans(regex, in: text) }
                if isException { exclude.append(matcher) } else { include.append(matcher) }
            } else if !(entry.hasPrefix("/") && entry.count > 2) {
                if isException { excludeWords.append(entry) } else { includeWords.append(entry) }
            }
        }
        if let words = Phrases.compile(includeWords) { include.append { Phrases.spans(words, in: $0) } }
        if let words = Phrases.compile(excludeWords) { exclude.append { Phrases.spans(words, in: $0) } }
        return (include, exclude)
    }

    /// `/body/flags` → a regex (always case-insensitive, ^ and $ per line); nil if it isn't one or is unsafe.
    static func regex(_ entry: String) -> NSRegularExpression? {
        guard let m = entry.wholeMatch(of: /\/(.+)\/([a-z]*)/), m.output.2.allSatisfy({ "imsu".contains($0) }) else { return nil }
        let source = String(m.output.1)
        guard !hasNestedRepeat(source) else { return nil }
        var options: NSRegularExpression.Options = [.caseInsensitive, .anchorsMatchLines]
        if m.output.2.contains("s") { options.insert(.dotMatchesLineSeparators) }
        return try? NSRegularExpression(pattern: source, options: options)
    }

    /// A repeat inside a repeated group, like `(a+)+`.
    public static func hasNestedRepeat(_ source: String) -> Bool {
        let chars = Array(source)
        var groups: [Bool] = []
        var inClass = false
        func markParent() { if !groups.isEmpty { groups[groups.count - 1] = true } }
        func repeatAt(_ i: Int) -> Bool {
            guard i < chars.count else { return false }
            if chars[i] == "+" || chars[i] == "*" { return true }
            return String(chars[i...]).firstMatch(of: /^\{\d+,\d*\}/) != nil
        }
        var i = 0
        while i < chars.count {
            let ch = chars[i]
            if ch == "\\" { i += 2; continue }
            if inClass { if ch == "]" { inClass = false }; i += 1; continue }
            switch ch {
            case "[": inClass = true
            case "(": groups.append(false)
            case ")":
                let inside = groups.popLast() ?? false
                let repeated = repeatAt(i + 1)
                if inside && repeated { return true }
                if inside || repeated { markParent() }
            default:
                if ch == "+" || ch == "*" || (ch == "{" && repeatAt(i)) { markParent() }
            }
            i += 1
        }
        return false
    }
}

/// Parts of speech, from Apple's NaturalLanguage (on the device), for syntax colouring.
public enum PartOfSpeech: String, CaseIterable, Sendable {
    case adjective, noun, adverb, verb, conjunction

    public static func ranges(in text: String, kinds: Set<PartOfSpeech>) -> [(NSRange, PartOfSpeech)] {
        guard !kinds.isEmpty else { return [] }
        let masked = CodeMask.mask(text)
        let tagger = NLTagger(tagSchemes: [.lexicalClass])
        tagger.string = masked
        var out: [(NSRange, PartOfSpeech)] = []
        tagger.enumerateTags(in: masked.startIndex..<masked.endIndex, unit: .word, scheme: .lexicalClass, options: [.omitWhitespace, .omitPunctuation, .omitOther]) { tag, range in
            let kind: PartOfSpeech? = switch tag {
            case .adjective: .adjective
            case .noun: .noun
            case .adverb: .adverb
            case .verb: .verb
            case .conjunction: .conjunction
            default: nil
            }
            if let kind, kinds.contains(kind) { out.append((NSRange(range, in: masked), kind)) }
            return true
        }
        return out
    }
}

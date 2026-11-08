import Foundation

/// How a stretch of the editor's text is shown. The app maps each style to fonts and colours.
public enum MarkdownStyle: Equatable, Hashable, Sendable {
    case heading(Int)
    /// Markdown's own symbols (#, *, `, >, list markers, link targets): drawn faintly.
    case markup
    case strong
    case emphasis
    case strikethrough
    case code
    case codeBlock
    case link
    case quote
    case tag
}

/// A styled range of the text, in UTF-16 units (NSRange), as text views count.
public struct MarkdownSpan: Equatable, Sendable {
    public let range: NSRange
    public let style: MarkdownStyle
    public init(_ range: NSRange, _ style: MarkdownStyle) { self.range = range; self.style = style }
}

/// Finds what to style in Markdown source, iA Writer-style: the text keeps its characters
/// (nothing is hidden), headings and emphasis show as such, and the markup is faint.
public enum MarkdownHighlighter {
    public static func spans(in text: String) -> [MarkdownSpan] {
        let ns = text as NSString
        var spans: [MarkdownSpan] = []
        var inFence = false
        var location = 0
        while location < ns.length {
            let lineRange = ns.lineRange(for: NSRange(location: location, length: 0))
            let content = contentRange(ns, lineRange)
            let line = ns.substring(with: content)
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            if trimmed.hasPrefix("```") || trimmed.hasPrefix("~~~") {
                spans.append(MarkdownSpan(content, .markup))
                inFence.toggle()
            } else if inFence {
                if content.length > 0 { spans.append(MarkdownSpan(content, .codeBlock)) }
            } else {
                spans += lineSpans(line, at: content.location)
            }
            location = NSMaxRange(lineRange)
            if lineRange.length == 0 { break }
        }
        return spans
    }

    static func contentRange(_ ns: NSString, _ lineRange: NSRange) -> NSRange {
        var length = lineRange.length
        while length > 0, [10, 13].contains(ns.character(at: lineRange.location + length - 1)) { length -= 1 }
        return NSRange(location: lineRange.location, length: length)
    }

    static func lineSpans(_ line: String, at offset: Int) -> [MarkdownSpan] {
        let ns = line as NSString
        var spans: [MarkdownSpan] = []
        var bodyStart = 0
        if let m = first(#"^(#{1,6})\s+"#, in: line) {
            let level = m.range(at: 1).length
            spans.append(MarkdownSpan(NSRange(location: offset, length: ns.length), .heading(level)))
            spans.append(MarkdownSpan(shift(m.range, offset), .markup))
            bodyStart = m.range.length
        } else if let m = first(#"^\s*(>\s?)+"#, in: line) {
            spans.append(MarkdownSpan(NSRange(location: offset, length: ns.length), .quote))
            spans.append(MarkdownSpan(shift(m.range, offset), .markup))
            bodyStart = m.range.length
        } else if let m = first(#"^\s*([-*+]|\d{1,9}[.)])\s+(\[[ xX]\]\s+)?"#, in: line) {
            spans.append(MarkdownSpan(shift(m.range, offset), .markup))
            bodyStart = m.range.length
        } else if first(#"^\s*([-*_])(\s*\1){2,}\s*$"#, in: line) != nil {
            return [MarkdownSpan(NSRange(location: offset, length: ns.length), .markup)]
        }
        let body = NSRange(location: bodyStart, length: ns.length - bodyStart)
        spans += inline(line, in: body, at: offset)
        return spans
    }

    static func inline(_ line: String, in body: NSRange, at offset: Int) -> [MarkdownSpan] {
        var spans: [MarkdownSpan] = []
        var code: [NSRange] = []
        for m in all(#"`[^`\n]+`"#, in: line, range: body) {
            code.append(m.range)
            spans.append(MarkdownSpan(shift(m.range, offset), .code))
            spans.append(MarkdownSpan(NSRange(location: m.range.location + offset, length: 1), .markup))
            spans.append(MarkdownSpan(NSRange(location: NSMaxRange(m.range) - 1 + offset, length: 1), .markup))
        }
        let outsideCode = { (r: NSRange) in !code.contains { NSIntersectionRange($0, r).length > 0 } }
        let pairs: [(String, MarkdownStyle, Int)] = [
            (#"\*\*(?=\S)(.+?)(?<=\S)\*\*"#, .strong, 2),
            (#"__(?=\S)(.+?)(?<=\S)__"#, .strong, 2),
            (#"(?<![*\w])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![*\w])"#, .emphasis, 1),
            (#"(?<![_\w])_(?=[^\s_])(.+?)(?<=[^\s_])_(?![_\w])"#, .emphasis, 1),
            (#"~~(?=\S)(.+?)(?<=\S)~~"#, .strikethrough, 2),
        ]
        for (pattern, style, mark) in pairs {
            for m in all(pattern, in: line, range: body) where outsideCode(m.range) {
                spans.append(MarkdownSpan(shift(m.range, offset), style))
                spans.append(MarkdownSpan(NSRange(location: m.range.location + offset, length: mark), .markup))
                spans.append(MarkdownSpan(NSRange(location: NSMaxRange(m.range) - mark + offset, length: mark), .markup))
            }
        }
        for m in all(#"!?\[([^\]\n]*)\]\(([^)\n]*)\)"#, in: line, range: body) where outsideCode(m.range) {
            let label = m.range(at: 1)
            spans.append(MarkdownSpan(shift(label, offset), .link))
            spans.append(MarkdownSpan(NSRange(location: m.range.location + offset, length: label.location - m.range.location), .markup))
            spans.append(MarkdownSpan(NSRange(location: NSMaxRange(label) + offset, length: NSMaxRange(m.range) - NSMaxRange(label)), .markup))
        }
        for m in all(#"\[\[[^\]\n]+\]\]"#, in: line, range: body) where outsideCode(m.range) {
            spans.append(MarkdownSpan(shift(m.range, offset), .link))
        }
        for m in all(#"(?:^|(?<=[\s(]))#[A-Za-z][\w-]*"#, in: line, range: body) where outsideCode(m.range) {
            spans.append(MarkdownSpan(shift(m.range, offset), .tag))
        }
        return spans
    }

    static func shift(_ r: NSRange, _ by: Int) -> NSRange { NSRange(location: r.location + by, length: r.length) }

    nonisolated(unsafe) static var cache: [String: NSRegularExpression] = [:]
    static let lock = NSLock()

    static func regex(_ pattern: String) -> NSRegularExpression {
        lock.lock(); defer { lock.unlock() }
        if let r = cache[pattern] { return r }
        let r = try! NSRegularExpression(pattern: pattern)
        cache[pattern] = r
        return r
    }

    static func first(_ pattern: String, in line: String) -> NSTextCheckingResult? {
        regex(pattern).firstMatch(in: line, range: NSRange(location: 0, length: (line as NSString).length))
    }

    static func all(_ pattern: String, in line: String, range: NSRange) -> [NSTextCheckingResult] {
        range.length > 0 ? regex(pattern).matches(in: line, range: range) : []
    }
}

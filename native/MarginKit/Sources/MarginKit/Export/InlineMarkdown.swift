import Foundation

/// Inline Markdown as a small tree, rendered by every export (HTML, Word, PDF) the same way.
public indirect enum Inline: Equatable, Sendable {
    case text(String)
    case code(String)
    case strong([Inline])
    case emphasis([Inline])
    case strikethrough([Inline])
    case link(url: String, [Inline])
    case image(alt: String, source: String)

    /// The plain words, without markup.
    public var plain: String {
        switch self {
        case .text(let s), .code(let s): s
        case .strong(let c), .emphasis(let c), .strikethrough(let c), .link(_, let c): c.map(\.plain).joined()
        case .image(let alt, _): alt
        }
    }
}

public enum InlineMarkdown {
    /// Code spans, images, links, [[wiki links]], **strong**, *emphasis*, ~~strikethrough~~;
    /// the earliest match wins, and anything that doesn't close stays text.
    public static func parse(_ text: String) -> [Inline] {
        var out: [Inline] = []
        var rest = Substring(text)
        var pending = ""
        while !rest.isEmpty {
            if let (node, length) = match(rest) {
                if !pending.isEmpty { out.append(.text(pending)); pending = "" }
                out.append(node)
                rest = rest.dropFirst(length)
            } else {
                pending.append(rest.removeFirst())
            }
        }
        if !pending.isEmpty { out.append(.text(pending)) }
        return out
    }

    /// A construct starting at the front of `s`, and how many characters it takes.
    static func match(_ s: Substring) -> (Inline, Int)? {
        guard let first = s.first, "`![*_~".contains(first) else { return nil }
        if let m = s.prefixMatch(of: /`([^`\n]+)`/) {
            return (.code(String(m.output.1)), m.output.0.count)
        }
        if let m = s.prefixMatch(of: /!\[([^\]\n]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/) {
            return (.image(alt: String(m.output.1), source: String(m.output.2)), m.output.0.count)
        }
        if let m = s.prefixMatch(of: /\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/) {
            let target = String(m.output.1)
            let label = m.output.2.map(String.init) ?? target
            return (.link(url: "margin://open?path=" + (target.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? target), [.text(label)]), m.output.0.count)
        }
        if let m = s.prefixMatch(of: /\[([^\]\n]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/) {
            return (.link(url: String(m.output.2), parse(String(m.output.1))), m.output.0.count)
        }
        if let (inner, length) = prefix(#"\*\*(?=\S)(.+?)(?<=\S)\*\*(?!\*)"#, s) ?? prefix(#"__(?=\S)(.+?)(?<=\S)__"#, s) {
            return (.strong(parse(inner)), length)
        }
        if let (inner, length) = prefix(#"~~(?=\S)(.+?)(?<=\S)~~"#, s) {
            return (.strikethrough(parse(inner)), length)
        }
        if let (inner, length) = prefix(#"\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?!\*)"#, s) ?? prefix(#"_(?=[^\s_])(.+?)(?<=[^\s_])_(?!\w)"#, s) {
            return (.emphasis(parse(inner)), length)
        }
        return nil
    }

    /// An ICU pattern (lookbehind allowed) matched at the front of `s`: its first group, and the
    /// match's length in characters.
    static func prefix(_ pattern: String, _ s: Substring) -> (String, Int)? {
        let text = String(s)
        let ns = text as NSString
        guard let regex = try? NSRegularExpression(pattern: pattern),
              let m = regex.firstMatch(in: text, options: .anchored, range: NSRange(location: 0, length: ns.length)) else { return nil }
        return (ns.substring(with: m.range(at: 1)), ns.substring(with: m.range).count)
    }
}

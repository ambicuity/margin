import Foundation

/// HTML written in a document, as the Markdown it means. The Tauri app parses raw HTML in its
/// web view and cleans it; here the tags a writer uses (emphasis, code, links, images, headings,
/// rules, list items, sub- and superscripts) are rewritten before the blocks are parsed, so the
/// preview and every export show them the same way. Tags that only style or group keep their
/// text; anything that isn't a known tag stays exactly as written (`a < b`, `Vec<String>`,
/// `<https://…>`). Scripts and styles are removed with what they hold (`Footnotes.prepare`).
enum HTMLText {
    static let wraps: [String: String] = [
        "b": "**", "strong": "**", "i": "*", "em": "*", "s": "~~", "del": "~~", "strike": "~~",
        "code": "`", "kbd": "`", "samp": "`", "tt": "`", "var": "`",
    ]
    /// Shown as their text alone.
    static let plain: Set<String> = [
        "u", "mark", "span", "small", "big", "abbr", "cite", "q", "ins", "time", "font", "center", "nobr", "wbr",
        "div", "p", "section", "article", "aside", "header", "footer", "main", "nav", "figure", "figcaption",
        "details", "summary", "ul", "ol", "dl", "dt", "dd", "blockquote", "table", "thead", "tbody", "tfoot", "tr", "td", "th",
        "sub", "sup",
    ]
    static let superscripts: [Character: Character] = [
        "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", "n": "ⁿ", "i": "ⁱ",
    ]
    static let subscripts: [Character: Character] = [
        "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎",
    ]
    static let entities: [String: String] = [
        "amp": "&", "lt": "<", "gt": ">", "quot": "\"", "apos": "'", "nbsp": "\u{A0}", "mdash": "—", "ndash": "–", "hellip": "…",
        "copy": "©", "reg": "®", "trade": "™", "laquo": "«", "raquo": "»", "lsquo": "‘", "rsquo": "’", "ldquo": "“", "rdquo": "”",
        "deg": "°", "times": "×", "divide": "÷", "plusmn": "±", "middot": "·", "bull": "•", "euro": "€", "pound": "£", "yen": "¥", "sect": "§",
        "larr": "←", "rarr": "→", "uarr": "↑", "darr": "↓", "le": "≤", "ge": "≥", "ne": "≠", "asymp": "≈", "infin": "∞",
    ]

    /// The value of `name="…"` (or '…', or bare) among a tag's attributes.
    static func attribute(_ name: String, in attributes: String) -> String? {
        guard let regex = try? Regex("(?i)(?:^|\\s)\(name)\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'>]+))") ,
              let match = attributes.firstMatch(of: regex) else { return nil }
        for index in 1...3 {
            if let value = match.output[index].substring { return String(value) }
        }
        return nil
    }

    static func script(_ text: Substring, with table: [Character: Character], mark: String) -> String {
        let mapped = text.compactMap { table[$0] }
        return mapped.count == text.count && !text.isEmpty ? String(mapped) : text.isEmpty ? "" : mark + text
    }

    /// One stretch of a line (outside code) with its HTML rewritten.
    static func markdown(_ part: String) -> String {
        guard part.contains("<") || part.contains("&") else { return part }
        var text = part
        if text.contains("<") {
            text = text.replacing(/<(?i:sup)>([^<]*)<\/(?i:sup)>/) { script($0.output.1, with: superscripts, mark: "^") }
            text = text.replacing(/<(?i:sub)>([^<]*)<\/(?i:sub)>/) { script($0.output.1, with: subscripts, mark: "_") }
            // An open link's address waits for its closing tag.
            var links: [String?] = []
            text = text.replacing(/<(\/?)([A-Za-z][A-Za-z0-9]*)((?:\s[^<>]*)?)\/?>/) { match -> String in
                let closing = !match.output.1.isEmpty
                let name = match.output.2.lowercased()
                let attributes = String(match.output.3)
                if let wrap = wraps[name] { return wrap }
                switch name {
                case "a":
                    if closing { return (links.popLast() ?? nil).map { "](\($0))" } ?? "" }
                    let address = attribute("href", in: attributes).flatMap { $0.isEmpty || $0.contains(where: \.isWhitespace) ? nil : $0 }
                    links.append(address)
                    return address == nil ? "" : "["
                case "img":
                    guard let source = attribute("src", in: attributes), !source.isEmpty, !source.contains(where: \.isWhitespace) else { return "" }
                    let alt = (attribute("alt", in: attributes) ?? "").replacingOccurrences(of: "]", with: "")
                    return "![\(alt)](\(source))"
                case "h1", "h2", "h3", "h4", "h5", "h6":
                    return closing ? "" : String(repeating: "#", count: Int(name.dropFirst()) ?? 1) + " "
                case "hr": return "---"
                case "li": return closing ? "" : "- "
                default: return plain.contains(name) ? "" : String(match.output.0)
                }
            }
        }
        if text.contains("&") {
            text = text.replacing(/&(#[xX][0-9A-Fa-f]{1,6}|#[0-9]{1,7}|[A-Za-z]{2,8});/) { match -> String in
                let name = match.output.1
                if name.hasPrefix("#") {
                    let digits = name.dropFirst()
                    let value = digits.first == "x" || digits.first == "X" ? UInt32(digits.dropFirst(), radix: 16) : UInt32(digits)
                    return value.flatMap(Unicode.Scalar.init).map { String(Character($0)) } ?? String(match.output.0)
                }
                return entities[String(name)] ?? String(match.output.0)
            }
        }
        return text
    }
}

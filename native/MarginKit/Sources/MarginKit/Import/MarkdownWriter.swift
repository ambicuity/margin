import Foundation

/// Writes imported text as the Markdown Margin writes (the Tauri app's turndown settings):
/// `#` headings, `-` lists, `**bold**`, `*italic*`, `~~struck~~`, `[links](…)`, pipe tables, and
/// images as `/name.ext` content blocks on their own line.
enum MarkdownWriter {
    struct Segment: Equatable {
        var text: String
        var bold = false
        var italic = false
        var strike = false
        var link: String?
    }

    /// One paragraph's runs as inline Markdown: neighbours with the same marks merge, and spaces
    /// stay outside the markers (`** bold**` wouldn't be bold).
    static func inline(_ segments: [Segment], escapingPipes: Bool = false) -> String {
        var merged: [Segment] = []
        for segment in segments where !segment.text.isEmpty {
            if var last = merged.last, last.bold == segment.bold, last.italic == segment.italic, last.strike == segment.strike, last.link == segment.link {
                last.text += segment.text
                merged[merged.count - 1] = last
            } else {
                merged.append(segment)
            }
        }
        var out = ""
        for segment in merged {
            var text = escape(segment.text)
            if escapingPipes { text = text.replacingOccurrences(of: "|", with: "\\|") }
            let core = text.trimmingCharacters(in: .whitespaces)
            guard !core.isEmpty else { out += text; continue }
            let lead = String(text.prefix(while: { $0 == " " || $0 == "\t" }))
            let trail = String(text.reversed().prefix(while: { $0 == " " || $0 == "\t" }).reversed())
            var body = core
            if segment.strike { body = "~~\(body)~~" }
            if segment.italic { body = "*\(body)*" }
            if segment.bold { body = "**\(body)**" }
            if let link = segment.link { body = "[\(body)](\(link.replacingOccurrences(of: ")", with: "%29").replacingOccurrences(of: " ", with: "%20")))" }
            out += lead + body + trail
        }
        return out
    }

    /// Characters Markdown would read as markup.
    static func escape(_ text: String) -> String {
        var out = ""
        for ch in text {
            if "\\*_`[]".contains(ch) { out.append("\\") }
            out.append(ch)
        }
        return out
    }

    /// A paragraph that would read as a heading, quote or list item if left as it is.
    static func protectLineStart(_ line: String) -> String {
        if line.range(of: #"^(#{1,6} |> |[-+] |\d+[.)] )"#, options: .regularExpression) != nil { return "\\" + line }
        return line
    }

    static func table(_ rows: [[String]]) -> String {
        let width = rows.map(\.count).max() ?? 0
        guard width > 0 else { return "" }
        var padded = rows.map { $0 + Array(repeating: "", count: width - $0.count) }
        // A header the writer made bold (Margin's own export does) is a header already.
        padded[0] = padded[0].map { cell in
            cell.hasPrefix("**") && cell.hasSuffix("**") && cell.count > 4 && !cell.dropFirst(2).dropLast(2).contains("**")
                ? String(cell.dropFirst(2).dropLast(2)) : cell
        }
        func line(_ cells: [String]) -> String { "| " + cells.joined(separator: " | ") + " |" }
        return ([line(padded[0]), line(Array(repeating: "---", count: width))] + padded.dropFirst().map(line)).joined(separator: "\n")
    }

    enum Block {
        case paragraph(String)
        case heading(Int, String)
        case quote(String)
        case item(String) // a list line, marker and indent included
        case code(String)
        case table(String)
        case image(String)
    }

    /// Whether a list line is numbered ("1. …"), whatever its indent.
    static func isOrdered(_ line: String) -> Bool {
        line.drop(while: { $0 == " " }).first?.isNumber ?? false
    }

    /// Blocks joined with blank lines (a bulleted list and a numbered one too); list items, quote paragraphs and code lines kept together.
    static func document(_ blocks: [Block]) -> String {
        var parts: [String] = []
        var previous: Block?
        for block in blocks {
            switch (previous, block) {
            case (.item(let before)?, .item(let line)) where isOrdered(before) == isOrdered(line):
                parts[parts.count - 1] += "\n" + line
            case (.quote?, .quote(let text)):
                parts[parts.count - 1] += "\n>\n> " + text
            case (.code?, .code(let line)):
                parts[parts.count - 1] = String(parts[parts.count - 1].dropLast(4)) + "\n" + line + "\n```"
            default:
                switch block {
                case .paragraph(let text): parts.append(protectLineStart(text))
                case .heading(let level, let text): parts.append(String(repeating: "#", count: level) + " " + text)
                case .quote(let text): parts.append("> " + text)
                case .item(let line): parts.append(line)
                case .code(let line): parts.append("```\n" + line + "\n```")
                case .table(let text): parts.append(text)
                case .image(let name): parts.append("/" + name)
                }
            }
            previous = block
        }
        let text = parts.filter { !$0.isEmpty }.joined(separator: "\n\n")
        return text.isEmpty ? "" : text + "\n"
    }
}

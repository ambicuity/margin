import Foundation

/// One item of a list.
public struct ListItem: Equatable, Sendable {
    /// Nesting: 0 for a top item, 1 for an item indented under it…
    public var depth: Int
    /// The number of an ordered item ("3." → 3), nil for a bullet.
    public var number: Int?
    /// A task's state, nil for a plain item.
    public var checked: Bool?
    /// The item's text, with inline Markdown.
    public var text: String
    /// The line the item starts on (0-based), so a tapped task box can be ticked in the source.
    public var line: Int

    public init(depth: Int, number: Int?, checked: Bool?, text: String, line: Int) {
        self.depth = depth
        self.number = number
        self.checked = checked
        self.text = text
        self.line = line
    }
}

public enum TableAlignment: Equatable, Sendable { case leading, center, trailing }

/// A block of a Markdown document, as the preview shows it.
public enum MarkdownBlock: Equatable, Sendable {
    case heading(level: Int, text: String)
    case paragraph(String)
    case list([ListItem])
    case quote([MarkdownBlock])
    case code(language: String, text: String)
    case table(header: [String], alignments: [TableAlignment], rows: [[String]])
    case rule
    /// A content block: a file name on its own line, starting with a slash ("/Elements.csv").
    case embed(String)
}

/// Splits Markdown into blocks (CommonMark's common cases plus GitHub tables and tasks, and
/// Margin's content blocks). Inline Markdown stays in the text; the preview renders it.
public enum MarkdownParser {
    public static func blocks(_ text: String) -> [MarkdownBlock] {
        blocksWithLines(text).blocks
    }

    /// The blocks, and the source line (0-based) each top-level block starts on — the split
    /// preview follows the editor by these. The footnotes' rule and list count as the last line.
    public static func blocksWithLines(_ text: String) -> (blocks: [MarkdownBlock], lines: [Int]) {
        let lines = text.replacingOccurrences(of: "\r\n", with: "\n").split(separator: "\n", omittingEmptySubsequences: false).map(String.init)
        // Comments, <br> and footnotes first (Footnotes.prepare); the notes used are listed at the end.
        let prepared = Footnotes.prepare(lines)
        var parser = BlockParser(lines: prepared.lines)
        var blocks = Footnotes.withBreaks(parser.parse())
        var starts = parser.starts
        if !prepared.notes.isEmpty {
            blocks.append(.rule)
            blocks.append(.list(prepared.notes.map { ListItem(depth: 0, number: $0.number, checked: nil, text: $0.text, line: -1) }))
            starts += [lines.count, lines.count]
        }
        return (blocks, starts)
    }

    /// The block that shows `line`: the last one starting at or before it (the first, above them all).
    public static func blockIndex(atLine line: Int, starts: [Int]) -> Int? {
        guard !starts.isEmpty else { return nil }
        return max(0, (starts.lastIndex { $0 <= line }) ?? 0)
    }

    /// The blocks of lines already prepared (a quote's lines, inside a document).
    static func parse(_ lines: [String]) -> [MarkdownBlock] {
        var parser = BlockParser(lines: lines)
        return parser.parse()
    }

    static var imageLine: Regex<(Substring, Substring, Substring)> { /!\[([^\]\n]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/ }

    /// A picture in the library written as Markdown, alone on its line: its path (a content block).
    static func localImage(_ paragraph: String) -> String? {
        guard let match = paragraph.wholeMatch(of: imageLine) else { return nil }
        let source = String(match.output.2)
        guard source.wholeMatch(of: /[A-Za-z][A-Za-z0-9+.\-]*:.*/) == nil, !source.hasPrefix("//"), !source.hasPrefix("#") else { return nil }
        let path = (source.removingPercentEncoding ?? source).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        // A path that climbs out of its folder is not a content block.
        return path.isEmpty || path.split(separator: "/").contains("..") ? nil : path
    }
}

struct BlockParser {
    let lines: [String]
    var index = 0
    var blocks: [MarkdownBlock] = []
    var paragraph: [String] = []
    /// The line each block starts on, and where the paragraph being gathered began.
    var starts: [Int] = []
    var paragraphStart = 0

    init(lines: [String]) { self.lines = lines }

    mutating func parse() -> [MarkdownBlock] {
        while index < lines.count {
            // Whatever this turn adds (after a paragraph it may close) starts on this line.
            let at = index
            defer { while starts.count < blocks.count { starts.append(at) } }
            let line = lines[index]
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            if trimmed.isEmpty { flush(); index += 1; continue }
            if let fence = fenceMarker(trimmed) { flush(); readCode(fence: fence, info: String(trimmed.dropFirst(fence.count))); continue }
            if let math = mathBlock(trimmed) { flush(); blocks.append(.code(language: "math", text: math.text)); index += math.lines; continue }
            if let heading = heading(trimmed) { flush(); blocks.append(heading); index += 1; continue }
            if isRule(trimmed) { flush(); blocks.append(.rule); index += 1; continue }
            if trimmed.hasPrefix(">") { flush(); readQuote(); continue }
            if Self.listMarker(line) != nil { flush(); readList(); continue }
            if isTableStart() { flush(); readTable(); continue }
            if trimmed.wholeMatch(of: /\/\S+/) != nil && paragraph.isEmpty { blocks.append(.embed(String(trimmed.dropFirst()))); index += 1; continue }
            if paragraph.isEmpty { paragraphStart = index }
            paragraph.append(trimmed)
            index += 1
        }
        flush()
        return blocks
    }

    mutating func flush() {
        guard !paragraph.isEmpty else { return }
        defer { while starts.count < blocks.count { starts.append(paragraphStart) } }
        if paragraph.count == 1, let image = MarkdownParser.localImage(paragraph[0]) {
            blocks.append(.embed(image))
            paragraph = []
            return
        }
        blocks.append(.paragraph(paragraph.joined(separator: "\n")))
        paragraph = []
    }

    func fenceMarker(_ line: String) -> String? {
        if line.hasPrefix("```") { return "```" }
        if line.hasPrefix("~~~") { return "~~~" }
        return nil
    }

    mutating func readCode(fence: String, info: String) {
        index += 1
        var code: [String] = []
        while index < lines.count, !lines[index].trimmingCharacters(in: .whitespaces).hasPrefix(fence) {
            code.append(lines[index])
            index += 1
        }
        if index < lines.count { index += 1 }
        blocks.append(.code(language: info.trimmingCharacters(in: .whitespaces), text: code.joined(separator: "\n")))
    }

    /// Display maths starting on this line: `$$ … $$` on one line, or `$$` alone, the TeX, and
    /// `$$` alone again. Its text and how many lines it takes; nil when it never closes.
    func mathBlock(_ trimmed: String) -> (text: String, lines: Int)? {
        guard trimmed.hasPrefix("$$") else { return nil }
        if trimmed.count > 4, trimmed.hasSuffix("$$") {
            let inner = trimmed.dropFirst(2).dropLast(2).trimmingCharacters(in: .whitespaces)
            return inner.isEmpty || inner.contains("$$") ? nil : (inner, 1)
        }
        guard trimmed == "$$" else { return nil }
        var tex: [String] = []
        var at = index + 1
        while at < lines.count {
            let line = lines[at].trimmingCharacters(in: .whitespaces)
            if line == "$$" { return tex.isEmpty ? nil : (tex.joined(separator: "\n"), at - index + 1) }
            tex.append(lines[at])
            at += 1
        }
        return nil
    }

    func heading(_ line: String) -> MarkdownBlock? {
        guard let match = line.wholeMatch(of: /(#{1,6})\s+(.*?)\s*#*\s*/) else { return nil }
        return .heading(level: match.output.1.count, text: String(match.output.2))
    }

    func isRule(_ line: String) -> Bool {
        line.wholeMatch(of: /([-*_])(?:\s*\1){2,}\s*/) != nil
    }

    mutating func readQuote() {
        var inner: [String] = []
        while index < lines.count {
            let trimmed = lines[index].trimmingCharacters(in: .whitespaces)
            guard trimmed.hasPrefix(">") else { break }
            var rest = trimmed.dropFirst()
            if rest.hasPrefix(" ") { rest = rest.dropFirst() }
            inner.append(String(rest))
            index += 1
        }
        blocks.append(.quote(MarkdownParser.parse(inner)))
    }

    /// (indent, number or nil, rest after the marker) for a list line.
    static func listMarker(_ line: String) -> (indent: Int, number: Int?, rest: String)? {
        guard let m = line.wholeMatch(of: /(\s*)(?:([-*+])|(\d{1,9})[.)])\s+(.*)/) else { return nil }
        let indent = m.output.1.replacingOccurrences(of: "\t", with: "    ").count
        return (indent, m.output.3.flatMap { Int($0) }, String(m.output.4))
    }

    mutating func readList() {
        var items: [ListItem] = []
        var indents: [Int] = []
        while index < lines.count {
            let line = lines[index]
            if let marker = Self.listMarker(line) {
                while let last = indents.last, marker.indent < last { indents.removeLast() }
                if indents.last.map({ marker.indent > $0 }) ?? true { indents.append(marker.indent) }
                var text = marker.rest
                var checked: Bool?
                if let task = text.firstMatch(of: /^\[([ xX])\]\s+/) {
                    checked = task.output.1 != " "
                    text = String(text[task.range.upperBound...])
                }
                items.append(ListItem(depth: indents.count - 1, number: marker.number, checked: checked, text: text, line: index))
                index += 1
            } else if !line.trimmingCharacters(in: .whitespaces).isEmpty, line.first?.isWhitespace == true, !items.isEmpty {
                // A continuation line belongs to the item above.
                items[items.count - 1].text += "\n" + line.trimmingCharacters(in: .whitespaces)
                index += 1
            } else {
                break
            }
        }
        blocks.append(.list(items))
    }

    func isTableStart() -> Bool {
        guard index + 1 < lines.count, lines[index].contains("|") else { return false }
        return Self.isTableRule(lines[index + 1])
    }

    static func isTableRule(_ line: String) -> Bool {
        let trimmed = line.trimmingCharacters(in: .whitespaces)
        return trimmed.contains("-") && trimmed.wholeMatch(of: /\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?/) != nil
    }

    static func cells(_ line: String) -> [String] {
        var trimmed = line.trimmingCharacters(in: .whitespaces)
        if trimmed.hasPrefix("|") { trimmed.removeFirst() }
        if trimmed.hasSuffix("|") { trimmed.removeLast() }
        return trimmed.split(separator: "|", omittingEmptySubsequences: false).map { $0.trimmingCharacters(in: .whitespaces) }
    }

    mutating func readTable() {
        let header = Self.cells(lines[index])
        let alignments = Self.cells(lines[index + 1]).map { cell -> TableAlignment in
            switch (cell.hasPrefix(":"), cell.hasSuffix(":")) {
            case (true, true): .center
            case (false, true): .trailing
            default: .leading
            }
        }
        index += 2
        var rows: [[String]] = []
        while index < lines.count, lines[index].contains("|"), !lines[index].trimmingCharacters(in: .whitespaces).isEmpty {
            var row = Self.cells(lines[index])
            row += Array(repeating: "", count: max(0, header.count - row.count))
            rows.append(Array(row.prefix(header.count)))
            index += 1
        }
        // Formula cells (=SUM(above)…) show their results wherever the table is shown.
        let evaluated = TableFormulas.evaluate([header] + rows)
        blocks.append(.table(header: header, alignments: alignments, rows: Array(evaluated.dropFirst())))
    }
}

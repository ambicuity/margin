import Foundation

/// What the block parser doesn't see as written: HTML comments (not shown), `<br>` (a line
/// break), and footnotes — `[^label]` in the text and `[^label]: the note` on a line of its own.
/// Notes are numbered in the order they are first used and listed at the end, under a rule
/// (as the Tauri app's preview shows them). The line count never changes, so a task's line in
/// the source stays its line here.
enum Footnotes {
    static let superscripts: [Character] = ["⁰", "¹", "²", "³", "⁴", "⁵", "⁶", "⁷", "⁸", "⁹"]
    /// A line break inside a paragraph (`<br>`): every renderer breaks the line here.
    static let lineBreak = "\u{2028}"
    /// The same break while the blocks are being parsed: the parser's patterns stop at a real
    /// line separator, so a stand-in (a private-use character) rides through and is swapped after.
    static let breakMark = "\u{E000}"

    static func withBreaks(_ blocks: [MarkdownBlock]) -> [MarkdownBlock] {
        func fix(_ text: String) -> String { text.replacingOccurrences(of: breakMark, with: lineBreak) }
        return blocks.map { block in
            switch block {
            case .heading(let level, let text): .heading(level: level, text: fix(text))
            case .paragraph(let text): .paragraph(fix(text))
            case .list(let items): .list(items.map { var item = $0; item.text = fix(item.text); return item })
            case .quote(let inner): .quote(withBreaks(inner))
            case .table(let header, let alignments, let rows): .table(header: header.map(fix), alignments: alignments, rows: rows.map { $0.map(fix) })
            case .code, .rule, .embed: block
            }
        }
    }

    static func superscript(_ number: Int) -> String {
        String(String(number).compactMap { $0.wholeNumberValue.map { superscripts[$0] } })
    }

    struct Prepared {
        var lines: [String]
        /// The notes that are used, in order: (number, text).
        var notes: [(number: Int, text: String)]
    }

    static func isFence(_ line: String) -> Bool {
        let trimmed = line.trimmingCharacters(in: .whitespaces)
        return trimmed.hasPrefix("```") || trimmed.hasPrefix("~~~")
    }

    /// Applies `change` to the parts of a line outside `code spans`.
    static func outsideCode(_ line: String, _ change: (String) -> String) -> String {
        guard line.contains("`") else { return change(line) }
        let parts = line.split(separator: "`", omittingEmptySubsequences: false).map(String.init)
        // An odd number of backticks leaves the last part unclosed: it is text.
        let closed = parts.count % 2 == 1
        return parts.enumerated().map { index, part in
            index % 2 == 1 && (closed || index < parts.count - 1) ? part : change(part)
        }.joined(separator: "`")
    }

    /// What is never shown, and what ends it.
    static let skipped: [(open: String, close: String)] = [("<!--", "-->"), ("<script", "</script>"), ("<style", "</style>")]

    static func firstSkipped(in text: Substring) -> (Range<Substring.Index>, String)? {
        var best: (Range<Substring.Index>, String)?
        for (open, close) in skipped {
            guard let found = text.range(of: open, options: .caseInsensitive) else { continue }
            if best == nil || found.lowerBound < best!.0.lowerBound { best = (found, close) }
        }
        return best
    }

    /// Front matter — `---`, `key: value` lines, `---` at the very top — is data about the
    /// document, not its text (the Tauri app's preview leaves it out too).
    static func blankFrontMatter(_ lines: inout [String]) {
        guard lines.count > 2, lines[0].trimmingCharacters(in: .whitespaces) == "---",
              lines[1].wholeMatch(of: /[A-Za-z_][\w\-]*\s*:.*/) != nil else { return }
        for index in 1..<lines.count {
            let line = lines[index].trimmingCharacters(in: .whitespaces)
            if line.isEmpty { return }
            if line == "---" || line == "..." {
                for i in 0...index { lines[i] = "" }
                return
            }
        }
    }

    static func prepare(_ source: [String]) -> Prepared {
        var lines = source
        var definitions: [String: String] = [:]
        var inFence = false
        // Inside a comment, a script or a style that hasn't closed yet: what ends it.
        var skipUntil: String?
        var defining: String?
        blankFrontMatter(&lines)
        for index in lines.indices {
            let line = lines[index]
            if skipUntil == nil, isFence(line) { inFence.toggle(); defining = nil; continue }
            if inFence { continue }
            var rest = Substring(line)
            if let ending = skipUntil {
                if let close = rest.range(of: ending, options: .caseInsensitive) { rest = rest[close.upperBound...]; skipUntil = nil } else { rest = "" }
            }
            var kept = ""
            if skipUntil == nil {
                kept = outsideCode(String(rest)) { part in
                    var out = "", tail = Substring(part)
                    while let (open, ending) = firstSkipped(in: tail) {
                        out += tail[..<open.lowerBound]
                        if let close = tail[open.upperBound...].range(of: ending, options: .caseInsensitive) { tail = tail[close.upperBound...] } else { skipUntil = ending; tail = ""; break }
                        // Where it was, its two spaces are one (and none is left at a line's end).
                        if out.last == " ", tail.first == " " || tail.isEmpty { out.removeLast() }
                    }
                    out += tail
                    return HTMLText.markdown(out.replacing(/<br\s*\/?>/.ignoresCase(), with: breakMark))
                }
            }
            // A note's definition, and the indented lines that carry it on.
            if let match = kept.wholeMatch(of: /\s{0,3}\[\^([^\]\s]+)\]:\s*(.*)/) {
                let label = String(match.output.1)
                definitions[label] = String(match.output.2).trimmingCharacters(in: .whitespaces)
                defining = label
                lines[index] = ""
            } else if let label = defining, kept.first?.isWhitespace == true, !kept.trimmingCharacters(in: .whitespaces).isEmpty {
                definitions[label, default: ""] += " " + kept.trimmingCharacters(in: .whitespaces)
                lines[index] = ""
            } else {
                defining = nil
                lines[index] = kept
            }
        }
        guard !definitions.isEmpty else { return Prepared(lines: lines, notes: []) }
        var numbers: [String: Int] = [:]
        inFence = false
        for index in lines.indices {
            if isFence(lines[index]) { inFence.toggle(); continue }
            if inFence || !lines[index].contains("[^") { continue }
            lines[index] = outsideCode(lines[index]) { part in
                part.replacing(/\[\^([^\]\s]+)\]/) { match in
                    let label = String(match.output.1)
                    guard definitions[label] != nil else { return String(match.output.0) }
                    if numbers[label] == nil { numbers[label] = numbers.count + 1 }
                    return superscript(numbers[label] ?? 0)
                }
            }
        }
        let notes = numbers.sorted { $0.value < $1.value }.map { (number: $0.value, text: definitions[$0.key] ?? "") }
        return Prepared(lines: lines, notes: notes)
    }
}

/// A heading's address within its document (`[up](#the-title)`), by GitHub's rule — the one the
/// Tauri app's preview follows: lower case, punctuation dropped, spaces as hyphens; a repeated
/// title gets -1, -2…
public enum HeadingAnchor {
    public static func slug(_ heading: String) -> String {
        let plain = InlineMarkdown.parse(heading).map(\.plain).joined().trimmingCharacters(in: .whitespaces).lowercased()
        return String(plain.compactMap { ch -> Character? in
            if ch == " " { return "-" }
            return ch.isLetter || ch.isNumber || ch == "-" || ch == "_" ? ch : nil
        })
    }

    public static func slugs(_ headings: [String]) -> [String] {
        var seen: [String: Int] = [:]
        return headings.map { heading in
            let base = slug(heading)
            let count = seen[base, default: 0]
            seen[base] = count + 1
            return count == 0 ? base : "\(base)-\(count)"
        }
    }

    /// The anchor a link within the page points at ("#the-title"), or nil for any other address.
    public static func fragment(_ address: String) -> String? {
        guard address.hasPrefix("#"), address.count > 1 else { return nil }
        let raw = String(address.dropFirst())
        return (raw.removingPercentEncoding ?? raw).lowercased()
    }
}

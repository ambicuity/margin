import Foundation

/// GFM pipe tables in the editor: finding the table around the caret, aligning its columns,
/// and where each cell is (Tab and Shift-Tab move between them). Escaped pipes (\|) stay in their
/// cells. Positions are UTF-16, as text views count. The Tauri app's src/lib/markdown/pipeTable.ts.
public enum PipeTable {
    enum Align { case none, left, right, center }
    static let minWidth = 3
    nonisolated(unsafe) static let delimiter = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/

    static func units(_ s: String) -> [UInt16] { Array(s.utf16) }
    static func string(_ u: ArraySlice<UInt16>) -> String { String(decoding: u, as: UTF16.self) }

    /// Positions of the unescaped pipes on a line.
    static func pipes(_ u: [UInt16]) -> [Int] {
        var out: [Int] = []
        var i = 0
        while i < u.count {
            if u[i] == 92 { i += 1 } else if u[i] == 124 { out.append(i) }
            i += 1
        }
        return out
    }

    static func isRow(_ line: String?) -> Bool {
        guard let line, !line.trimmingCharacters(in: .whitespaces).isEmpty else { return false }
        return !pipes(units(line)).isEmpty
    }

    /// The table (header, delimiter, body) containing line `index`, as line indices.
    public static func find(_ lines: [String], at index: Int) -> ClosedRange<Int>? {
        guard lines.indices.contains(index), isRow(lines[index]) else { return nil }
        var from = index, to = index
        while from > 0, isRow(lines[from - 1]) { from -= 1 }
        while to + 1 < lines.count, isRow(lines[to + 1]) { to += 1 }
        return to > from && lines[from + 1].wholeMatch(of: delimiter) != nil ? from...to : nil
    }

    /// Each cell's content (trimmed); an empty cell sits just after its pipe.
    public static func cells(_ line: String) -> [Range<Int>] {
        let u = units(line)
        let bars = pipes(u)
        let opens = line.drop(while: { $0 == " " || $0 == "\t" }).hasPrefix("|")
        var edges = [opens ? bars[0] : -1] + bars.enumerated().filter { $0.offset > 0 || !opens }.map(\.element)
        // Closed only by an unescaped pipe: `b \|` at the end is cell text.
        let trimmedEnd = units(String(line.reversed().drop(while: { $0 == " " || $0 == "\t" }).reversed())).count
        if !(bars.last.map { $0 == trimmedEnd - 1 } ?? false) { edges.append(u.count) }
        var out: [Range<Int>] = []
        for i in 0..<max(0, edges.count - 1) {
            let start = edges[i] + 1, end = edges[i + 1]
            guard start <= end else { continue }
            let text = string(u[start..<end])
            let lead = units(text).count - units(String(text.drop(while: \.isWhitespace))).count
            let content = text.trimmingCharacters(in: .whitespaces)
            if content.isEmpty {
                let at = min(start + 1, end)
                out.append(at..<at)
            } else {
                out.append((start + lead)..<(start + lead + units(content).count))
            }
        }
        return out
    }

    static func texts(_ line: String) -> [String] {
        let u = units(line)
        return cells(line).map { string(u[$0]) }
    }

    static func align(_ cell: String) -> Align {
        let c = cell.trimmingCharacters(in: .whitespaces)
        if c.hasPrefix(":") && c.hasSuffix(":") { return .center }
        if c.hasSuffix(":") { return .right }
        return c.hasPrefix(":") ? .left : .none
    }

    static func pad(_ text: String, _ width: Int, _ align: Align) -> String {
        let gap = width - units(text).count
        switch align {
        case .right: return String(repeating: " ", count: gap) + text
        case .center: return String(repeating: " ", count: gap / 2) + text + String(repeating: " ", count: gap - gap / 2)
        default: return text + String(repeating: " ", count: gap)
        }
    }

    static func divider(_ width: Int, _ align: Align) -> String {
        switch align {
        case .center: ":" + String(repeating: "-", count: width - 2) + ":"
        case .left: ":" + String(repeating: "-", count: width - 1)
        case .right: String(repeating: "-", count: width - 1) + ":"
        case .none: String(repeating: "-", count: width)
        }
    }

    /// Every column padded to its widest cell; the delimiter row keeps each column's alignment.
    public static func format(_ lines: [String]) -> [String] {
        let rows = lines.map(texts)
        guard rows.count > 1 else { return lines }
        let aligns = rows[1].map(align)
        let columns = rows.map(\.count).max() ?? 0
        let widths = (0..<columns).map { c in
            max(minWidth, rows.enumerated().filter { $0.offset != 1 }.map { c < $0.element.count ? units($0.element[c]).count : 0 }.max() ?? 0)
        }
        return rows.enumerated().map { i, row in
            let cells = widths.enumerated().map { c, w in
                let a = c < aligns.count ? aligns[c] : .none
                return i == 1 ? divider(w, a) : pad(c < row.count ? row[c] : "", w, a)
            }
            return "| " + cells.joined(separator: " | ") + " |"
        }
    }
}

/// Editing pipe tables: Tab / Shift-Tab realign and select the next / previous cell (Tab in the
/// last cell adds a row); Return adds a row below, or leaves the table from an empty last row;
/// Format Table realigns in place. Each returns the edit, or nil outside a table (the key does
/// its usual job). The Tauri app's editor/extensions/tableEditing.ts.
public enum TableEditing {
    public static let newTable = "| Column | Column |\n|---|---|\n| Cell | Cell |"

    struct At {
        let first: Int, from: Int, length: Int
        let lines: [String]
        let row: Int, cell: Int, inCell: Int
    }

    static func table(_ text: String, caret: Int) -> At? {
        let lines = text.components(separatedBy: "\n")
        var start = 0
        var index = 0
        while index < lines.count - 1, start + (lines[index] as NSString).length < caret { start += (lines[index] as NSString).length + 1; index += 1 }
        guard lines[index].contains("|"), let found = PipeTable.find(lines, at: index) else { return nil }
        let from = lines[..<found.lowerBound].reduce(0) { $0 + ($1 as NSString).length + 1 }
        let tableLines = Array(lines[found])
        let length = (tableLines.joined(separator: "\n") as NSString).length
        let column = caret - start
        let ranges = PipeTable.cells(lines[index])
        var cell = 0
        for (i, r) in ranges.enumerated() where column >= r.lowerBound - 1 { cell = i }
        let range = ranges.indices.contains(cell) ? ranges[cell] : column..<column
        let inCell = max(0, min(column - range.lowerBound, range.count))
        return At(first: found.lowerBound, from: from, length: length, lines: tableLines, row: index - found.lowerBound, cell: cell, inCell: inCell)
    }

    static func emptyRow(_ cells: Int) -> String { "|" + String(repeating: " |", count: cells) }

    static func apply(_ t: At, _ rows: [String], row: Int, cell: Int, select: Bool, inCell: Int = 0, trailing: String = "") -> TextEdit {
        let lineStart = t.from + rows[..<row].reduce(0) { $0 + ($1 as NSString).length + 1 }
        let ranges = PipeTable.cells(rows[row])
        let range = ranges.indices.contains(cell) ? ranges[cell] : 0..<0
        let anchor = lineStart + range.lowerBound + (select ? 0 : min(inCell, range.count))
        return TextEdit(range: NSRange(location: t.from, length: t.length), replacement: rows.joined(separator: "\n") + trailing,
                        selection: NSRange(location: anchor, length: select ? lineStart + range.upperBound - anchor : 0))
    }

    public static func tab(_ text: String, selection: NSRange, forward: Bool) -> TextEdit? {
        guard let t = table(text, caret: selection.location) else { return nil }
        var rows = PipeTable.format(t.lines)
        let columns = PipeTable.cells(rows[0]).count
        let order = rows.indices.filter { $0 != 1 }.flatMap { r in (0..<columns).map { (r, $0) } }
        let wantedRow = max(t.row, t.row == 1 ? 2 : 0)
        let here = max(0, order.firstIndex { $0 == (wantedRow, t.cell) } ?? 0)
        let step = here + (forward ? 1 : -1)
        var next: (Int, Int)? = order.indices.contains(step) ? order[step] : nil
        if next == nil && forward {
            rows = PipeTable.format(rows + [emptyRow(columns)])
            next = (rows.count - 1, 0)
        }
        let (row, cell) = next ?? order[0]
        return apply(t, rows, row: row, cell: cell, select: true)
    }

    public static func enter(_ text: String, selection: NSRange) -> TextEdit? {
        guard selection.length == 0, let t = table(text, caret: selection.location), t.row != 1 else { return nil }
        let isEmpty = PipeTable.cells(t.lines[t.row]).allSatisfy(\.isEmpty)
        if isEmpty && t.row == t.lines.count - 1 && t.row > 1 {
            let rows = PipeTable.format(Array(t.lines.dropLast()))
            let joined = rows.joined(separator: "\n")
            let end = t.from + (joined as NSString).length + 1
            return TextEdit(range: NSRange(location: t.from, length: t.length), replacement: joined + "\n", selection: NSRange(location: end, length: 0))
        }
        let at = max(t.row, 1) + 1
        let columns = PipeTable.cells(t.lines[0]).count
        let rows = PipeTable.format(Array(t.lines[..<at]) + [emptyRow(columns)] + Array(t.lines[at...]))
        return apply(t, rows, row: at, cell: 0, select: false)
    }

    public static func format(_ text: String, selection: NSRange) -> TextEdit? {
        guard let t = table(text, caret: selection.location) else { return nil }
        return apply(t, PipeTable.format(t.lines), row: t.row, cell: t.cell, select: false, inCell: t.inCell)
    }

    /// Insert Table and Divider: after the caret's line (a blank line between), the caret after it.
    public static func insertBlock(_ block: String, in text: String, selection: NSRange) -> TextEdit {
        let ns = text as NSString
        let line = ns.lineRange(for: NSRange(location: min(selection.location, ns.length), length: 0))
        var lineEnd = NSMaxRange(line)
        if lineEnd > line.location, ns.character(at: lineEnd - 1) == 10 { lineEnd -= 1 }
        let insert = (lineEnd > 0 ? "\n\n" : "") + block
        return TextEdit(range: NSRange(location: lineEnd, length: 0), replacement: insert,
                        selection: NSRange(location: lineEnd + (insert as NSString).length, length: 0))
    }
}

import Foundation

/// CSV (RFC 4180) into rows of cells, for `/file.csv` content blocks — the Tauri app's `csvRows`
/// (src/lib/markdown/blocks.ts): quoted fields keep delimiters, doubled quotes and line breaks;
/// the delimiter (comma, semicolon or tab) is detected; unquoted cells are trimmed; blank lines
/// are skipped; short rows are padded to the widest.
public enum CSV {
    static let delimiters: [Character] = [",", ";", "\t"]

    /// The delimiter used most on the first line, outside quotes (comma by default).
    static func delimiter(of text: String) -> Character {
        var counts: [Character: Int] = [:]
        var quoted = false
        for ch in text {
            if ch == "\"" { quoted.toggle() } else if !quoted, ch == "\n" { break } else if !quoted, delimiters.contains(ch) { counts[ch, default: 0] += 1 }
        }
        return delimiters.reduce(",") { best, next in (counts[next] ?? 0) > (counts[best] ?? 0) ? next : best }
    }

    public static func rows(_ text: String) -> [[String]] {
        var clean = text.replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "\r", with: "\n")
        if clean.hasPrefix("\u{FEFF}") { clean.removeFirst() }
        let delimiter = delimiter(of: clean)
        var rows: [[(cell: String, quoted: Bool)]] = []
        var row: [(cell: String, quoted: Bool)] = []
        var cell = ""
        var inQuotes = false, wasQuoted = false
        func isBlank(_ s: String) -> Bool { s.allSatisfy(\.isWhitespace) }
        let chars = Array(clean)
        var i = 0
        while i < chars.count {
            let ch = chars[i]
            if inQuotes {
                if ch == "\"", i + 1 < chars.count, chars[i + 1] == "\"" { cell.append("\""); i += 1 } else if ch == "\"" { inQuotes = false } else { cell.append(ch) }
            } else if ch == "\"", isBlank(cell) {
                inQuotes = true; wasQuoted = true; cell = ""
            } else if ch == delimiter {
                row.append((cell, wasQuoted)); cell = ""; wasQuoted = false
            } else if ch == "\n" {
                row.append((cell, wasQuoted)); cell = ""; wasQuoted = false
                rows.append(row); row = []
            } else {
                cell.append(ch)
            }
            i += 1
        }
        if !cell.isEmpty || !row.isEmpty || wasQuoted { row.append((cell, wasQuoted)); rows.append(row) }
        let kept = rows.filter { !($0.count == 1 && !$0[0].quoted && isBlank($0[0].cell)) }
            .map { $0.map { $0.quoted ? $0.cell : $0.cell.trimmingCharacters(in: .whitespacesAndNewlines) } }
        let width = kept.map(\.count).max() ?? 0
        return kept.map { $0 + Array(repeating: "", count: width - $0.count) }
    }
}

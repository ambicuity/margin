import Foundation

/// Table formulas: a cell like `=SUM(above)` shows its result in the preview and exports; the
/// Markdown keeps the formula. SUM, AVERAGE (AVG), COUNT, MIN, MAX over `above` (the column below
/// the header) or `left` (the row); rows top to bottom, so totals can build on subtotals. Results
/// keep the inputs' style: thousands separators, currency or %, decimals. The Tauri app's
/// src/lib/markdown/tableFormulas.ts.
public enum TableFormulas {
    nonisolated(unsafe) static let formula = /^=\s*(?i:(SUM|AVERAGE|AVG|COUNT|MIN|MAX))\s*\(\s*(?i:(ABOVE|LEFT))\s*\)$/
    nonisolated(unsafe) static let number = /^(-)?([$€£¥])?\s*(-)?(\d[\d,]*(?:\.\d+)?|\.\d+)\s*(%)?$/
    static let empty = "–"

    struct Parsed { let value: Double; let decimals: Int; let grouped: Bool; let currency: String; let percent: Bool }

    static func parse(_ text: String) -> Parsed? {
        guard let m = text.trimmingCharacters(in: .whitespaces).wholeMatch(of: number) else { return nil }
        let digits = String(m.4)
        guard let magnitude = Double(digits.replacingOccurrences(of: ",", with: "")), magnitude.isFinite else { return nil }
        let negative = m.1 != nil || m.3 != nil
        return Parsed(value: negative ? -magnitude : magnitude, decimals: digits.split(separator: ".").dropFirst().first?.count ?? 0,
                      grouped: digits.contains(","), currency: m.2.map(String.init) ?? "", percent: m.5 != nil)
    }

    /// What a formula cell shows, or nil when `text` isn't a formula.
    public static func evaluate(_ text: String, _ range: [String]) -> String? {
        guard let m = text.trimmingCharacters(in: .whitespaces).wholeMatch(of: formula) else { return nil }
        let fn = m.1.uppercased() == "AVG" ? "AVERAGE" : m.1.uppercased()
        let inputs = range.compactMap(parse)
        if inputs.isEmpty && fn != "SUM" && fn != "COUNT" { return empty }
        let values = inputs.map(\.value)
        let value: Double = switch fn {
        case "SUM": values.reduce(0, +)
        case "AVERAGE": values.reduce(0, +) / Double(values.count)
        case "COUNT": Double(values.count)
        case "MIN": values.min() ?? 0
        default: values.max() ?? 0
        }
        var decimals = fn == "COUNT" ? 0 : inputs.map(\.decimals).max() ?? 0
        if fn == "AVERAGE" {
            let rounded = (value * 100).rounded() / 100
            let needed = String(rounded).split(separator: ".").dropFirst().first.map { $0 == "0" ? 0 : $0.count } ?? 0
            decimals = max(decimals, needed)
        }
        let grouped = fn != "COUNT" && inputs.contains(where: \.grouped)
        let style = FloatingPointFormatStyle<Double>.number.locale(Locale(identifier: "en_US"))
            .precision(.fractionLength(decimals)).grouping(grouped ? .automatic : .never)
        let shown = abs(value).formatted(style)
        func same(_ key: (Parsed) -> String) -> Bool { fn != "COUNT" && !inputs.isEmpty && inputs.allSatisfy { key($0) == key(inputs[0]) } }
        let currency = same(\.currency) ? inputs[0].currency : ""
        let percent = same { $0.percent ? "%" : "" } && inputs[0].percent ? "%" : ""
        // Float noise (-0.1 - 0.2 + 0.3) rounds to zero: no minus on a shown zero.
        let negative = value < 0 && shown.contains(where: { "123456789".contains($0) })
        return (negative ? "-" : "") + currency + shown + percent
    }

    /// A table's cells with every formula replaced by its result (row 0 is the header).
    public static func evaluate(_ rows: [[String]]) -> [[String]] {
        var grid = rows
        for r in grid.indices {
            for c in grid[r].indices {
                guard let m = grid[r][c].trimmingCharacters(in: .whitespaces).wholeMatch(of: formula) else { continue }
                let range = m.2.uppercased() == "ABOVE" ? grid[1..<max(1, r)].map { c < $0.count ? $0[c] : "" } : Array(grid[r][..<c])
                if let result = evaluate(grid[r][c], range) { grid[r][c] = result }
            }
        }
        return grid
    }
}

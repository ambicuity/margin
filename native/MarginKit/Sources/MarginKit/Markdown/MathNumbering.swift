import Foundation

/// Equation numbers, counted through a document: each `align`, `gather` or `equation` row that
/// isn't `\nonumber`ed takes the next number; a `\tag{…}` keeps its own label. Formulas at the
/// document's top level are counted (those inside a quote or an embedded document show only
/// their `\tag`s). The preview and the PDF count the same way.
public enum MathNumbering {
    /// How many numbers a formula takes.
    public static func autoCount(_ node: MathNode) -> Int {
        guard case .numbered(_, let tags) = node else { return 0 }
        return tags.filter { $0 == .auto }.count
    }

    /// The labels of a formula's rows: "(4)", "(*)", or "" — and "" for numbers when nothing is counting.
    public static func labels(_ tags: [EquationTag], first: Int?) -> [String] {
        var next = first
        return tags.map { tag in
            switch tag {
            case .none: return ""
            case .custom(let label): return "(\(label))"
            case .auto:
                guard let number = next else { return "" }
                next = number + 1
                return "(\(number))"
            }
        }
    }

    /// The first number of each numbered display formula at the top level, by block index.
    public static func starts(_ blocks: [MarkdownBlock]) -> [Int: Int] {
        var next = 1
        var starts: [Int: Int] = [:]
        for (index, block) in blocks.enumerated() {
            guard case .code("math", let tex) = block, let node = TeX.parse(tex) else { continue }
            let count = autoCount(node)
            if count > 0 {
                starts[index] = next
                next += count
            }
        }
        return starts
    }

    /// The formula with its labels set out: an extra column of a grid, or after a single line.
    public static func layout(_ node: MathNode, first: Int?) -> MathNode {
        guard case .numbered(let inner, let tags) = node else { return node }
        let labels = labels(tags, first: first)
        if case .grid(let rows, let columns, let left, let right) = inner, left.isEmpty, right.isEmpty {
            let width = rows.map(\.count).max() ?? 0
            let labelled = rows.enumerated().map { index, row in
                row + Array(repeating: MathNode.row([]), count: width - row.count) + [.text(index < labels.count ? labels[index] : "")]
            }
            var spread = columns
            if case .each(let alignments) = columns { spread = .each(alignments + [.right]) }
            return .grid(rows: labelled, columns: spread, left: left, right: right)
        }
        guard let label = labels.first, !label.isEmpty else { return inner }
        return .row([inner, .space(2), .text(label)])
    }

    /// How the PDF finds a formula's picture: its TeX, and its first number when it is numbered.
    public static func key(_ tex: String, first: Int?) -> String {
        guard let node = TeX.parse(tex), autoCount(node) > 0 else { return tex }
        return "\(first ?? 0)|\(tex)"
    }
}

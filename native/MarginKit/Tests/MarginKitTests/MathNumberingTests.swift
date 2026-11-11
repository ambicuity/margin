import Foundation
import Testing
@testable import MarginKit

@Suite("Arrays and numbered equations")
struct MathNumberingTests {
    func v(_ name: String) -> MathNode { .symbol(name, style: .variable) }
    let eq = MathNode.symbol("=", style: .operator)

    @Test func anArrayTakesItsColumnsFromItsSpec() {
        #expect(TeX.parse("\\begin{array}{l|cr} a & b & c \\end{array}")
                == .grid(rows: [[v("a"), v("b"), v("c")]], columns: .each([.left, .center, .right]), left: "", right: ""))
        #expect(TeX.parse("\\begin{array}{cx} a \\end{array}") == nil)
        #expect(TeX.parse("\\begin{array} a \\end{array}") == nil)
    }

    @Test func alignAndEquationAreNumberedAndTheirStarsAreNot() {
        #expect(TeX.parse("\\begin{align} a &= b \\\\ c &= d \\nonumber \\\\ e &= f \\tag{*} \\end{align}") == .numbered(
            .grid(rows: [[v("a"), .row([eq, v("b")])], [v("c"), .row([eq, v("d"), .space(0)])], [v("e"), .row([eq, v("f"), .space(0)])]],
                  columns: .alignedPairs, left: "", right: ""),
            tags: [.auto, .none, .custom("*")]))
        #expect(TeX.parse("\\begin{equation} E = mc^2 \\end{equation}") == .numbered(
            .row([v("E"), eq, v("m"), .scripts(base: v("c"), sub: nil, sup: .symbol("2", style: .upright))]), tags: [.auto]))
        #expect(TeX.parse("\\begin{equation*} x \\end{equation*}") == v("x"))
        #expect(TeX.parse("\\begin{align*} a &= b \\end{align*}") == .grid(rows: [[v("a"), .row([eq, v("b")])]], columns: .alignedPairs, left: "", right: ""))
        #expect(TeX.parse("x = 1 \\tag{A}") == .numbered(.row([v("x"), eq, .symbol("1", style: .upright), .space(0)]), tags: [.custom("A")]))
    }

    @Test func numbersFollowTheDocumentAndTagsKeepTheirLabels() {
        let first = TeX.parse("\\begin{align} a &= b \\\\ c &= d \\nonumber \\\\ e &= f \\tag{*} \\end{align}")!
        #expect(MathNumbering.autoCount(first) == 1)
        #expect(MathNumbering.labels([.auto, .none, .custom("*"), .auto], first: 4) == ["(4)", "", "(*)", "(5)"])
        #expect(MathNumbering.labels([.auto], first: nil) == [""])
        // The starts of the document's numbered formulas, by block (top level, in order).
        let blocks = MarkdownParser.blocks("$$\\begin{equation} a \\end{equation}$$\n\ntext\n\n$$ b $$\n\n$$\n\\begin{align} c &= d \\\\ e &= f \\end{align}\n$$\n\n> $$\\begin{equation} q \\end{equation}$$")
        #expect(MathNumbering.starts(blocks) == [0: 1, 3: 2])
    }

    @Test func aNumberedFormulaIsLaidOutWithItsLabels() {
        let grid = MathNode.grid(rows: [[v("a"), .row([eq, v("b")])], [v("c")]], columns: .alignedPairs, left: "", right: "")
        #expect(MathNumbering.layout(.numbered(grid, tags: [.auto, .none]), first: 3) == .grid(
            rows: [[v("a"), .row([eq, v("b")]), .text("(3)")], [v("c"), .row([]), .text("")]], columns: .alignedPairs, left: "", right: ""))
        #expect(MathNumbering.layout(.numbered(v("x"), tags: [.custom("A")]), first: nil) == .row([v("x"), .space(2), .text("(A)")]))
        #expect(MathNumbering.layout(.numbered(v("x"), tags: [.auto]), first: nil) == v("x"))
        #expect(MathNumbering.layout(v("y"), first: 1) == v("y"))
        // An array's columns get one more, to the right, for the labels.
        let array = MathNode.grid(rows: [[v("a")]], columns: .each([.center]), left: "", right: "")
        #expect(MathNumbering.layout(.numbered(array, tags: [.auto]), first: 1) == .grid(rows: [[v("a"), .text("(1)")]], columns: .each([.center, .right]), left: "", right: ""))
    }

    /// The PDF finds a formula's picture by its TeX and, when numbered, its first number.
    @Test func picturesAreFoundByTeXAndNumber() {
        #expect(MathNumbering.key("x^2", first: 4) == "x^2")
        #expect(MathNumbering.key("\\begin{equation} a \\end{equation}", first: 4) == "4|\\begin{equation} a \\end{equation}")
    }
}

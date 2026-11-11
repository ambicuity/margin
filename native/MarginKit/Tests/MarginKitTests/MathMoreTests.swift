import Foundation
import Testing
@testable import MarginKit

/// Matrices, cases and aligned equations; binomials and accents.
@Suite("TeX environments")
struct TeXEnvironmentTests {
    func v(_ name: String) -> MathNode { .symbol(name, style: .variable) }
    func n(_ text: String) -> MathNode { .symbol(text, style: .upright) }
    let eq = MathNode.symbol("=", style: .operator)

    @Test func matricesWithTheirBrackets() {
        #expect(TeX.parse("\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}")
                == .grid(rows: [[v("a"), v("b")], [v("c"), v("d")]], columns: .centered, left: "(", right: ")"))
        #expect(TeX.parse("\\begin{bmatrix}1&0\\\\0&1\\end{bmatrix}")
                == .grid(rows: [[n("1"), n("0")], [n("0"), n("1")]], columns: .centered, left: "[", right: "]"))
        #expect(TeX.parse("\\begin{vmatrix} a \\end{vmatrix}") == .grid(rows: [[v("a")]], columns: .centered, left: "|", right: "|"))
        #expect(TeX.parse("\\begin{matrix} a & b \\end{matrix}") == .grid(rows: [[v("a"), v("b")]], columns: .centered, left: "", right: ""))
    }

    @Test func casesAndAlignedEquations() {
        #expect(TeX.parse("|x| = \\begin{cases} x & x \\geq 0 \\\\ -x & \\text{otherwise} \\end{cases}") == .row([
            .symbol("|", style: .operator), v("x"), .symbol("|", style: .operator), eq,
            .grid(rows: [[v("x"), .row([v("x"), .symbol("≥", style: .operator), n("0")])], [.row([.symbol("−", style: .operator), v("x")]), .text("otherwise")]],
                  columns: .left, left: "{", right: ""),
        ]))
        #expect(TeX.parse("\\begin{aligned} a &= b + c \\\\ &= d \\end{aligned}") == .grid(
            rows: [[v("a"), .row([eq, v("b"), .symbol("+", style: .operator), v("c")])], [.row([]), .row([eq, v("d")])]],
            columns: .alignedPairs, left: "", right: ""))
        // A trailing \\ adds no empty row.
        #expect(TeX.parse("\\begin{aligned} a &= b \\\\ \\end{aligned}") == .grid(rows: [[v("a"), .row([eq, v("b")])]], columns: .alignedPairs, left: "", right: ""))
    }

    @Test func binomialsAndAccents() {
        #expect(TeX.parse("\\binom{n}{k}") == .grid(rows: [[v("n")], [v("k")]], columns: .centered, left: "(", right: ")"))
        #expect(TeX.parse("\\hat{x} + \\vec{v} + \\bar{z}") == .row([.accent(v("x"), "\u{302}"), .symbol("+", style: .operator), .accent(v("v"), "\u{20D7}"),
                                                                    .symbol("+", style: .operator), .accent(v("z"), "\u{304}")]))
        #expect(TeX.parse("\\overline{ab}") == .accent(.row([v("a"), v("b")]), "\u{305}"))
        #expect(TeX.parse("\\displaystyle \\sum_i x") != nil)
    }

    @Test func badEnvironmentsAreRefused() {
        #expect(TeX.parse("\\begin{pmatrix} a & b \\end{bmatrix}") == nil)
        #expect(TeX.parse("\\begin{pmatrix} a & b") == nil)
        #expect(TeX.parse("\\begin{tabular}{cc} a & b \\end{tabular}") == nil)
        #expect(TeX.parse("a & b") == nil)
        #expect(TeX.parse("\\end{pmatrix}") == nil)
        #expect(TeX.parse("\\binom{n}") == nil)
    }
}

/// Inline maths (`$x^2$`) in running text: written out in Unicode, so the preview, the PDF,
/// Word and HTML all show it; what Unicode can't write stays as its TeX, in code.
@Suite("Inline maths")
struct InlineMathTests {
    func p(_ text: String) -> MarkdownBlock? { MarkdownParser.blocks(text).first }

    @Test func writtenOutInUnicode() {
        #expect(p("Einstein: $E = mc^2$.") == .paragraph("Einstein: E = mc²."))
        #expect(p("$\\alpha + \\beta \\leq \\pi$") == .paragraph("α + β ≤ π"))
        #expect(p("$x_1, x_2$ and $a^{n+1}$") == .paragraph("x₁, x₂ and aⁿ⁺¹"))
        #expect(p("$\\frac{1}{2}$ and $\\frac{a+b}{c}$") == .paragraph("1/2 and (a + b)/c"))
        #expect(p("$\\sqrt{x}$, $\\sqrt{x+1}$, $\\sqrt[3]{y}$") == .paragraph("√x, √(x + 1), ∛y"))
        #expect(p("$\\sum_{i=1}^n i$") == .paragraph("∑ᵢ₌₁ⁿ i"))
        #expect(p("$\\hat{x}$") == .paragraph("x\u{302}"))
    }

    @Test func whatUnicodeCannotWriteStaysAsTeXInCode() {
        #expect(p("See $x_{bq}$ here") == .paragraph("See `x_{bq}` here"))
        #expect(p("A $\\begin{pmatrix} a \\end{pmatrix}$ matrix") == .paragraph("A `\\begin{pmatrix} a \\end{pmatrix}` matrix"))
        #expect(p("Odd $\\frac{a}$ one") == .paragraph("Odd `\\frac{a}` one"))
    }

    @Test func moneyAndCodeAreNotMaths() {
        #expect(p("It costs $5 and $10 today") == .paragraph("It costs $5 and $10 today"))
        #expect(p("between $ x $ and") == .paragraph("between $ x $ and"))
        #expect(p("`$x$` is code") == .paragraph("`$x$` is code"))
        #expect(p("price$x$y") == .paragraph("price$x$y"))
        #expect(p("escaped \\$x$ stays") == .paragraph("escaped \\$x$ stays"))
    }

    @Test func displayMathsIsLeftForTheDisplayBlock() {
        #expect(MarkdownParser.blocks("$$\na<b> & \\$x$\n$$") == [.code(language: "math", text: "a<b> & \\$x$")])
        #expect(MarkdownParser.blocks("$$ x^2 $$") == [.code(language: "math", text: "x^2")])
    }
}

/// An HTML table written in a document is a table (the Tauri app's web view lays it out).
@Suite("HTML tables")
struct HTMLTableTests {
    @Test func rowsAndCellsBecomeAPipeTable() {
        let html = "<table>\n  <tr><th>Name</th><th>Symbol</th></tr>\n  <tr><td>Hydrogen</td><td><b>H</b></td></tr>\n  <tr><td>Helium</td><td>He</td></tr>\n</table>"
        #expect(MarkdownParser.blocks(html) == [.table(header: ["Name", "Symbol"], alignments: [.leading, .leading], rows: [["Hydrogen", "**H**"], ["Helium", "He"]])])
    }

    @Test func withoutHeaderCellsTheFirstRowIsTheHeaderAndShortRowsArePadded() {
        let html = "<table><tbody>\n<tr><td>a</td><td>b</td></tr>\n<tr><td>1 | 2</td></tr>\n</tbody></table>"
        #expect(MarkdownParser.blocks(html) == [.table(header: ["a", "b"], alignments: [.leading, .leading], rows: [["1 ∣ 2", ""]])])
    }

    @Test func theLinesAfterKeepTheirPlace() {
        let text = "<table>\n<tr><td>a</td></tr>\n<tr><td>b</td></tr>\n</table>\n\n- [ ] task"
        let (blocks, lines) = MarkdownParser.blocksWithLines(text)
        #expect(blocks.count == 2)
        #expect(lines == [0, 5])
        if case .list(let items) = blocks[1] { #expect(items[0].line == 5) } else { Issue.record("a list") }
    }

    @Test func aTableOnTooFewLinesShowsItsTextAsBefore() {
        #expect(MarkdownParser.blocks("<table><tr><td>a</td></tr><tr><td>b</td></tr></table>") == [.paragraph("ab")])
    }

    @Test func aTableInCodeIsCode() {
        #expect(MarkdownParser.blocks("```\n<table>\n<tr><td>a</td></tr>\n</table>\n```") == [.code(language: "", text: "<table>\n<tr><td>a</td></tr>\n</table>")])
    }
}

@Suite("Plain text of maths")
struct MathLinearTests {
    @Test func scriptsMapOrRefuse() {
        #expect(TeX.parse("x^{2}").flatMap(MathLinear.text) == "x²")
        #expect(TeX.parse("x_{q}").flatMap(MathLinear.text) == nil)
        #expect(TeX.parse("\\sqrt[5]{x}").flatMap(MathLinear.text) == nil)
        #expect(TeX.parse("\\left( a \\right)").flatMap(MathLinear.text) == "(a)")
        #expect(TeX.parse("\\binom{n}{k}").flatMap(MathLinear.text) == nil)
    }
}

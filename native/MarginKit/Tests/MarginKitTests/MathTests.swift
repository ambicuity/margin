import Foundation
import Testing
@testable import MarginKit

/// Display maths, typeset natively: the TeX a writer is likely to type becomes a small tree the
/// apps lay out. What the parser doesn't know it refuses whole, and the TeX is shown as written.
@Suite("TeX for display maths")
struct MathTests {
    func v(_ name: String) -> MathNode { .symbol(name, style: .variable) }
    func n(_ text: String) -> MathNode { .symbol(text, style: .upright) }

    @Test func variablesNumbersAndOperators() {
        #expect(TeX.parse("x + 12 = y") == .row([v("x"), .symbol("+", style: .operator), n("12"), .symbol("=", style: .operator), v("y")]))
        #expect(TeX.parse("a") == v("a"))
        #expect(TeX.parse("3.14") == n("3.14"))
        #expect(TeX.parse("a-b") == .row([v("a"), .symbol("−", style: .operator), v("b")]))
    }

    @Test func superscriptsAndSubscripts() {
        #expect(TeX.parse("x^2") == .scripts(base: v("x"), sub: nil, sup: n("2")))
        #expect(TeX.parse("x_i^{n+1}") == .scripts(base: v("x"), sub: v("i"), sup: .row([v("n"), .symbol("+", style: .operator), n("1")])))
        #expect(TeX.parse("x^{2}_{i}") == .scripts(base: v("x"), sub: v("i"), sup: n("2")))
        #expect(TeX.parse("e^{-x}") == .scripts(base: v("e"), sub: nil, sup: .row([.symbol("−", style: .operator), v("x")])))
    }

    @Test func fractionsAndRoots() {
        #expect(TeX.parse("\\frac{a}{b}") == .fraction(v("a"), v("b")))
        #expect(TeX.parse("\\frac{1}{x^2}") == .fraction(n("1"), .scripts(base: v("x"), sub: nil, sup: n("2"))))
        #expect(TeX.parse("\\sqrt{x}") == .root(v("x"), index: nil))
        #expect(TeX.parse("\\sqrt[3]{x}") == .root(v("x"), index: n("3")))
        #expect(TeX.parse("\\frac12") == .fraction(n("1"), n("2")))
    }

    @Test func greekSymbolsAndFunctions() {
        #expect(TeX.parse("\\alpha \\leq \\Omega") == .row([v("α"), .symbol("≤", style: .operator), n("Ω")]))
        #expect(TeX.parse("\\sin x") == .row([.symbol("sin", style: .function), v("x")]))
        #expect(TeX.parse("a \\times b \\cdot c \\to \\infty") == .row([v("a"), .symbol("×", style: .operator), v("b"), .symbol("·", style: .operator), v("c"),
                                                                      .symbol("→", style: .operator), n("∞")]))
    }

    @Test func bigOperatorsTakeLimits() {
        #expect(TeX.parse("\\sum_{i=1}^{n} i") == .row([.scripts(base: .big("∑", limits: true), sub: .row([v("i"), .symbol("=", style: .operator), n("1")]), sup: v("n")), v("i")]))
        #expect(TeX.parse("\\int_a^b f") == .row([.scripts(base: .big("∫", limits: false), sub: v("a"), sup: v("b")), v("f")]))
        #expect(TeX.parse("\\lim_{x \\to 0}") == .scripts(base: .big("lim", limits: true), sub: .row([v("x"), .symbol("→", style: .operator), n("0")]), sup: nil))
    }

    @Test func textGroupsDelimitersAndSpaces() {
        #expect(TeX.parse("\\text{if } x") == .row([.text("if "), v("x")]))
        #expect(TeX.parse("\\mathrm{d}x") == .row([n("d"), v("x")]))
        #expect(TeX.parse("\\mathbf{v}") == .symbol("v", style: .bold))
        #expect(TeX.parse("\\left( \\frac{a}{b} \\right)") == .delimited(left: "(", .fraction(v("a"), v("b")), right: ")"))
        #expect(TeX.parse("\\left. x \\right|") == .delimited(left: "", v("x"), right: "|"))
        #expect(TeX.parse("a \\quad b") == .row([v("a"), .space(1), v("b")]))
        #expect(TeX.parse("{a}{b}") == .row([v("a"), v("b")]))
        #expect(TeX.parse("\\{x\\}") == .row([.symbol("{", style: .operator), v("x"), .symbol("}", style: .operator)]))
    }

    @Test func whatItDoesNotKnowIsRefusedWhole() {
        #expect(TeX.parse("\\begin{tabular}{cc} a & b \\end{tabular}") == nil)
        #expect(TeX.parse("\\unknowncommand x") == nil)
        #expect(TeX.parse("\\frac{a}") == nil)
        #expect(TeX.parse("x^") == nil)
        #expect(TeX.parse("{a") == nil)
        #expect(TeX.parse("a } b") == nil)
        #expect(TeX.parse("\\left( x") == nil)
        #expect(TeX.parse("") == nil)
        #expect(TeX.parse("   ") == nil)
        #expect(TeX.parse(String(repeating: "{", count: 500) + "x" + String(repeating: "}", count: 500)) == nil)
    }

    @Test func aRealFormula() {
        #expect(TeX.parse("x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}") != nil)
        #expect(TeX.parse("E = mc^2") != nil)
        #expect(TeX.parse("\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}") != nil)
        #expect(TeX.parse("\\sum_{k=0}^{n} \\binom{n}{k}") != nil)
    }
}

#if canImport(PDFKit)
import PDFKit

@Suite("Display maths in the PDF")
struct MathPDFTests {
    func picture(width: Int, height: Int) throws -> CGImage {
        let context = try #require(CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                                             space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
        context.setFillColor(CGColor(gray: 0, alpha: 1))
        context.fill(CGRect(x: 0, y: 0, width: width, height: height))
        return try #require(context.makeImage())
    }

    @Test func aTypesetFormulaReplacesItsTeXAndWithoutOneTheTeXIsSet() throws {
        let markdown = "Before\n\n$$\nx^2 + y^2\n$$\n\nAfter"
        let plain = try #require(PDFDocument(data: PDFExport.make(title: "T", markdown: markdown, template: .modern)))
        #expect((plain.string ?? "").contains("x^2 + y^2"))
        let typeset = try #require(PDFDocument(data: PDFExport.make(title: "T", markdown: markdown, template: .modern,
                                                                    math: ["x^2 + y^2": try picture(width: 400, height: 80)], mathScale: 4)))
        let text = typeset.string ?? ""
        #expect(!text.contains("x^2") && text.contains("Before") && text.contains("After"))
    }

    @Test func aFormulaWiderThanThePageIsScaledToFit() throws {
        let data = PDFExport.make(title: "T", markdown: "$$\nwide\n$$", template: .modern, math: ["wide": try picture(width: 9_000, height: 200)], mathScale: 4)
        #expect(PDFDocument(data: data)?.pageCount == 1)
    }
}
#endif

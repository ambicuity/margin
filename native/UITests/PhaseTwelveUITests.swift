import XCTest

/// The preview's footnotes and heading links, and the preview as PDF pages.
@MainActor
final class PhaseTwelveUITests: XCTestCase {
    var library: URL!
    var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = false
        library = FileManager.default.temporaryDirectory.appendingPathComponent("margin-ui12-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
        let filler = (1...40).map { "Paragraph \($0) of filler." }.joined(separator: "\n\n")
        try Data("[Go to the end](#the-end)\n\nA claim[^why]. <!-- not shown -->\n\n\(filler)\n\n## The End\n\nLast words.\n\n[^why]: Because of the note.\n".utf8)
            .write(to: library.appendingPathComponent("Notes.md"))
        app = XCUIApplication()
        app.launchArguments = ["-MarginLibraryPath", library.path, "-MarginOpen", "Notes.md", "-MarginPreview", "YES"]
    }

    override func tearDown() async throws {
        app.terminate()
        try? FileManager.default.removeItem(at: library)
    }

    func testFootnotesAreNumberedAndALinkToAHeadingScrollsThere() {
        app.launchArguments += ["-previewPaged", "NO"]
        app.launch()
        XCTAssertTrue(app.staticTexts["A claim¹."].waitForExistence(timeout: patience))
        XCTAssertFalse(app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'not shown'")).firstMatch.exists)
        // The heading is far below; its link brings it into view, with the note after it.
        let end = app.staticTexts["The End"]
        XCTAssertFalse(end.exists && end.isHittable)
        let link = app.links["Go to the end"].firstMatch
        let deadline = Date().addingTimeInterval(patience)
        while !(end.exists && end.isHittable) && Date() < deadline {
            if link.exists && link.isHittable { link.tap() }
            Thread.sleep(forTimeInterval: 2)
        }
        XCTAssertTrue(end.exists && end.isHittable, "the link scrolls its heading into view")
        XCTAssertTrue(app.staticTexts["Because of the note."].waitForExistence(timeout: patience))
    }

    /// Display maths is typeset natively; TeX Margin doesn't know is shown as written; HTML a
    /// writer types means what it says.
    func testMathsIsTypesetAndHTMLIsRead() throws {
        try Data("$$\n\\frac{a}{b} + \\sqrt{x^2}\n$$\n\n$$ \\begin{tabular}{c} a \\end{tabular} $$\n\nH<sub>2</sub>O is <b>water</b>.\n\nSo $E = mc^2$.\n\n$$ \\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} $$\n\n<table>\n<tr><th>Element</th></tr>\n<tr><td>Hydrogen</td></tr>\n</table>\n".utf8)
            .write(to: library.appendingPathComponent("Notes.md"))
        app.launchArguments += ["-previewPaged", "NO"]
        app.launch()
        let formula = app.descendants(matching: .any).matching(identifier: "math").firstMatch
        XCTAssertTrue(formula.waitForExistence(timeout: patience))
        XCTAssertEqual(formula.label, "\\frac{a}{b} + \\sqrt{x^2}")
        XCTAssertTrue(app.staticTexts["math-source"].exists, "an environment is shown as its TeX")
        XCTAssertTrue(app.staticTexts["H₂O is water."].exists)
        XCTAssertTrue(app.staticTexts["So E = mc²."].exists, "inline maths is written out")
        XCTAssertEqual(app.descendants(matching: .any).matching(identifier: "math").count, 2, "a matrix is typeset too")
        XCTAssertTrue(app.staticTexts["Hydrogen"].exists && app.staticTexts["Element"].exists, "an HTML table is a table")
    }

    func testThePreviewCanShowThePDFsPages() {
        app.launchArguments += ["-previewPaged", "YES"]
        app.launch()
        XCTAssertTrue(app.descendants(matching: .any)["preview-pdf"].waitForExistence(timeout: patience))
        // The typeset page isn't there instead.
        XCTAssertFalse(app.staticTexts["A claim¹."].exists)
    }
}

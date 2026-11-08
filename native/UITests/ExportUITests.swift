import XCTest

/// Phase 3 on iPhone: the Export menu offers every format and hands the file to the system's
/// Save sheet; Print is there.
@MainActor
final class ExportUITests: XCTestCase {
    var library: URL!
    var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = false
        library = FileManager.default.temporaryDirectory.appendingPathComponent("margin-ui3-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
        try Data("# Report\n\nSome **words**.\n\n| A | B |\n|---|---|\n| 1 | 2 |".utf8).write(to: library.appendingPathComponent("Report.md"))
        app = XCUIApplication()
        app.launchArguments = ["-MarginLibraryPath", library.path]
    }

    override func tearDown() async throws {
        app.terminate()
        try? FileManager.default.removeItem(at: library)
    }

    func testExportOffersEveryFormatAndOpensTheSaveSheet() {
        app.launch()
        let row = app.cells.containing(.staticText, identifier: "Report").firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: patience))
        row.tap()
        XCTAssertTrue(app.textViews["editor"].waitForExistence(timeout: patience))
        app.buttons["Document"].tap()
        XCTAssertTrue(app.buttons["Print…"].waitForExistence(timeout: patience))
        app.buttons["Export"].tap()
        for format in ["PDF", "Word", "HTML", "Markdown"] {
            XCTAssertTrue(app.buttons[format].waitForExistence(timeout: patience), "\(format) is offered")
        }
        app.buttons["PDF"].tap()
        // The system's Save sheet (Files): it names the file after the document.
        let saveSheet = app.otherElements.containing(NSPredicate(format: "label CONTAINS 'Report'")).firstMatch
        XCTAssertTrue(saveSheet.waitForExistence(timeout: patience))
        let cancel = app.buttons["Cancel"].firstMatch
        if cancel.waitForExistence(timeout: patience) { cancel.tap() }
    }
}

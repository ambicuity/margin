import XCTest

/// The writing loop on iPhone, in the Simulator, against a scratch library (never a real one):
/// start a document, write, see it typeset, find it saved; trash and put back.
final class MarginUITests: XCTestCase {
    var library: URL!
    var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = false
        library = FileManager.default.temporaryDirectory.appendingPathComponent("margin-ui-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
        app = XCUIApplication()
        app.launchArguments = ["-MarginLibraryPath", library.path]
    }

    override func tearDownWithError() throws {
        app.terminate()
        try? FileManager.default.removeItem(at: library)
    }

    func text(_ name: String) -> String? {
        try? String(contentsOf: library.appendingPathComponent(name), encoding: .utf8)
    }

    func testANewLibraryOpensWithAWelcomeDocument() {
        app.launch()
        XCTAssertTrue(app.staticTexts["Welcome"].waitForExistence(timeout: 5))
        XCTAssertNotNil(text("Welcome.md"))
    }

    func testWriteADocumentSeeItTypesetAndFindItSaved() throws {
        app.launch()
        let compose = app.buttons["New Document"].firstMatch
        XCTAssertTrue(compose.waitForExistence(timeout: 5))
        compose.tap()

        let editor = app.textViews["editor"]
        XCTAssertTrue(editor.waitForExistence(timeout: 5))
        editor.tap()
        editor.typeText("# Hello Margin\n\nSome words, written natively.")
        // The markup bar above the keyboard (a system toolbar) formats without leaving the text.
        XCTAssertTrue(app.toolbars["markup-bar"].buttons["Bold"].exists)

        app.buttons["preview-toggle"].tap()
        XCTAssertTrue(app.staticTexts["Hello Margin"].waitForExistence(timeout: 5))

        // Saved a moment after typing stopped, as a plain file.
        let saved = expectation(for: NSPredicate { _, _ in self.text("Untitled.md")?.contains("written natively") == true }, evaluatedWith: nil)
        wait(for: [saved], timeout: 5)
        XCTAssertTrue(text("Untitled.md")!.hasPrefix("# Hello Margin"))
    }

    func testSwipeToTheTrashAndPutBack() throws {
        try Data("Keep me".utf8).write(to: library.appendingPathComponent("Keep.md"))
        app.launch()
        let row = app.cells.containing(.staticText, identifier: "Keep").firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 5))
        row.swipeLeft()
        app.buttons["Trash"].firstMatch.tap()
        let trashed = expectation(for: NSPredicate { _, _ in self.text("Keep.md") == nil }, evaluatedWith: nil)
        wait(for: [trashed], timeout: 5)

        // Back to the places, into the Trash, and put it back.
        app.navigationBars.buttons.element(boundBy: 0).tap()
        app.staticTexts["Trash"].firstMatch.tap()
        let entry = app.cells.containing(.staticText, identifier: "Keep").firstMatch
        XCTAssertTrue(entry.waitForExistence(timeout: 5))
        entry.swipeRight()
        app.buttons["Put Back"].firstMatch.tap()
        let restored = expectation(for: NSPredicate { _, _ in self.text("Keep.md") == "Keep me" }, evaluatedWith: nil)
        wait(for: [restored], timeout: 5)
    }
}

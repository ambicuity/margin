import XCTest

/// The writing loop on iPhone, in the Simulator, against a scratch library (never a real one):
/// start a document, write, see it typeset, find it saved; trash and put back.
@MainActor
final class MarginUITests: XCTestCase {
    var library: URL!
    var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = false
        library = FileManager.default.temporaryDirectory.appendingPathComponent("margin-ui-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
        app = XCUIApplication()
        app.launchArguments = ["-MarginLibraryPath", library.path]
    }

    override func tearDown() async throws {
        app.terminate()
        try? FileManager.default.removeItem(at: library)
    }

    func text(_ name: String) -> String? {
        try? String(contentsOf: library.appendingPathComponent(name), encoding: .utf8)
    }

    func testANewLibraryOpensWithAWelcomeDocument() {
        app.launch()
        XCTAssertTrue(app.staticTexts["Welcome"].waitForExistence(timeout: patience))
        XCTAssertNotNil(text("Welcome.md"))
    }

    func testWriteADocumentSeeItTypesetAndFindItSaved() throws {
        app.launch()
        let compose = app.buttons["New Document"].firstMatch
        XCTAssertTrue(compose.waitForExistence(timeout: patience))
        compose.tap()

        let editor = app.textViews["editor"]
        XCTAssertTrue(editor.waitForExistence(timeout: patience))
        editor.tap()
        editor.typeText("# Hello Margin\n\nSome words, written natively.")
        // The markup bar above the keyboard (a system toolbar) formats without leaving the text.
        XCTAssertTrue(app.toolbars["markup-bar"].buttons["Bold"].exists)

        app.buttons["preview-toggle"].tap()
        XCTAssertTrue(app.staticTexts["Hello Margin"].waitForExistence(timeout: patience))

        // Saved a moment after typing stopped, as a plain file.
        let saved = expectation(for: NSPredicate { _, _ in self.text("Untitled.md")?.contains("written natively") == true }, evaluatedWith: nil)
        wait(for: [saved], timeout: patience)
        XCTAssertTrue(text("Untitled.md")!.hasPrefix("# Hello Margin"))
    }

    func testSwipeToTheTrashAndPutBack() throws {
        try Data("Keep me".utf8).write(to: library.appendingPathComponent("Keep.md"))
        app.launch()
        let row = app.cells.containing(.staticText, identifier: "Keep").firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: patience))
        row.swipeLeft()
        app.buttons["Trash"].firstMatch.tap()
        let trashed = expectation(for: NSPredicate { _, _ in self.text("Keep.md") == nil }, evaluatedWith: nil)
        wait(for: [trashed], timeout: patience)

        // Back to the places, into the Trash, and put it back.
        app.navigationBars.buttons.element(boundBy: 0).tap()
        app.staticTexts["Trash"].firstMatch.tap()
        let entry = app.cells.containing(.staticText, identifier: "Keep").firstMatch
        XCTAssertTrue(entry.waitForExistence(timeout: patience))
        entry.swipeRight()
        app.buttons["Put Back"].firstMatch.tap()
        let restored = expectation(for: NSPredicate { _, _ in self.text("Keep.md") == "Keep me" }, evaluatedWith: nil)
        wait(for: [restored], timeout: patience)
    }

    /// Deleting from the Trash can't be undone, so Margin asks first (as the Tauri app does).
    func testDeleteImmediatelyAsksFirst() throws {
        try Data("Gone soon".utf8).write(to: library.appendingPathComponent("Gone.md"))
        app.launch()
        let row = app.cells.containing(.staticText, identifier: "Gone").firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: patience))
        row.swipeLeft()
        app.buttons["Trash"].firstMatch.tap()
        app.navigationBars.buttons.element(boundBy: 0).tap()
        app.staticTexts["Trash"].firstMatch.tap()
        let entry = app.cells.containing(.staticText, identifier: "Gone").firstMatch
        XCTAssertTrue(entry.waitForExistence(timeout: patience))

        entry.swipeLeft()
        app.buttons["Delete"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["Delete “Gone” immediately?"].waitForExistence(timeout: patience))
        let confirm = app.buttons.matching(identifier: "Delete Immediately").firstMatch
        XCTAssertTrue(confirm.exists)
        XCTAssertTrue(entry.exists, "nothing is deleted before the answer")
        confirm.tap()
        let gone = expectation(for: NSPredicate(format: "exists == false"), evaluatedWith: entry)
        wait(for: [gone], timeout: patience)
    }
}

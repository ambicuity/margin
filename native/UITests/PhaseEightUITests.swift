import XCTest

/// The palette, links between documents, Statistics and the markup bar's Undo, on iPhone.
@MainActor
final class PhaseEightUITests: XCTestCase {
    var library: URL!
    var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = false
        library = FileManager.default.temporaryDirectory.appendingPathComponent("margin-ui8-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
        try Data("# Earth\n\nThe earth is round. It turns.".utf8).write(to: library.appendingPathComponent("Earth.md"))
        try Data("See [[Earth]] for more.".utf8).write(to: library.appendingPathComponent("Notes.md"))
        app = XCUIApplication()
        app.launchArguments = ["-MarginLibraryPath", library.path]
    }

    override func tearDown() async throws {
        app.terminate()
        try? FileManager.default.removeItem(at: library)
    }

    func exists(_ rel: String) -> Bool { FileManager.default.fileExists(atPath: library.appendingPathComponent(rel).path) }

    /// Commands is on the first screen, the places.
    func openPalette() {
        XCTAssertTrue(app.cells.containing(.staticText, identifier: "Earth").firstMatch.waitForExistence(timeout: patience))
        app.navigationBars.buttons.element(boundBy: 0).tap()
        app.buttons["Commands"].firstMatch.tap()
        XCTAssertTrue(app.textFields["palette-field"].waitForExistence(timeout: patience))
    }

    func testThePaletteFindsWordsAndOpensThem() {
        app.launch()
        openPalette()
        app.textFields["palette-field"].typeText("turns")
        let hit = app.buttons.containing(.staticText, identifier: "in Earth").firstMatch
        XCTAssertTrue(hit.waitForExistence(timeout: patience))
        hit.tap()
        XCTAssertTrue(app.navigationBars["Earth"].waitForExistence(timeout: patience))
    }

    func testThePaletteRunsCommands() {
        app.launch()
        openPalette()
        app.textFields["palette-field"].typeText("new doc")
        let command = app.buttons.containing(.staticText, identifier: "New Document").firstMatch
        XCTAssertTrue(command.waitForExistence(timeout: patience))
        command.tap()
        let created = expectation(for: NSPredicate { _, _ in self.exists("Untitled.md") }, evaluatedWith: nil)
        wait(for: [created], timeout: patience)
    }

    func testAWikilinkInThePreviewOpensItsDocument() {
        app.launchArguments += ["-MarginOpen", "Notes.md", "-MarginPreview", "YES"]
        app.launch()
        let link = app.links["Earth"].firstMatch
        XCTAssertTrue(link.waitForExistence(timeout: patience))
        link.tap()
        XCTAssertTrue(app.navigationBars["Earth"].waitForExistence(timeout: patience))
    }

    func testBacklinksAndStatistics() {
        app.launchArguments += ["-MarginOpen", "Earth.md"]
        app.launch()
        XCTAssertTrue(app.textViews["editor"].waitForExistence(timeout: patience))
        app.buttons["Document"].firstMatch.tap()
        let linked = app.buttons["backlinks"].firstMatch
        XCTAssertTrue(linked.waitForExistence(timeout: patience))
        linked.tap()
        let notes = app.buttons["Notes"].firstMatch
        XCTAssertTrue(notes.waitForExistence(timeout: patience))
        // The submenu animates open; tap once it has settled.
        let settled = expectation(for: NSPredicate(format: "hittable == true"), evaluatedWith: notes)
        wait(for: [settled], timeout: patience)
        notes.tap()
        XCTAssertTrue(app.navigationBars["Notes"].waitForExistence(timeout: patience))

        app.buttons["Document"].firstMatch.tap()
        app.buttons["Statistics"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["Sentences"].waitForExistence(timeout: patience))
    }

    func testTheMarkupBarUndoes() {
        app.launchArguments += ["-MarginOpen", "Notes.md"]
        app.launch()
        let editor = app.textViews["editor"]
        XCTAssertTrue(editor.waitForExistence(timeout: patience))
        editor.tap()
        editor.typeText(" Extra")
        XCTAssertTrue((editor.value as? String)?.contains("Extra") == true)
        app.toolbars["markup-bar"].buttons["Undo"].tap()
        let undone = expectation(for: NSPredicate { _, _ in (editor.value as? String)?.contains("Extra") == false }, evaluatedWith: nil)
        wait(for: [undone], timeout: patience)
    }
}

import XCTest

/// The title menu, [[ suggestions on the iPhone's bar, and authorship through Undo and Redo.
@MainActor
final class PhaseTenUITests: XCTestCase {
    var library: URL!
    var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = false
        library = FileManager.default.temporaryDirectory.appendingPathComponent("margin-ui10-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
        try Data("# Earth\n\nRound.".utf8).write(to: library.appendingPathComponent("Earth.md"))
        try Data("".utf8).write(to: library.appendingPathComponent("Blank.md"))
        app = XCUIApplication()
        app.launchArguments = ["-MarginLibraryPath", library.path]
    }

    override func tearDown() async throws {
        app.terminate()
        try? FileManager.default.removeItem(at: library)
    }

    func read(_ rel: String) -> String? { try? String(contentsOf: library.appendingPathComponent(rel), encoding: .utf8) }

    func waitFor(_ file: String, _ what: String = "", _ test: @escaping (String) -> Bool) {
        let done = expectation(for: NSPredicate { _, _ in self.read(file).map(test) ?? false }, evaluatedWith: nil)
        done.expectationDescription = "\(file): \(what)"
        if XCTWaiter().wait(for: [done], timeout: patience) != .completed {
            XCTFail("\(file) \(what) — it reads: \(self.read(file) ?? "nothing")")
        }
    }

    func open(_ name: String) -> XCUIElement {
        app.launchArguments += ["-MarginOpen", name]
        app.launch()
        let editor = app.textViews["editor"]
        XCTAssertTrue(editor.waitForExistence(timeout: patience))
        return editor
    }

    func testTheTitleMenuSetsTags() {
        _ = open("Earth.md")
        // With a title menu the title is a button ("Earth, Actions Menu").
        let title = app.navigationBars.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Earth'")).firstMatch
        XCTAssertTrue(title.waitForExistence(timeout: patience))
        title.tap()
        let tags = app.buttons["Tags…"].firstMatch
        XCTAssertTrue(tags.waitForExistence(timeout: patience))
        tags.tap()
        let field = app.alerts.textFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: patience))
        field.typeText("#Draft alice")
        app.alerts.buttons["Save"].tap()
        waitFor(".margin/meta.json") { $0.contains("\"draft\"") && $0.contains("\"alice\"") }
    }

    func testTypingADoubleBracketSuggestsDocuments() {
        let editor = open("Blank.md")
        editor.focusForTyping()
        editor.typeText("See [[Ea")
        let suggestion = app.toolbars["markup-bar"].buttons["Earth"]
        XCTAssertTrue(suggestion.waitForExistence(timeout: patience))
        suggestion.tap()
        waitFor("Blank.md") { $0 == "See [[Earth]]" }
    }

    func testPastedTextStaysReferenceThroughUndoAndRedo() {
        UIPasteboard.general.string = "Quoted words"
        let editor = open("Blank.md")
        editor.focusForTyping()
        editor.press(forDuration: 1.2)
        let paste = app.menuItems["Paste"].firstMatch.exists ? app.menuItems["Paste"].firstMatch : app.buttons["Paste"].firstMatch
        XCTAssertTrue(paste.waitForExistence(timeout: patience))
        paste.tap()
        waitFor(".margin/authors/Blank.md.json", "pasted, marked reference") { $0.contains("reference") }
        let bar = app.toolbars["markup-bar"]
        bar.buttons["Undo"].tap()
        waitFor("Blank.md", "undone") { $0.isEmpty }
        bar.buttons["More"].tap()
        let redo = app.buttons["Redo"].firstMatch
        XCTAssertTrue(redo.waitForExistence(timeout: patience))
        redo.tap()
        waitFor("Blank.md", "redone") { $0 == "Quoted words" }
        // Redone, it's still what was pasted (not typing).
        waitFor(".margin/authors/Blank.md.json", "redone, still reference") { $0.contains("reference") && !$0.contains("human") }
    }
}

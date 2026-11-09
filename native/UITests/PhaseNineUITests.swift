import XCTest

/// Snippets, lists, tables, moving sections and the bulk bar, on iPhone.
@MainActor
final class PhaseNineUITests: XCTestCase {
    var library: URL!
    var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = false
        library = FileManager.default.temporaryDirectory.appendingPathComponent("margin-ui9-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
        try Data("".utf8).write(to: library.appendingPathComponent("Blank.md"))
        try Data("# Book\n\n## One\n\nFirst.\n\n## Two\n\nSecond.".utf8).write(to: library.appendingPathComponent("Book.md"))
        app = XCUIApplication()
        app.launchArguments = ["-MarginLibraryPath", library.path, 
                               // Old-style property list: the argument domain drops a value it can't parse (JSON's `[…]`).
                               "-snippets", #"({abbr = sig; text = "Best,\nRitesh";})"#]
    }

    override func tearDown() async throws {
        app.terminate()
        try? FileManager.default.removeItem(at: library)
    }

    func read(_ rel: String) -> String? { try? String(contentsOf: library.appendingPathComponent(rel), encoding: .utf8) }

    func openBlank() -> XCUIElement {
        app.launchArguments += ["-MarginOpen", "Blank.md"]
        app.launch()
        let editor = app.textViews["editor"]
        XCTAssertTrue(editor.waitForExistence(timeout: patience))
        editor.tap()
        // Typing needs the keyboard up (a tap on an empty document can come before it's ready).
        if !app.keyboards.firstMatch.waitForExistence(timeout: 5) { editor.tap() }
        XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: patience))
        return editor
    }

    func waitFor(_ file: String, _ test: @escaping (String) -> Bool) {
        let done = expectation(for: NSPredicate { _, _ in self.read(file).map(test) ?? false }, evaluatedWith: nil)
        wait(for: [done], timeout: patience)
    }

    func testTabExpandsASnippet() {
        let editor = openBlank()
        // Mid-sentence: at the start of a line iOS would capitalise it ("Sig").
        editor.typeText("Thanks sig\t")
        waitFor("Blank.md") { $0 == "Thanks Best,\nRitesh" }
    }

    func testReturnContinuesAListAndEndsIt() {
        let editor = openBlank()
        editor.typeText("- one\ntwo\n\nAfter")
        waitFor("Blank.md") { $0 == "- one\n- two\nAfter" }
    }

    func testTabTidiesATableAndMovesOn() {
        let editor = openBlank()
        editor.typeText("| a | b |\n|---|---|\n| cc\tdd")
        waitFor("Blank.md") { $0 == "| a   | b   |\n| --- | --- |\n| cc  | dd   |" || $0.hasPrefix("| a   | b   |\n| --- | --- |\n| cc  | dd") }
    }

    func testTheOutlineMovesASection() {
        app.launchArguments += ["-MarginOpen", "Book.md"]
        app.launch()
        XCTAssertTrue(app.textViews["editor"].waitForExistence(timeout: patience))
        // On iPhone the outline is in the View menu.
        app.buttons["View"].firstMatch.tap()
        let outline = app.buttons["Outline"].firstMatch
        XCTAssertTrue(outline.waitForExistence(timeout: patience))
        outline.tap()
        let one = app.buttons["One"].firstMatch
        XCTAssertTrue(one.waitForExistence(timeout: patience))
        one.press(forDuration: 1.0)
        let down = app.buttons["Move Section Down"].firstMatch
        XCTAssertTrue(down.waitForExistence(timeout: patience))
        down.tap()
        waitFor("Book.md") { $0.range(of: "## Two")!.lowerBound < $0.range(of: "## One")!.lowerBound }
    }

    func testTheBulkBarFavoritesSeveral() {
        app.launch()
        XCTAssertTrue(app.cells.containing(.staticText, identifier: "Book").firstMatch.waitForExistence(timeout: patience))
        app.buttons["More"].firstMatch.tap()
        app.buttons["Select Documents"].firstMatch.tap()
        app.cells.containing(.staticText, identifier: "Book").firstMatch.tap()
        app.cells.containing(.staticText, identifier: "Blank").firstMatch.tap()
        XCTAssertTrue(app.staticTexts["2 selected"].waitForExistence(timeout: patience))
        app.buttons["Favorite"].firstMatch.tap()
        waitFor(".margin/meta.json") { $0.contains("Book.md") && $0.contains("Blank.md") }
    }
}

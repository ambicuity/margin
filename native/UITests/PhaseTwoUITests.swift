import XCTest

/// Phase 2 on iPhone, in the Simulator, against a scratch library: favorites, smart folders,
/// word goals, the outline, version history and Find — each checked on disk where it is kept.
@MainActor
final class PhaseTwoUITests: XCTestCase {
    var library: URL!
    var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = false
        library = FileManager.default.temporaryDirectory.appendingPathComponent("margin-ui2-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
        try write("Trip.md", "# Trip\n\nThe pasta was great.\n\n## Second\n\nMore here.")
        try write("Groceries.md", "Milk, eggs, pasta.")
        app = XCUIApplication()
        app.launchArguments = ["-MarginLibraryPath", library.path]
    }

    override func tearDown() async throws {
        app.terminate()
        try? FileManager.default.removeItem(at: library)
    }

    func write(_ rel: String, _ text: String) throws {
        let url = library.appendingPathComponent(rel)
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data(text.utf8).write(to: url)
    }

    func read(_ rel: String) -> String? { try? String(contentsOf: library.appendingPathComponent(rel), encoding: .utf8) }

    func waitFor(_ what: String, timeout: TimeInterval = patience, _ condition: @escaping () -> Bool) {
        let done = expectation(for: NSPredicate { _, _ in condition() }, evaluatedWith: nil)
        done.expectationDescription = what
        wait(for: [done], timeout: timeout)
    }

    func open(_ title: String) {
        let row = app.cells.containing(.staticText, identifier: title).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: patience))
        row.tap()
        XCTAssertTrue(app.textViews["editor"].waitForExistence(timeout: patience))
    }

    func testFavoritesAndSavedSearchesAreKeptInMetaJSON() {
        app.launch()
        let row = app.cells.containing(.staticText, identifier: "Trip").firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: patience))
        row.press(forDuration: 1)
        XCTAssertTrue(app.buttons["Add to Favorites"].waitForExistence(timeout: patience))
        app.buttons["Add to Favorites"].tap()
        waitFor("favorite saved") { self.read(".margin/meta.json")?.contains("\"Trip.md\"") == true }

        let search = app.searchFields.firstMatch
        search.tap()
        search.typeText("pasta -eggs")
        // Offered as the first row of the results while searching.
        let save = app.buttons["save-smart-folder"]
        XCTAssertTrue(save.waitForExistence(timeout: patience))
        save.tap()
        let name = app.alerts.textFields.firstMatch
        name.tap()
        // The name starts as the search; replace it.
        name.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 20) + "Pasta trips")
        app.alerts.buttons["Save"].tap()
        waitFor("smart folder saved") { self.read(".margin/meta.json")?.contains("\"query\" : \"pasta -eggs\"") == true }
        XCTAssertTrue(app.staticTexts["Trip"].waitForExistence(timeout: patience))
        XCTAssertFalse(app.staticTexts["Groceries"].exists)
    }

    func testAWordGoalShowsProgressAndIsKept() {
        app.launch()
        open("Trip")
        app.buttons["Document"].tap()
        XCTAssertTrue(app.buttons["Word Goal…"].waitForExistence(timeout: patience))
        app.buttons["Word Goal…"].tap()
        app.alerts.textFields.firstMatch.typeText("100")
        app.alerts.buttons["Set"].tap()
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'of 100 words'")).firstMatch.waitForExistence(timeout: patience))
        waitFor("goal saved") { self.read(".margin/meta.json")?.contains("\"Trip.md\" : 100") == true }
    }

    func testTheOutlineListsTheHeadings() {
        app.launch()
        open("Trip")
        app.buttons["View"].tap()
        // Menus open with an animation: wait for the item before tapping it.
        XCTAssertTrue(app.buttons["Outline"].waitForExistence(timeout: patience))
        app.buttons["Outline"].tap()
        XCTAssertTrue(app.buttons["Second"].waitForExistence(timeout: patience))
        app.buttons["Second"].tap()
        XCTAssertTrue(app.textViews["editor"].waitForExistence(timeout: patience))
    }

    func testVersionHistoryRestoresAndKeepsWhatWasThere() throws {
        // A version as the Tauri app keeps it.
        try write(".margin/versions/Trip.md/1700000000000.md", "# Trip\n\nAn older draft.")
        app.launch()
        open("Trip")
        app.buttons["Document"].tap()
        XCTAssertTrue(app.buttons["Version History…"].waitForExistence(timeout: patience))
        app.buttons["Version History…"].tap()
        let version = app.cells.firstMatch
        XCTAssertTrue(version.waitForExistence(timeout: patience))
        version.tap()
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'An older draft'")).firstMatch.waitForExistence(timeout: patience))
        app.buttons["Restore"].tap()
        waitFor("restored on disk") { self.read("Trip.md") == "# Trip\n\nAn older draft." }
        let kept = try FileManager.default.contentsOfDirectory(atPath: library.appendingPathComponent(".margin/versions/Trip.md").path)
        XCTAssertGreaterThanOrEqual(kept.count, 2, "the text before restoring is kept as a version")
    }

    func testFindOpensTheSystemFindNavigator() {
        app.launch()
        open("Trip")
        app.buttons["Find"].tap()
        XCTAssertTrue(app.textFields.matching(NSPredicate(format: "placeholderValue CONTAINS[c] 'find' OR placeholderValue CONTAINS[c] 'search'")).firstMatch.waitForExistence(timeout: patience)
                      || app.searchFields.firstMatch.waitForExistence(timeout: 1))
    }
}

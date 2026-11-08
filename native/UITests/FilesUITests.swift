import XCTest

/// Files coming into the library on iPhone: a Word document imported (through the app's own
/// import path; `-MarginImport` stands in for the Files panel, which a test can't drive), and the
/// sample documents restored from Settings without touching the writer's own.
@MainActor
final class FilesUITests: XCTestCase {
    var library: URL!
    var app: XCUIApplication!
    /// The MarginKit fixture: a .docx made by the `docx` library the Tauri app uses.
    let wordFile = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("MarginKit/Tests/MarginKitTests/Fixtures/report.docx")

    override func setUp() async throws {
        continueAfterFailure = false
        library = FileManager.default.temporaryDirectory.appendingPathComponent("margin-ui7-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
        try Data("Mine".utf8).write(to: library.appendingPathComponent("Mine.md"))
        app = XCUIApplication()
        app.launchArguments = ["-MarginLibraryPath", library.path, "-MarginNoticeSeconds", "60"]
    }

    override func tearDown() async throws {
        app.terminate()
        try? FileManager.default.removeItem(at: library)
    }

    func read(_ rel: String) -> String? { try? String(contentsOf: library.appendingPathComponent(rel), encoding: .utf8) }
    func exists(_ rel: String) -> Bool { FileManager.default.fileExists(atPath: library.appendingPathComponent(rel).path) }

    func testAWordDocumentComesInAsMarkdownWithItsImage() {
        app.launchArguments += ["-MarginImport", wordFile.path]
        app.launch()
        XCTAssertTrue(app.staticTexts["Imported “report.md”"].waitForExistence(timeout: patience))
        XCTAssertTrue(app.cells.containing(.staticText, identifier: "report").firstMatch.waitForExistence(timeout: patience))
        XCTAssertTrue(read("report.md")?.contains("# Quarterly report") == true)
        XCTAssertTrue(read("report.md")?.contains("/report-1.png") == true)
        XCTAssertTrue(exists("report-1.png"))
    }

    func testRestoringTheSamplesKeepsTheWritersDocuments() {
        app.launch()
        // Settings is on the first screen, the places; the iPhone opens on the library's documents.
        XCTAssertTrue(app.cells.containing(.staticText, identifier: "Mine").firstMatch.waitForExistence(timeout: patience))
        app.navigationBars.buttons.element(boundBy: 0).tap()
        let settings = app.buttons["Settings"].firstMatch
        XCTAssertTrue(settings.waitForExistence(timeout: patience))
        settings.tap()
        let restore = app.buttons["Restore Sample Documents"]
        for _ in 0..<6 where !restore.isHittable { app.swipeUp() }
        XCTAssertTrue(restore.waitForExistence(timeout: patience))
        restore.tap()
        let restored = expectation(for: NSPredicate { _, _ in self.exists("Content blocks.md") && self.exists("Research/Elements.csv") }, evaluatedWith: nil)
        wait(for: [restored], timeout: patience)
        XCTAssertEqual(read("Mine.md"), "Mine")
        XCTAssertTrue(exists("Welcome.md"))
    }
}

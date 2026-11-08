import XCTest

/// The assistant on iPhone, end to end, against the stand-in service (scripts/mock-ai-server.py,
/// started by scripts/native-check.sh --ui): proofread, replace, and find the answer saved and
/// marked AI. Skipped when the stand-in isn't running.
@MainActor
final class AssistantUITests: XCTestCase {
    static let port = 8765
    var library: URL!
    var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = false
        let probe = URL(string: "http://127.0.0.1:\(Self.port)/v1/models")!
        let reachable = (try? Data(contentsOf: probe)) != nil
        try XCTSkipUnless(reachable, "the stand-in AI service isn't running (scripts/mock-ai-server.py)")
        library = FileManager.default.temporaryDirectory.appendingPathComponent("margin-ui4-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
        try Data("Teh text.".utf8).write(to: library.appendingPathComponent("Draft.md"))
        app = XCUIApplication()
        app.launchArguments = ["-MarginLibraryPath", library.path,
                               "-aiProvider", "custom", "-aiBaseUrl", "http://127.0.0.1:\(Self.port)/v1", "-aiModel", "mock-writer"]
    }

    override func tearDown() async throws {
        app?.terminate()
        if let library { try? FileManager.default.removeItem(at: library) }
    }

    func read(_ rel: String) -> String? { try? String(contentsOf: library.appendingPathComponent(rel), encoding: .utf8) }

    func testProofreadReplaceAndTheAnswerIsMarkedAI() {
        app.launch()
        let row = app.cells.containing(.staticText, identifier: "Draft").firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: patience))
        row.tap()
        XCTAssertTrue(app.textViews["editor"].waitForExistence(timeout: patience))
        app.buttons["Assistant"].tap()
        let proofread = app.buttons["Proofread"]
        XCTAssertTrue(proofread.waitForExistence(timeout: patience))
        // "Works On" reads as one element: its value is the scope.
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'whole document' OR value CONTAINS 'whole document'")).firstMatch.exists)
        proofread.tap()
        let answer = app.staticTexts["assistant-answer"]
        XCTAssertTrue(answer.waitForExistence(timeout: patience))
        XCTAssertTrue(app.buttons["Replace"].waitForExistence(timeout: patience))
        XCTAssertEqual(answer.label, "The text, proofread by the mock service ✓.")
        app.buttons["Replace"].tap()

        let saved = expectation(for: NSPredicate { _, _ in
            self.read("Draft.md") == "The text, proofread by the mock service ✓."
                && (self.read(".margin/authors/Draft.md.json")?.contains("\"author\":\"ai\"") ?? false)
        }, evaluatedWith: nil)
        wait(for: [saved], timeout: patience)
    }
}

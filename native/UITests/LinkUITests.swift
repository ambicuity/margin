import XCTest

/// margin:// links on iPhone, through the app's router (`-MarginLink` hands a link in at launch,
/// as another app's would arrive): write needs the Automation token; new creates and opens.
@MainActor
final class LinkUITests: XCTestCase {
    var library: URL!
    var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = false
        library = FileManager.default.temporaryDirectory.appendingPathComponent("margin-ui5-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
        try Data("Monday".utf8).write(to: library.appendingPathComponent("Diary.md"))
        app = XCUIApplication()
    }

    override func tearDown() async throws {
        app.terminate()
        try? FileManager.default.removeItem(at: library)
    }

    func read(_ rel: String) -> String? { try? String(contentsOf: library.appendingPathComponent(rel), encoding: .utf8) }

    func launch(_ link: String, token: String = "T0K3N", extra: [String] = []) {
        app.launchArguments = ["-MarginLibraryPath", library.path, "-automationToken", token, "-MarginLink", link, "-MarginNoticeSeconds", "60"] + extra
        app.launch()
    }

    func testAWriteLinkWithTheTokenAddsAndOpens() {
        launch("margin://write?path=diary&text=Tuesday&token=T0K3N&open=1")
        XCTAssertTrue(app.staticTexts["Added to “Diary.md”"].waitForExistence(timeout: patience))
        XCTAssertEqual(read("Diary.md"), "Monday\nTuesday")
        XCTAssertTrue(app.textViews["editor"].waitForExistence(timeout: patience), "open=1 opens the document")
    }

    func testAWriteLinkWithoutTheTokenChangesNothing() {
        launch("margin://write?path=Diary.md&text=Sneaky&token=wrong")
        XCTAssertTrue(app.staticTexts["To let other apps change documents, use the token in Settings ▸ Automation"].waitForExistence(timeout: patience))
        XCTAssertEqual(read("Diary.md"), "Monday")
    }

    func testANewLinkCreatesATitledDocument() {
        launch("margin://new?title=Ideas&text=A%20rabbit%20who%20is%20always%20early")
        XCTAssertTrue(app.textViews["editor"].waitForExistence(timeout: patience))
        XCTAssertEqual(read("Ideas.md"), "A rabbit who is always early")
    }

    /// As in the Tauri app, links wait while Margin is locked. (The Simulator has no Face ID
    /// enrolled and no passcode, so Margin stays locked.)
    func testALinkWaitsWhileMarginIsLocked() {
        launch("margin://write?path=Diary.md&text=Tuesday&token=T0K3N", extra: ["-appLock", "launch"])
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Unlock'")).firstMatch.waitForExistence(timeout: patience))
        let added = app.staticTexts["Added to “Diary.md”"]
        XCTAssertFalse(added.waitForExistence(timeout: 3), "nothing happens behind the lock")
        XCTAssertEqual(read("Diary.md"), "Monday")
    }

    /// As in the Tauri app: a link Margin won't follow is said, not ignored.
    func testALinkMarginCantReadIsSaid() {
        launch("margin://open?path=../outside.md")
        XCTAssertTrue(app.staticTexts["Margin can’t open that link"].waitForExistence(timeout: patience))
    }

    /// New documents from links go to the top of the library (as in the Tauri app), whatever
    /// folder is open.
    func testANewLinkWritesAtTheTopEvenFromAFolder() throws {
        try FileManager.default.createDirectory(at: library.appendingPathComponent("Notes"), withIntermediateDirectories: true)
        try Data("Inside".utf8).write(to: library.appendingPathComponent("Notes/Inside.md"))
        launch("margin://new?title=Top&text=Up%20here", extra: ["-MarginOpen", "Notes/Inside.md"])
        XCTAssertTrue(app.textViews["editor"].waitForExistence(timeout: patience))
        let created = expectation(for: NSPredicate { _, _ in self.read("Top.md") == "Up here" }, evaluatedWith: nil)
        wait(for: [created], timeout: patience)
        XCTAssertNil(read("Notes/Top.md"))
    }
}

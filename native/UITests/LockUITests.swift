import XCTest

/// The app lock covers everything Margin shows, sheets included: a sheet is presented above the
/// window's own lock screen, so it needs its own.
@MainActor
final class LockUITests: XCTestCase {
    var library: URL!
    var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = false
        library = FileManager.default.temporaryDirectory.appendingPathComponent("margin-lock-\(UUID().uuidString)", isDirectory: true)
        let versions = library.appendingPathComponent(".margin/versions/Trip.md")
        try FileManager.default.createDirectory(at: versions, withIntermediateDirectories: true)
        try Data("# Trip".utf8).write(to: library.appendingPathComponent("Trip.md"))
        try Data("A private draft.".utf8).write(to: versions.appendingPathComponent("1700000000000.md"))
        app = XCUIApplication()
        app.launchArguments = ["-MarginLibraryPath", library.path, "-MarginOpen", "Trip.md",
                               "-appLock", "away", "-MarginStartUnlocked", "YES"]
    }

    override func tearDown() async throws {
        app.terminate()
        try? FileManager.default.removeItem(at: library)
    }

    func leaveAndReturn() {
        XCUIDevice.shared.press(.home)
        XCTAssertTrue(app.wait(for: .runningBackground, timeout: patience) || app.state == .runningBackgroundSuspended)
        app.activate()
    }

    func testLockingCoversAnOpenVersionHistory() {
        app.launch()
        app.buttons["Document"].firstMatch.tap(until: app.buttons["Version History…"])
        app.buttons["Version History…"].tap()
        let version = app.cells.firstMatch
        XCTAssertTrue(version.waitForExistence(timeout: patience))
        version.tap()
        let draft = app.staticTexts["A private draft."]
        XCTAssertTrue(draft.waitForExistence(timeout: patience))

        leaveAndReturn()

        XCTAssertTrue(app.buttons["unlock"].firstMatch.waitForExistence(timeout: patience))
        XCTAssertTrue(app.buttons.matching(identifier: "unlock").allElementsBoundByIndex.contains { $0.isHittable && $0.isEnabled },
                      "Margin can be unlocked from the sheet")
        XCTAssertFalse(draft.exists && draft.isHittable, "an earlier version can be read past the lock")
        XCTAssertFalse(app.buttons["Restore"].exists && app.buttons["Restore"].isHittable, "a version can be restored past the lock")
    }

    /// Alerts are drawn above the lock screen, so locking closes them.
    func testLockingClosesAPrompt() {
        app.launch()
        app.buttons["Document"].firstMatch.tap(until: app.buttons["Word Goal…"])
        app.buttons["Word Goal…"].tap()
        let prompt = app.alerts["Word Goal"]
        XCTAssertTrue(prompt.waitForExistence(timeout: patience))

        leaveAndReturn()

        XCTAssertTrue(app.buttons["unlock"].firstMatch.waitForExistence(timeout: patience))
        XCTAssertTrue(prompt.waitForNonExistence(timeout: patience), "a prompt can be used past the lock")
    }

    func testLockingCoversOpenSettings() {
        app.launchArguments = ["-MarginLibraryPath", library.path, "-appLock", "away", "-MarginStartUnlocked", "YES"]
        app.launch()
        let settings = app.buttons["Settings"].firstMatch
        if !settings.waitForExistence(timeout: 5) { app.navigationBars.buttons.firstMatch.tap() }
        XCTAssertTrue(settings.waitForExistence(timeout: patience))
        settings.tap()
        let done = app.buttons["Done"].firstMatch
        XCTAssertTrue(done.waitForExistence(timeout: patience))

        leaveAndReturn()

        XCTAssertTrue(app.buttons["unlock"].firstMatch.waitForExistence(timeout: patience))
        XCTAssertFalse(done.exists && done.isHittable, "Settings (where the lock is turned off) can be used past the lock")
    }
}

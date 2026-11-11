import XCTest

/// Tabs, section folding, and the saves a review found unsafe: a file that isn't UTF-8 text, and
/// a rename while there is unsaved writing.
@MainActor
final class PhaseElevenUITests: XCTestCase {
    var library: URL!
    var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = false
        library = FileManager.default.temporaryDirectory.appendingPathComponent("margin-ui11-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
        try Data("# One\nalpha\nbeta\n\n# Two\ndelta\n".utf8).write(to: library.appendingPathComponent("Earth.md"))
        try Data("Red.".utf8).write(to: library.appendingPathComponent("Mars.md"))
        app = XCUIApplication()
        app.launchArguments = ["-MarginLibraryPath", library.path]
    }

    override func tearDown() async throws {
        app.terminate()
        try? FileManager.default.removeItem(at: library)
    }

    func read(_ rel: String) -> String? { try? String(contentsOf: library.appendingPathComponent(rel), encoding: .utf8) }

    func waitFor(_ file: String, _ what: String = "", _ test: @escaping (String?) -> Bool) {
        let done = expectation(for: NSPredicate { _, _ in test(self.read(file)) }, evaluatedWith: nil)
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

    func testFoldAllHidesTheSectionsAndAMarkerOpensOne() {
        _ = open("Earth.md")
        let sections = app.buttons["Sections"].firstMatch
        app.buttons["View"].firstMatch.tap(until: sections)
        // One tap: a second would close the submenu again.
        sections.tap()
        let foldAll = app.buttons["Fold All Sections"].firstMatch
        XCTAssertTrue(foldAll.waitForExistence(timeout: patience))
        foldAll.tap()
        let markers = app.buttons.matching(identifier: "fold-marker")
        XCTAssertTrue(markers.firstMatch.waitForExistence(timeout: patience))
        XCTAssertEqual(markers.count, 2)
        XCTAssertEqual(markers.element(boundBy: 0).label, "⋯ 2 lines")
        XCTAssertEqual(markers.element(boundBy: 1).label, "⋯ 1 line")
        // The text is whole: folding changes only what is shown.
        XCTAssertEqual(read("Earth.md"), "# One\nalpha\nbeta\n\n# Two\ndelta\n")
        markers.element(boundBy: 0).tap()
        let one = expectation(for: NSPredicate { _, _ in markers.count == 1 }, evaluatedWith: nil)
        wait(for: [one], timeout: patience)
    }

    func testADocumentOpensInATabOfItsOwnAndTheTabClosesAgain() {
        _ = open("Earth.md")
        // Back to the list, and Mars into a tab beside Earth.
        let row = app.cells.containing(.staticText, identifier: "Mars").firstMatch
        let deadline = Date().addingTimeInterval(patience)
        // The Back button, once the push has settled (a tap during it is lost).
        while !row.exists && Date() < deadline {
            let back = app.navigationBars.buttons.element(boundBy: 0)
            if back.exists && back.isHittable { back.tap() }
            _ = row.waitForExistence(timeout: 3)
        }
        XCTAssertTrue(row.exists)
        row.press(forDuration: 1.0)
        let inTab = app.buttons["Open in New Tab"].firstMatch
        XCTAssertTrue(inTab.waitForExistence(timeout: patience))
        inTab.tap()
        let earth = app.buttons["tab-Earth"], mars = app.buttons["tab-Mars"]
        XCTAssertTrue(earth.waitForExistence(timeout: patience))
        XCTAssertTrue(mars.exists)
        XCTAssertTrue(mars.isSelected)
        // The other tab shows its document; closing a tab leaves one document and no strip.
        earth.tap()
        let selected = expectation(for: NSPredicate(format: "isSelected == true"), evaluatedWith: earth)
        wait(for: [selected], timeout: patience)
        XCTAssertEqual(app.textViews["editor"].value as? String, "# One\nalpha\nbeta\n\n# Two\ndelta\n")
        app.buttons["Close Mars"].firstMatch.tap()
        let gone = expectation(for: NSPredicate(format: "exists == false"), evaluatedWith: earth)
        wait(for: [gone], timeout: patience)
        XCTAssertTrue(app.textViews["editor"].exists)
    }

    /// A file pasted on the text (copied in Files) comes in as a dropped one does — the same code
    /// takes iPad drops, which a test can't make between apps: a Word document into the library.
    func testAFilePastedOnTheTextComesIntoTheLibrary() throws {
        let word = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("MarginKit/Tests/MarginKitTests/Fixtures/report.docx")
        let provider = NSItemProvider(item: try Data(contentsOf: word) as NSData, typeIdentifier: "org.openxmlformats.wordprocessingml.document")
        provider.suggestedName = "Quarter.docx"
        UIPasteboard.general.setItemProviders([provider], localOnly: true, expirationDate: nil)
        let editor = open("Mars.md")
        editor.focusForTyping()
        editor.press(forDuration: 1.2)
        let paste = app.menuItems["Paste"].firstMatch.exists ? app.menuItems["Paste"].firstMatch : app.buttons["Paste"].firstMatch
        XCTAssertTrue(paste.waitForExistence(timeout: patience))
        paste.tap()
        // Imported beside the document, as Markdown (its name as the file had it, or as the system gave it).
        let imported = expectation(for: NSPredicate { _, _ in
            let names = (try? FileManager.default.contentsOfDirectory(atPath: self.library.path)) ?? []
            return names.contains { $0.hasSuffix(".md") && $0 != "Mars.md" && $0 != "Earth.md" && (self.read($0)?.contains("Quarterly report") ?? false) }
        }, evaluatedWith: nil)
        wait(for: [imported], timeout: patience)
        XCTAssertEqual(read("Mars.md"), "Red.", "the document's text is as it was")
    }

    /// The Tauri app's rule: text that isn't UTF-8 is not opened, so it can't be saved over.
    func testAFileThatIsNotUTF8IsNotOpenedOrChanged() throws {
        let latin = Data([0x63, 0x61, 0x66, 0xE9, 0x0A])
        try latin.write(to: library.appendingPathComponent("Latin.md"))
        app.launchArguments += ["-MarginOpen", "Latin.md"]
        app.launch()
        XCTAssertTrue(app.descendants(matching: .any)["load-problem"].waitForExistence(timeout: patience))
        XCTAssertFalse(app.textViews["editor"].exists)
        XCTAssertEqual(try Data(contentsOf: library.appendingPathComponent("Latin.md")), latin)
    }

    /// Renaming saves what is being written first, under the new name; the old file doesn't come back.
    func testRenamingWithUnsavedWritingKeepsItUnderTheNewNameOnly() {
        app.launchArguments += ["-MarginAutosaveSeconds", "600"]
        let editor = open("Mars.md")
        editor.focusForTyping()
        editor.typeText("Dusty. ")
        XCTAssertEqual(read("Mars.md"), "Red.", "the autosave is held back")
        let title = app.navigationBars.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Mars'")).firstMatch
        XCTAssertTrue(title.waitForExistence(timeout: patience))
        title.tap()
        let rename = app.buttons["Rename…"].firstMatch
        XCTAssertTrue(rename.waitForExistence(timeout: patience))
        rename.tap()
        let field = app.alerts.textFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: patience))
        field.typeText("2")
        app.alerts.buttons["Save"].tap()
        waitFor("Mars2.md", "has the writing") { $0?.contains("Dusty.") == true }
        // A moment for a late save to do its damage, if it were going to.
        Thread.sleep(forTimeInterval: 2)
        XCTAssertNil(read("Mars.md"), "the old name doesn't come back")
        XCTAssertTrue(read("Mars2.md")?.contains("Dusty.") == true)
    }
}

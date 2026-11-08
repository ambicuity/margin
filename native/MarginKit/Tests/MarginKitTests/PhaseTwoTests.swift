import Foundation
import Testing
@testable import MarginKit

@Suite("Version history, shared with the Tauri app")
struct VersionTests {
    @Test func keepsTheNewestFortyInTheTauriLayout() throws {
        let s = try Scratch()
        try s.file("Docs/a.md", "x")
        for i in 0..<45 as Range<UInt64> { try s.library.snapshot("Docs/a.md", text: "word \(i)", at: 1_000 + i) }
        let list = try s.library.versions(of: "Docs/a.md")
        #expect(list.count == 40)
        // Numbers aren't words (both apps count letters): "word 44" is one word.
        #expect(list.first?.ms == 1_044 && list.first?.words == 1)
        #expect(try s.library.version(of: "Docs/a.md", ms: 1_044) == "word 44")
        #expect(throws: LibraryError.self) { try s.library.version(of: "Docs/a.md", ms: 1_000) }
        #expect(s.exists(".margin/versions/Docs%2Fa.md/1044.md"))
    }

    @Test func aTakenMillisecondMovesOn() throws {
        let s = try Scratch()
        try s.file("a.md")
        #expect(try s.library.snapshot("a.md", text: "1", at: 5) == 5)
        #expect(try s.library.snapshot("a.md", text: "2", at: 5) == 6)
    }

    @Test func readsHistoryTheTauriAppWrote() throws {
        let s = try Scratch()
        try s.file("Docs/a.md", "now")
        try s.file(".margin/versions/Docs%2Fa.md/1762560000000.md", "then")
        #expect(try s.library.versions(of: "Docs/a.md").map(\.ms) == [1_762_560_000_000])
        #expect(try s.library.version(of: "Docs/a.md", ms: 1_762_560_000_000) == "then")
    }

    @Test func historyFollowsRenamesAndMoves() throws {
        let s = try Scratch()
        try s.file("a.md", "x")
        try s.folder("Docs")
        try s.library.snapshot("a.md", text: "old", at: 10)
        try s.library.rename("a.md", to: "b.md")
        #expect(try s.library.versions(of: "b.md").map(\.ms) == [10])
        try s.library.move("b.md", toFolder: "Docs")
        #expect(try s.library.versions(of: "Docs/b.md").map(\.ms) == [10])
        // A folder's contents keep their history when it moves.
        try s.library.rename("Docs", to: "Papers")
        #expect(try s.library.versions(of: "Papers/b.md").map(\.ms) == [10])
    }

    @Test func dueAfterTwoMinutes() {
        #expect(VersionPolicy.isDue(latestMs: nil, nowMs: 0))
        #expect(!VersionPolicy.isDue(latestMs: 1_000, nowMs: 1_000 + 119_999))
        #expect(VersionPolicy.isDue(latestMs: 1_000, nowMs: 1_000 + 120_000))
    }
}

@Suite("Favorites, goals and smart folders follow their documents")
struct MetaFollowTests {
    @Test func renameAndMoveRemapTrashDrops() throws {
        let s = try Scratch()
        try s.file("Docs/a.md")
        try s.file("b.md")
        try s.library.updateMeta { $0.togglingFavorite("Docs/a.md").settingGoal(500, for: "Docs/a.md").togglingFavorite("b.md") }
        try s.library.rename("Docs", to: "Papers")
        var meta = s.library.meta()
        #expect(meta.favorites == ["Papers/a.md", "b.md"])
        #expect(meta.goals == ["Papers/a.md": 500])
        try s.library.moveToTrash("Papers")
        meta = s.library.meta()
        #expect(meta.favorites == ["b.md"] && meta.goals.isEmpty)
    }

    @Test func togglesAndSmartFolders() {
        var meta = Meta().togglingFavorite("a.md")
        #expect(meta.favorites == ["a.md"])
        meta = meta.togglingFavorite("a.md").settingGoal(0, for: "a.md")
        #expect(meta.favorites.isEmpty && meta.goals.isEmpty)
        meta = meta.addingSmartFolder(SmartFolder(name: "Open", query: "[ ]")).addingSmartFolder(SmartFolder(name: "Open", query: "[ ] -#done"))
        #expect(meta.smartFolders == [SmartFolder(name: "Open", query: "[ ] -#done")])
        #expect(meta.removingSmartFolder(named: "Open").smartFolders.isEmpty)
    }
}

@Suite("Outline and focus")
struct OutlineFocusTests {
    @Test func outlineSkipsCodeBlocks() {
        let text = "# One\ntext\n```\n# not a heading\n```\n## Two ##\n#nottag"
        let items = Outline.items(text)
        #expect(items.map(\.title) == ["One", "Two"])
        #expect(items.map(\.level) == [1, 2])
        #expect(items[1].location == (text as NSString).range(of: "## Two").location)
    }

    func focused(_ unit: FocusUnit, _ text: String, at: Int) -> String? {
        FocusRange.range(unit, in: text, at: at).map { (text as NSString).substring(with: $0) }
    }

    @Test func sentencesAndParagraphs() {
        let text = "First sentence here. Second one now!\nStill the paragraph.\n\nNext paragraph."
        #expect(focused(.sentence, text, at: 3) == "First sentence here.")
        #expect(focused(.sentence, text, at: 25) == "Second one now!")
        #expect(focused(.paragraph, text, at: 3) == "First sentence here. Second one now!\nStill the paragraph.")
        #expect(focused(.paragraph, text, at: (text as NSString).length) == "Next paragraph.")
        // On the blank line between paragraphs nothing is in focus.
        #expect(FocusRange.range(.sentence, in: text, at: 58) == nil)
        #expect(FocusRange.range(.sentence, in: "", at: 0) == nil)
    }
}

@Suite("Focus mode follows the caret")
struct FocusHighlightTests {
    @Test func dimsAllButTheSentenceAndOnlyRestylesWhenItMoves() {
        let text = "One here. Two there.\n\nThree."
        let state = FocusHighlight()
        #expect(state.update(text: text, selection: NSRange(location: 12, length: 0), unit: .sentence))
        #expect(state.dimmed.map { (text as NSString).substring(with: $0) } == ["One here. ", "\n\nThree."])
        // Moving within the same sentence changes nothing: no restyle.
        #expect(!state.update(text: text, selection: NSRange(location: 15, length: 0), unit: .sentence))
        #expect(state.update(text: text, selection: NSRange(location: 15, length: 0), unit: nil))
        #expect(state.dimmed.isEmpty)
    }

    @Test func betweenParagraphsEverythingDims() {
        let text = "One.\n\nTwo."
        let state = FocusHighlight()
        _ = state.update(text: text, selection: NSRange(location: 5, length: 0), unit: .paragraph)
        #expect(state.dimmed == [NSRange(location: 0, length: 10)])
    }
}

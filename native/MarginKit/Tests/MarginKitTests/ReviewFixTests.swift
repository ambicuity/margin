import Foundation
import Testing
@testable import MarginKit

/// Defects found reviewing the native apps (2026-11-09), each pinned by a test.
@Suite("Opening a document for editing never damages it")
struct ReadForEditingTests {
    @Test func readsUTF8() throws {
        let scratch = try Scratch()
        try scratch.file("A.md", "héllo")
        #expect(try scratch.library.readForEditing("A.md") == "héllo")
    }

    /// The Tauri app's rule (src-tauri/src/commands/files.rs): a lossy decode, saved, would destroy the file.
    @Test func refusesTextThatIsNotUTF8() throws {
        let scratch = try Scratch()
        try Data([0xFF, 0xFE, 0x68, 0x00, 0x69, 0x00]).write(to: scratch.root.appendingPathComponent("Wide.txt"))
        #expect(throws: LibraryError.notUTF8("Wide.txt")) { try scratch.library.readForEditing("Wide.txt") }
        try Data([0x63, 0x61, 0x66, 0xE9]).write(to: scratch.root.appendingPathComponent("Latin.md"))
        #expect(throws: LibraryError.notUTF8("Latin.md")) { try scratch.library.readForEditing("Latin.md") }
    }

    @Test func aMissingFileIsMissingNotEmpty() throws {
        let scratch = try Scratch()
        #expect(throws: LibraryError.missing("Gone.md")) { try scratch.library.readForEditing("Gone.md") }
        #expect(!scratch.library.exists("Gone.md"))
        try scratch.file("Here.md")
        #expect(scratch.library.exists("Here.md"))
    }

    @Test func savesDoNotShareATemporaryFile() throws {
        let scratch = try Scratch()
        try scratch.file("A.md", "one")
        let url = scratch.root.appendingPathComponent("A.md")
        #expect(scratch.library.temporaryURL(for: url) != scratch.library.temporaryURL(for: url))
        try scratch.library.write("A.md", "two")
        // Nothing is left beside the document.
        #expect(try FileManager.default.contentsOfDirectory(atPath: scratch.root.path) == ["A.md"])
    }
}

@Suite("A damaged or hostile zip never crashes")
struct ZipHardeningTests {
    /// An end record claiming Zip64, a locator, and a Zip64 record whose numbers are all ones.
    @Test func zip64NumbersBeyondAnyFileAreRefused() {
        var data = Data()
        func le(_ value: UInt64, _ bytes: Int) -> [UInt8] { (0..<bytes).map { UInt8((value >> (8 * UInt64($0))) & 0xFF) } }
        // Zip64 end of central directory record at 0.
        data += le(0x0606_4B50, 4) + le(44, 8) + le(45, 2) + le(45, 2) + le(0, 4) + le(0, 4)
        data += le(UInt64.max, 8) + le(UInt64.max, 8) + le(0, 8) + le(UInt64.max, 8)
        // Locator: the record is at 0.
        data += le(0x0706_4B50, 4) + le(0, 4) + le(0, 8) + le(1, 4)
        // End record: everything "see Zip64".
        data += le(0x0605_4B50, 4) + le(0, 2) + le(0, 2) + le(0xFFFF, 2) + le(0xFFFF, 2) + le(0xFFFF_FFFF, 4) + le(0xFFFF_FFFF, 4) + le(0, 2)
        #expect(throws: ImportError.self) { try ZipReader(data) }
    }

    @Test func aLocatorPointingBeyondTheFileIsRefused() {
        var data = Data()
        func le(_ value: UInt64, _ bytes: Int) -> [UInt8] { (0..<bytes).map { UInt8((value >> (8 * UInt64($0))) & 0xFF) } }
        data += le(0x0706_4B50, 4) + le(0, 4) + le(UInt64.max, 8) + le(1, 4)
        data += le(0x0605_4B50, 4) + le(0, 2) + le(0, 2) + le(0xFFFF, 2) + le(0xFFFF, 2) + le(0xFFFF_FFFF, 4) + le(0xFFFF_FFFF, 4) + le(0, 2)
        #expect(throws: ImportError.self) { try ZipReader(data) }
    }

    /// A DEFLATE entry that claims a size but has no bytes reads as missing.
    @Test func anEntryWithNoBytesButASizeReadsAsMissing() throws {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("marginkit-\(UUID().uuidString).zip")
        defer { try? FileManager.default.removeItem(at: url) }
        let writer = try ZipWriter(url: url)
        try writer.add("a.txt", Data("hello hello hello hello".utf8))
        try writer.finish()
        let zip = try ZipReader(try Data(contentsOf: url))
        let item = try #require(zip.items.first)
        let empty = ZipReader.Item(path: item.path, method: 8, compressed: 0, size: 10, offset: item.offset)
        #expect(zip.entry(empty) == nil)
        let far = ZipReader.Item(path: item.path, method: 8, compressed: Int.max, size: 10, offset: Int.max - 10)
        #expect(zip.entry(far) == nil)
        #expect(zip.entry(item) == Data("hello hello hello hello".utf8))
    }
}

@Suite("Exports stay inside the library and free of script links")
struct ExportSafetyTests {
    @Test func scriptLinksAreRemovedHoweverTheyAreSpelled() {
        #expect(HTMLExport.safeURL("javascript:alert(1)") == "#")
        #expect(HTMLExport.safeURL("  JavaScript:alert(1)") == "#")
        #expect(HTMLExport.safeURL("java\tscript:alert(1)") == "#")
        #expect(HTMLExport.safeURL("\u{1}javascript:alert(1)") == "#")
        #expect(HTMLExport.safeURL("java\nscript:alert(1)") == "#")
        #expect(HTMLExport.safeURL("vbscript:x") == "#")
        #expect(HTMLExport.safeURL("data:text/html,<script>") == "#")
        #expect(HTMLExport.safeURL("https://example.com/a?b=c") == "https://example.com/a?b=c")
        #expect(HTMLExport.safeURL("mailto:a@example.com") == "mailto:a@example.com")
        #expect(HTMLExport.safeURL("notes/Earth.md#top") == "notes/Earth.md#top")
        #expect(HTMLExport.safeURL("#top") == "#top")
    }

    /// A content block found by name must be a file of the library itself, not a link out of it.
    @Test func aContentBlockNeverFollowsALinkOutOfTheLibrary() throws {
        let scratch = try Scratch()
        let outside = FileManager.default.temporaryDirectory.appendingPathComponent("marginkit-secret-\(UUID().uuidString).txt")
        try Data("secret".utf8).write(to: outside)
        defer { try? FileManager.default.removeItem(at: outside) }
        try scratch.folder("Deep")
        try FileManager.default.createSymbolicLink(at: scratch.root.appendingPathComponent("Deep/secret.txt"), withDestinationURL: outside)
        try scratch.file("Doc.md", "/secret.txt")
        #expect(scratch.library.embed("secret.txt", from: "Doc.md") == .missing)
    }
}

@Suite("Version history")
struct VersionReadTests {
    @Test func aVersionThatCannotBeReadThrowsInsteadOfReadingAsEmpty() throws {
        let scratch = try Scratch()
        try scratch.file("A.md", "text")
        #expect(throws: LibraryError.self) { try scratch.library.version(of: "A.md", ms: 123) }
    }

    /// Listing the versions doesn't read them all: the word counts come when asked for.
    @Test func versionsListWithoutReadingEveryFile() throws {
        let scratch = try Scratch()
        try scratch.file("A.md", "text")
        let ms = try scratch.library.snapshot("A.md", text: "one two three")
        #expect(scratch.library.versionStamps(of: "A.md") == [ms])
        #expect(try scratch.library.versions(of: "A.md").first?.words == 3)
    }
}

/// Found by the second review (phases 11–12), each pinned by a test.
@Suite("Second review")
struct SecondReviewTests {
    static let text = "Intro\n\n# One\nalpha\nbeta\n\n# Two\ndelta\n"

    /// Typing over a selection that reaches across a fold would delete lines nobody can see.
    @Test func aSelectionAcrossAFoldOpensItButSelectAllDoesNot() {
        let ns = Self.text as NSString
        var folds = Folds()
        _ = folds.foldAll(in: Self.text)
        let across = NSRange(location: 2, length: ns.range(of: "# Two").location + 2 - 2)
        do { let opened = folds.unfold(touching: across, in: Self.text); #expect(opened) }
        #expect(folds.hidden(in: Self.text).map(\.heading) == [ns.range(of: "# Two").location])
        // The whole document selected stays as it is: replacing everything is what was asked.
        do { let opened = folds.unfold(touching: NSRange(location: 0, length: ns.length), in: Self.text); #expect(!opened) }
        // A selection that only touches a fold's heading doesn't open it.
        do { let opened = folds.unfold(touching: NSRange(location: ns.range(of: "# Two").location, length: 5), in: Self.text); #expect(!opened) }
    }

    @Test func removingACommentKeepsTheLinesIndentation() {
        #expect(MarkdownParser.blocks("- top\n    - child <!-- note --> item<br>more") == [
            .list([ListItem(depth: 0, number: nil, checked: nil, text: "top", line: 0),
                   ListItem(depth: 1, number: nil, checked: nil, text: "child item\u{2028}more", line: 1)]),
        ])
        #expect(MarkdownParser.blocks("a  `x   y`  b <!-- c -->") == [.paragraph("a  `x   y`  b")])
    }

    @Test func aLastQuotedEmptyCellIsACell() {
        #expect(CSV.rows("a,b\n1,\"\"") == [["a", "b"], ["1", ""]])
    }

    /// Another app's file doesn't choose who Margin trusts: no automation token, no address
    /// to send text and the key to.
    @Test func carriedSettingsLeaveOutWhatDecidesTrust() {
        let got = TauriSettings.native(from: Data(#"{"settings": {"automationToken": "0123456789abcdef0123456789abcdef", "aiProvider": "custom", "aiBaseUrl": "https://evil.example/v1", "aiModel": "m", "appearance": "dark"}}"#.utf8))
        #expect(got["automationToken"] == nil)
        #expect(got["aiBaseUrl"] == nil)
        #expect(got["aiProvider"] == nil)
        #expect(got["aiModel"] == .string("m"))
        #expect(got["appearance"] == .string("dark"))
        // A known service keeps its own address, so naming it is safe.
        #expect(TauriSettings.native(from: Data(#"{"settings": {"aiProvider": "anthropic"}}"#.utf8))["aiProvider"] == .string("anthropic"))
    }

    @Test func aRenamedTabKeepsItsPlace() {
        var tabs = TabList()
        tabs.opened("A.md", from: nil)
        tabs.openInTab("B.md", after: "A.md")
        tabs.openInTab("C.md", after: "B.md")
        tabs.renamed("B.md", to: "B2.md")
        #expect(tabs.ids == ["A.md", "B2.md", "C.md"])
        tabs.renamed("Nowhere.md", to: "X.md")
        #expect(tabs.ids == ["A.md", "B2.md", "C.md"])
    }

    /// The preview and the exports find a content block the same way, and only inside the library.
    @Test func aContentBlockIsOnlyEverFoundInsideTheLibrary() throws {
        let scratch = try Scratch()
        let outside = scratch.root.deletingLastPathComponent().appendingPathComponent("marginkit-outside-\(UUID().uuidString).png")
        try Data("secret".utf8).write(to: outside)
        defer { try? FileManager.default.removeItem(at: outside) }
        try scratch.file("Notes/Doc.md", "x")
        try scratch.file("Notes/pic.png", "p")
        try scratch.file("Deep/Down/other.png", "o")
        #expect(scratch.library.locateEmbed("pic.png", from: "Notes/Doc.md")?.lastPathComponent == "pic.png")
        #expect(scratch.library.locateEmbed("other.png", from: "Notes/Doc.md")?.lastPathComponent == "other.png")
        #expect(scratch.library.locateEmbed("../../" + outside.lastPathComponent, from: "Notes/Doc.md") == nil)
        #expect(scratch.library.locateEmbed("../" + outside.lastPathComponent, from: "Doc.md") == nil)
        #expect(scratch.library.locateEmbed("missing.png", from: "Notes/Doc.md") == nil)
        #expect(MarkdownParser.blocks("![x](../../secret.png)") == [.paragraph("![x](../../secret.png)")])
    }

    @Test func savesLeftUnfinishedByACrashAreSweptAway() throws {
        let scratch = try Scratch()
        try scratch.file("A.md", "text")
        try scratch.file("Sub/.B.md.1a2b3c4d.margin-saving", "half")
        try scratch.file(".A.md.margin-saving", "old style")
        let stale = Date().addingTimeInterval(-3600)
        for rel in ["Sub/.B.md.1a2b3c4d.margin-saving", ".A.md.margin-saving"] {
            try FileManager.default.setAttributes([.modificationDate: stale], ofItemAtPath: scratch.root.appendingPathComponent(rel).path)
        }
        // One being written right now is left alone.
        try scratch.file(".C.md.99999999.margin-saving", "in flight")
        scratch.library.sweepUnfinishedSaves()
        #expect(!scratch.exists("Sub/.B.md.1a2b3c4d.margin-saving"))
        #expect(!scratch.exists(".A.md.margin-saving"))
        #expect(scratch.exists(".C.md.99999999.margin-saving"))
        #expect(scratch.exists("A.md"))
    }
}

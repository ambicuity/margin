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

import Foundation
import Testing
@testable import MarginKit

/// Library archives (File ▸ Export Library Archive… / Restore Library Archive…), as the Tauri app
/// makes and restores them (src-tauri/src/commands/archive.rs, its tests ported).
@Suite("Library archives, shared with the Tauri app")
struct ArchiveTests {
    func library() throws -> Scratch {
        let scratch = try Scratch()
        try scratch.file("Welcome.md", "# Hello")
        try scratch.file("Research/deep/Earth.md", "Blue")
        try scratch.file(".margin/meta.json", "{}")
        return scratch
    }

    @Test func anArchiveHoldsEveryFileAndRestoresBesideTheLibrary() throws {
        let lib = try library()
        let zip = lib.root.deletingLastPathComponent().appendingPathComponent("Margin Library \(UUID().uuidString.prefix(6)).zip")
        defer { try? FileManager.default.removeItem(at: zip) }
        #expect(try lib.library.writeArchive(to: zip) == 3)

        let other = try Scratch()
        try other.file("Mine.md", "kept")
        let folder = try other.library.restoreArchive(zip)
        let stem = zip.deletingPathExtension().lastPathComponent
        #expect(folder == "Restored \(stem)")
        #expect(other.text("\(folder)/Welcome.md") == "# Hello")
        #expect(other.text("\(folder)/Research/deep/Earth.md") == "Blue")
        // Margin's data stays out of a subfolder; the existing library is untouched.
        #expect(!other.exists("\(folder)/.margin"))
        #expect(other.text("Mine.md") == "kept")
        // Restoring again never overwrites: a second folder.
        #expect(try other.library.restoreArchive(zip) == "Restored \(stem) 2")
    }

    /// An archive the Tauri app wrote (its `write_archive`, run on a small library).
    @Test func restoresAnArchiveTheTauriAppMade() throws {
        let url = try #require(Bundle.module.url(forResource: "Margin Library.zip", withExtension: nil, subdirectory: "Fixtures"))
        let lib = try Scratch()
        let folder = try lib.library.restoreArchive(url)
        #expect(folder == "Restored Margin Library")
        #expect(lib.text("\(folder)/Welcome.md") == "# Hello")
        #expect(lib.text("\(folder)/Research/deep/Earth.md") == "Blue")
        #expect(lib.text("\(folder)/Research/Notes.md")?.hasPrefix("Café ☕︎ naïve") == true)
        #expect(!lib.exists("\(folder)/.margin"))
    }

    @Test func entriesThatClimbOutOrAreAbsoluteAreSkipped() throws {
        let entries = ["../escape.md", "/abs.md", "ok/fine.md", ".margin/meta.json", "a\\..\\..\\win.md", "ok/./dot.md"].map { ZipArchive.Entry($0, "x") }
        let out = try Scratch()
        let zip = out.root.appendingPathComponent("evil.zip")
        try ZipArchive.stored(entries).write(to: zip)
        let lib = try Scratch()
        let folder = try lib.library.restoreArchive(zip)
        #expect(lib.exists("\(folder)/ok/fine.md"))
        #expect(lib.exists("\(folder)/ok/dot.md"))
        #expect(!lib.exists("escape.md") && !out.exists("escape.md"))
        #expect(!lib.exists("\(folder)/.margin"))
        #expect(!lib.exists("\(folder)/abs.md"))
        #expect(try FileManager.default.contentsOfDirectory(atPath: lib.root.appendingPathComponent(folder).path).sorted() == ["ok"])
    }

    @Test func aFileThatIsNotAZipIsRefusedWithAReason() throws {
        let lib = try Scratch()
        try lib.file("notes.zip", "not a zip")
        #expect {
            try lib.library.restoreArchive(lib.root.appendingPathComponent("notes.zip"))
        } throws: { error in
            (error as? LibraryError)?.localizedDescription.hasPrefix("Couldn’t restore the archive") == true
        }
        // Nothing is left behind (no empty "Restored notes" folder).
        #expect(try FileManager.default.contentsOfDirectory(atPath: lib.root.path) == ["notes.zip"])
    }

    /// Text compresses (DEFLATE, as the Tauri app's archives); everything reads back.
    @Test func archivesCompressAndReadBack() throws {
        let lib = try Scratch()
        let long = String(repeating: "All work and no play. ", count: 2000)
        try lib.file("Long.md", long)
        let zip = lib.root.deletingLastPathComponent().appendingPathComponent("long-\(UUID().uuidString).zip")
        defer { try? FileManager.default.removeItem(at: zip) }
        try lib.library.writeArchive(to: zip)
        let size = try #require(try zip.resourceValues(forKeys: [.fileSizeKey]).fileSize)
        #expect(size < long.utf8.count / 10)
        #expect(try ZipReader(Data(contentsOf: zip)).entry("Long.md") == Data(long.utf8))
    }
}

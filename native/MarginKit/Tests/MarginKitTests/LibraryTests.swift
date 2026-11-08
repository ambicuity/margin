import Foundation
import Testing
@testable import MarginKit

@Suite("Library paths")
struct LibraryPathTests {
    @Test func joinsAndSplits() {
        #expect(LibraryPath.join("", "a.md") == "a.md")
        #expect(LibraryPath.join("Research", "a.md") == "Research/a.md")
        #expect(LibraryPath.parent(of: "Research/Deep/a.md") == "Research/Deep")
        #expect(LibraryPath.parent(of: "a.md") == "")
        #expect(LibraryPath.name(of: "Research/a.md") == "a.md")
        #expect(LibraryPath.title(of: "Welcome.md") == "Welcome")
        #expect(LibraryPath.title(of: "Elements.csv") == "Elements.csv")
    }

    @Test func refusesPathsOutOfTheLibraryAndIntoMarginsFolder() throws {
        let s = try Scratch()
        for bad in ["../x.md", "a/../../x.md", "a//b.md", ".margin/meta.json", "./a.md"] {
            #expect(throws: LibraryError.self) { try LibraryPath.resolve(bad, in: s.root) }
        }
        #expect(try LibraryPath.resolve("", in: s.root) == s.root)
    }

    @Test func refusesASymlinkLeadingOutside() throws {
        let s = try Scratch()
        try FileManager.default.createSymbolicLink(at: s.root.appendingPathComponent("out"), withDestinationURL: FileManager.default.temporaryDirectory)
        #expect(throws: LibraryError.outsideLibrary("out/x.md")) { try LibraryPath.resolve("out/x.md", in: s.root) }
    }

    @Test func namesAreValidated() {
        for bad in ["", "  ", ".", "..", "a/b", ".hidden", "a\\b"] {
            #expect(throws: LibraryError.self) { try LibraryPath.validate(name: bad) }
        }
        #expect(throws: Never.self) { try LibraryPath.validate(name: "Notes.md") }
    }

    @Test func freeNamesNumberLikeTheMacApp() throws {
        let s = try Scratch()
        try s.file("Notes.md")
        try s.file("Notes 2.md")
        #expect(LibraryPath.unique("Notes.md", in: s.root) == "Notes 3.md")
        #expect(LibraryPath.unique("Other.md", in: s.root) == "Other.md")
    }
}

@Suite("Library files")
struct LibraryFileTests {
    @Test func treeListsVisibleFilesAndFoldersDepthFirst() throws {
        let s = try Scratch()
        try s.file("b.md", "B")
        try s.file("Research/Earth.md", "E")
        try s.file(".hidden.md")
        try s.file(".margin/meta.json", "{}")
        let ids = try s.library.tree().map(\.id)
        #expect(ids == ["Research", "Research/Earth.md", "b.md"])
        let earth = try #require(try s.library.tree().first { $0.id == "Research/Earth.md" })
        #expect(earth.kind == .file && earth.parent == "Research" && earth.name == "Earth.md" && earth.size == 1)
    }

    @Test func savesAtomicallyAndKeepsTheCreationDate() throws {
        let s = try Scratch()
        try s.file("a.md", "one")
        let url = s.root.appendingPathComponent("a.md")
        let created = Date(timeIntervalSince1970: 1_000_000)
        try FileManager.default.setAttributes([.creationDate: created], ofItemAtPath: url.path)
        try s.library.write("a.md", "two")
        #expect(try s.library.read("a.md") == "two")
        let after = try FileManager.default.attributesOfItem(atPath: url.path)[.creationDate] as? Date
        #expect(after == created)
        #expect(!s.exists(".a.md.margin-saving"))
    }

    @Test func createsDocumentsAndFoldersWithFreeNames() throws {
        let s = try Scratch()
        #expect(try s.library.createFile(in: "").id == "Untitled.md")
        #expect(try s.library.createFile(in: "").id == "Untitled 2.md")
        #expect(try s.library.createFolder(in: "").id == "New Folder")
        #expect(try s.library.createFile(in: "New Folder", named: "Draft.md", text: "Hi").id == "New Folder/Draft.md")
        #expect(s.text("New Folder/Draft.md") == "Hi")
        #expect(throws: LibraryError.missing("Nope")) { try s.library.createFile(in: "Nope") }
    }

    @Test func renamesAndMovesWithoutOverwriting() throws {
        let s = try Scratch()
        try s.file("a.md", "A")
        try s.file("b.md", "B")
        try s.folder("Docs")
        #expect(try s.library.rename("a.md", to: "b.md").id == "b 2.md")
        #expect(s.text("b.md") == "B")
        #expect(try s.library.move("b 2.md", toFolder: "Docs").id == "Docs/b 2.md")
        #expect(throws: LibraryError.self) { try s.library.move("Docs", toFolder: "Docs") }
        #expect(throws: LibraryError.self) { try s.library.rename("b.md", to: "x/y.md") }
        #expect(throws: LibraryError.missing("gone.md")) { try s.library.rename("gone.md", to: "x.md") }
    }
}

@Suite("Trash, shared with the Tauri app")
struct TrashTests {
    @Test func trashThenRestoreRoundTrips() throws {
        let s = try Scratch()
        try s.file("Docs/a.md", "keep me")
        let entry = try s.library.moveToTrash("Docs/a.md")
        #expect(!s.exists("Docs/a.md"))
        #expect(entry.name == "a.md" && entry.parent == "Docs" && entry.originalRel == "Docs/a.md")
        #expect(try s.library.trash().count == 1)
        let node = try s.library.restore(entry.tid)
        #expect(node.id == "Docs/a.md")
        #expect(s.text("Docs/a.md") == "keep me")
        #expect(try s.library.trash().isEmpty)
    }

    @Test func restoreNumbersWhenTheNameIsTaken() throws {
        let s = try Scratch()
        try s.file("a.md", "old")
        let entry = try s.library.moveToTrash("a.md")
        try s.file("a.md", "new")
        #expect(try s.library.restore(entry.tid).id == "a 2.md")
    }

    @Test func writesTheIndexInTheTauriAppsShape() throws {
        let s = try Scratch()
        try s.file("a.md")
        let entry = try s.library.moveToTrash("a.md")
        let json = try #require(s.text(".margin/trash/index.json"))
        for key in ["\"tid\"", "\"name\"", "\"kind\" : \"file\"", "\"parent\"", "\"original_rel\"", "\"deleted_ms\""] {
            #expect(json.contains(key), "index.json has \(key)")
        }
        #expect(TrashID.deletedMs(entry.tid) == entry.deletedMs)
        #expect(s.exists(".margin/trash/\(entry.tid)/a.md"))
    }

    @Test func readsAnIndexTheTauriAppWrote() throws {
        let s = try Scratch()
        // serde_json::to_string_pretty of Vec<TrashEntry> (src-tauri/src/commands/trash.rs).
        let rust = """
        [
          {
            "tid": "lzz1x0abc",
            "name": "Old.md",
            "kind": "file",
            "parent": "Drafts",
            "original_rel": "Drafts/Old.md",
            "deleted_ms": 1762560000000
          }
        ]
        """
        try s.file(".margin/trash/index.json", rust)
        try s.file(".margin/trash/lzz1x0abc/Old.md", "from the Mac app")
        let entries = try s.library.trash()
        #expect(entries == [TrashEntry(tid: "lzz1x0abc", name: "Old.md", kind: .file, parent: "Drafts", originalRel: "Drafts/Old.md", deletedMs: 1_762_560_000_000)])
        #expect(try s.library.restore("lzz1x0abc").id == "Drafts/Old.md")
        #expect(s.text("Drafts/Old.md") == "from the Mac app")
    }

    @Test func rebuildsAMissingIndexAndKeepsADamagedOneAside() throws {
        let s = try Scratch()
        let tid = TrashID.make(at: 1_700_000_000_000)
        try s.file(".margin/trash/\(tid)/Lost.md", "x")
        #expect(try s.library.trash().map(\.name) == ["Lost.md"])
        try s.file(".margin/trash/index.json", "{ not json")
        #expect(try s.library.trash().map(\.name) == ["Lost.md"])
        let kept = try FileManager.default.contentsOfDirectory(atPath: s.root.appendingPathComponent(".margin/trash").path)
        #expect(kept.contains { $0.hasPrefix("index.damaged-") })
    }

    @Test func purgeAndEmptyDeleteForGood() throws {
        let s = try Scratch()
        try s.file("a.md")
        try s.file("b.md")
        let a = try s.library.moveToTrash("a.md")
        try s.library.moveToTrash("b.md")
        try s.library.purge(a.tid)
        #expect(try s.library.trash().map(\.name) == ["b.md"])
        try s.library.emptyTrash()
        #expect(try s.library.trash().isEmpty)
        #expect(throws: LibraryError.notInTrash) { try s.library.restore(a.tid) }
        #expect(throws: LibraryError.notInTrash) { try s.library.restore("../escape") }
    }
}

@Suite("Metadata, shared with the Tauri app")
struct MetaTests {
    @Test func readsMetaTheTauriAppWrote() throws {
        let s = try Scratch()
        let rust = """
        {
          "favorites": ["Welcome.md"],
          "tags": {"a.md": ["draft"]},
          "goals": {"a.md": 500},
          "tabs": ["a.md"],
          "active": "a.md",
          "cwd": null,
          "side_w": 240,
          "list_w": 310,
          "smart_folders": [{"name": "Open tasks", "query": "[ ] -#done"}]
        }
        """
        try s.file(".margin/meta.json", rust)
        let meta = s.library.meta()
        #expect(meta.favorites == ["Welcome.md"] && meta.goals["a.md"] == 500 && meta.sideW == 240)
        #expect(meta.smartFolders == [SmartFolder(name: "Open tasks", query: "[ ] -#done")])
        try s.library.writeMeta(meta)
        let back = try #require(s.text(".margin/meta.json"))
        #expect(back.contains("\"side_w\"") && back.contains("\"smart_folders\"") && back.contains("\"list_w\""))
        #expect(s.library.meta() == meta)
    }

    @Test func missingFieldsAndFilesTakeTheDefaults() throws {
        let s = try Scratch()
        #expect(s.library.meta() == Meta())
        try s.file(".margin/meta.json", "{\"favorites\": [\"x.md\"]}")
        let meta = s.library.meta()
        #expect(meta.favorites == ["x.md"] && meta.sideW == 220 && meta.listW == 300)
    }

    @Test func aDamagedFileIsKeptAside() throws {
        let s = try Scratch()
        try s.file(".margin/meta.json", "{ broken")
        #expect(s.library.meta() == Meta())
        let kept = try FileManager.default.contentsOfDirectory(atPath: s.root.appendingPathComponent(".margin").path)
        #expect(kept.contains { $0.hasPrefix("meta.damaged-") })
    }
}

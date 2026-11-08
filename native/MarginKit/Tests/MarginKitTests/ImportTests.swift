import Foundation
import Testing
@testable import MarginKit

@Suite("Import: Word, RTF and other files become library documents, as in the Tauri app")
struct ImportTests {
    func fixture(_ name: String) throws -> Data {
        let url = try #require(Bundle.module.url(forResource: name, withExtension: nil, subdirectory: "Fixtures"))
        return try Data(contentsOf: url)
    }

    /// The Tauri app's `docxToMarkdown` test (src/lib/import/docxToMarkdown.test.ts), on the
    /// same kind of file, plus a numbered list, a link and a table cell with a pipe and two
    /// paragraphs (its htmlToMarkdown table test).
    @Test func wordBecomesMarginMarkdown() throws {
        var saved: [(Data, String)] = []
        let markdown = try DocxImport.markdown(from: fixture("report.docx")) { data, ext in
            saved.append((data, ext))
            return "report-\(saved.count).\(ext)"
        }
        #expect(markdown.contains("# Quarterly report"))
        #expect(markdown.contains("This is **important** and *subtle*."))
        #expect(markdown.contains("## Details"))
        // Two lists, a blank line apart.
        #expect(markdown.contains("\n- First point\n- Second point\n\n1. Step one\n2. Step two\n"))
        #expect(markdown.contains("See [the site](https://example.com)."))
        #expect(markdown.contains("| Name | Words |\n| --- | --- |\n| Alice | 2,183 |\n| a \\| b | First line<br>Second line |"))
        #expect(saved.count == 1)
        #expect(saved.first?.1 == "png")
        #expect(saved.first?.0.prefix(4) == Data([0x89, 0x50, 0x4E, 0x47]))
        #expect(markdown.contains("\n/report-1.png\n"))
        #expect(markdown.hasSuffix("\n") && !markdown.contains("\n\n\n"))
    }

    @Test func notAWordDocumentSaysSo() {
        #expect(throws: ImportError.notWord) { try DocxImport.markdown(from: Data("not a zip".utf8)) { _, _ in "x.png" } }
    }

    /// Margin's own Word export reads back as the Markdown it came from.
    @Test func ownWordExportRoundTrips() throws {
        let source = "# Title\n\nSome **bold** and *italic* words.\n\n- one\n  - nested\n- two\n\n1. first\n2. second\n\n- [ ] task\n\n> A quote.\n\n```\ncode line\n```\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n"
        let docx = DocxExport.make(title: "Title", markdown: source, template: .modern)
        let back = try DocxImport.markdown(from: docx) { _, _ in "x.png" }
        #expect(back.contains("# Title"))
        #expect(back.contains("Some **bold** and *italic* words."))
        #expect(back.contains("- one\n  - nested\n- two\n\n1. first\n2. second\n\n- [ ] task"))
        #expect(back.contains("> A quote."))
        #expect(back.contains("```\ncode line\n```"))
        #expect(back.contains("| A | B |\n| --- | --- |\n| 1 | 2 |"))
    }

    @Test func zipReaderReadsStoredAndDeflatedEntries() throws {
        let stored = ZipArchive.stored([.init("a.txt", "hello")])
        #expect(try ZipReader(stored).entry("a.txt") == Data("hello".utf8))
        let word = try ZipReader(fixture("report.docx"))
        #expect(String(decoding: try #require(word.entry("word/document.xml")), as: UTF8.self).contains("Quarterly report"))
        #expect(word.entry("missing.xml") == nil)
    }

    /// src-tauri/src/convert.rs checks a file is what its name says before converting it.
    @Test func officeFilesAreCheckedBeforeConverting() {
        #expect(OfficeImport.looksLike(Data("{\\rtf1 hi}".utf8), ext: "rtf"))
        #expect(!OfficeImport.looksLike(Data("hello".utf8), ext: "rtf"))
        #expect(OfficeImport.looksLike(Data([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1, 0]), ext: "doc"))
        #expect(OfficeImport.looksLike(Data([0x50, 0x4B, 3, 4, 0]), ext: "odt"))
        #expect(!OfficeImport.looksLike(Data([0x50, 0x4B, 3, 4]), ext: "pages"))
    }

    @Test func rtfBecomesMarkdown() throws {
        let rtf = #"{\rtf1\ansi{\fonttbl\f0 Helvetica;}\f0 Plain, {\b strong} and {\i soft}.\par Second paragraph.\par}"#
        let markdown = try OfficeImport.markdown(from: Data(rtf.utf8), ext: "rtf")
        #expect(markdown == "Plain, **strong** and *soft*.\n\nSecond paragraph.\n")
    }

    /// Files written by the Mac's own text system (`textutil`, which the Tauri app converts with).
    @Test(arguments: ["rtf", "doc", "odt"])
    func otherWordProcessorsBecomeMarkdown(ext: String) throws {
        let markdown = try OfficeImport.markdown(from: fixture("old.\(ext)"), ext: ext)
        #expect(markdown.contains("**Old report**"))
        #expect(markdown.contains("Some **bold** and *soft* words"))
        #expect(markdown.contains("- apples\n- pears\n\n1. first\n2. second\n"))
        // Word 97 keeps no link; the system writes the address with its slash.
        if ext != "doc" { #expect(markdown.contains("[a link](https://example.com/)")) }
        #expect(throws: ImportError.notValid(ext)) { try OfficeImport.markdown(from: Data("plain".utf8), ext: ext) }
    }

    @Test func importingAddsDocumentsAndImagesWithoutOverwriting() throws {
        let scratch = try Scratch()
        try scratch.folder("Drafts")
        try scratch.file("Drafts/report.md", "mine")
        let source = FileManager.default.temporaryDirectory.appendingPathComponent("import-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: source, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: source) }
        try fixture("report.docx").write(to: source.appendingPathComponent("report.docx"))
        try Data("# Notes\n".utf8).write(to: source.appendingPathComponent("Notes.txt"))
        try Data([0x89, 0x50, 0x4E, 0x47, 1, 2]).write(to: source.appendingPathComponent("Cover.PNG"))

        let word = try scratch.library.importFile(source.appendingPathComponent("report.docx"), into: "Drafts")
        #expect(word == "Drafts/report 2.md")
        #expect(scratch.text("Drafts/report.md") == "mine")
        #expect(scratch.text("Drafts/report 2.md")?.contains("/report-1.png") == true)
        #expect(scratch.exists("Drafts/report-1.png"))
        // A second import picks the next free image name (names are library-wide: content blocks find files by name).
        _ = try scratch.library.importFile(source.appendingPathComponent("report.docx"), into: "")
        #expect(scratch.exists("report-2.png"))
        #expect(try scratch.library.importFile(source.appendingPathComponent("Notes.txt"), into: "") == "Notes.txt")
        #expect(try scratch.library.importFile(source.appendingPathComponent("Cover.PNG"), into: "Drafts") == "Drafts/Cover.PNG")
        #expect(throws: ImportError.unsupported("pages")) {
            try scratch.library.importFile(source.appendingPathComponent("Story.pages"), into: "")
        }
    }
}

@Suite("Images dropped, pasted or inserted into a document, as in the Tauri app")
struct ImageInsertTests {
    /// src/features/document/fileDrop.ts `embedInsertion` and src/lib/text/embedTarget.ts.
    @Test func blocksGoOnTheirOwnLine() {
        // At the start of a line: right there.
        #expect(EmbedInsertion("One\nTwo", at: 4, names: ["a.png"]) == EmbedInsertion(from: 4, insert: "/a.png\n", caret: 11))
        // Inside a line: after it.
        #expect(EmbedInsertion("One\nTwo", at: 1, names: ["a.png", "b.gif"]) == EmbedInsertion(from: 4, insert: "/a.png\n/b.gif\n", caret: 18))
        // Inside the last line, which has no newline: a new line first.
        #expect(EmbedInsertion("One", at: 2, names: ["a.png"]) == EmbedInsertion(from: 3, insert: "\n/a.png\n", caret: 11))
        // Past the end, and in an empty document.
        #expect(EmbedInsertion("One\n", at: 99, names: ["a.png"]).from == 4)
        #expect(EmbedInsertion("", at: 0, names: ["a.png"]) == EmbedInsertion(from: 0, insert: "/a.png\n", caret: 7))
        // Offsets are UTF-16, as the text views count.
        #expect(EmbedInsertion("☕︎ é\nx", at: 1, names: ["a.png"]).from == ("☕︎ é\n" as NSString).length)
    }

    @Test func imagesGetANameFreeInTheWholeLibrary() throws {
        let scratch = try Scratch()
        try scratch.file("Trip/Notes.md", "x")
        try scratch.file("Elsewhere/Photo.png", "taken")
        try scratch.file("Trip/photo 2.PNG", "taken too")
        let name = try scratch.library.saveImage(Data([1, 2, 3]), named: "Photo.PNG", nextTo: "Trip/Notes.md")
        #expect(name == "Photo 3.png")
        #expect(scratch.exists("Trip/Photo 3.png"))
        #expect(try scratch.library.saveImage(Data([4]), named: ".png", nextTo: "Top.md") == "image.png")
        #expect(scratch.text("Elsewhere/Photo.png") == "taken")
    }
}

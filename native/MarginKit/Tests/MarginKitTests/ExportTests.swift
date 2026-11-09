import Foundation
import PDFKit
import Testing
@testable import MarginKit

/// A 2×1 PNG (red, white), for embeds.
let tinyPNG = Data(base64Encoded: "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAEElEQVR4nGP4z8DAwMDAAAAOAQH/XrCtrwAAAABJRU5ErkJggg==")!

@Suite("Inline Markdown")
struct InlineTests {
    @Test func parsesTheCommonConstructs() {
        #expect(InlineMarkdown.parse("a **b** *c* `d` ~~e~~") == [.text("a "), .strong([.text("b")]), .text(" "), .emphasis([.text("c")]), .text(" "), .code("d"), .text(" "), .strikethrough([.text("e")])])
        #expect(InlineMarkdown.parse("[site](https://x.y) ![pic](a.png)") == [.link(url: "https://x.y", [.text("site")]), .text(" "), .image(alt: "pic", source: "a.png")])
        #expect(InlineMarkdown.parse("[[Earth|our planet]]") == [.link(url: "margin://open?path=Earth", [.text("our planet")])])
        #expect(InlineMarkdown.parse("**bold *and italic***").first == .strong([.text("bold "), .emphasis([.text("and italic")])]))
        #expect(InlineMarkdown.parse("2 * 3 * 4 and snake_case_name") == [.text("2 * 3 * 4 and snake_case_name")])
        #expect(InlineMarkdown.parse("**unclosed") == [.text("**unclosed")])
    }
}

@Suite("HTML export")
struct HTMLExportTests {
    @Test func aStandalonePage() {
        let html = HTMLExport.page(title: "A <b> title", markdown: "# Hi\n\nSome *text* & more.\n\n- [x] done\n- [ ] todo\n  - nested\n\n| A | B |\n|:-:|--:|\n| 1 | 2 |\n\n```\n<tag>\n```\n\n[bad](javascript:alert(1))", template: .modern)
        #expect(html.hasPrefix("<!doctype html>"))
        #expect(html.contains("<title>A &lt;b&gt; title</title>"))
        #expect(html.contains("<h1 id=\"hi\">Hi</h1>"))
        #expect(html.contains("<p>Some <em>text</em> &amp; more.</p>"))
        #expect(html.contains("<li class=\"task-list-item\"><input type=\"checkbox\" disabled checked> done"))
        #expect(html.contains("<ul><li>nested</li></ul>"))
        #expect(html.contains("<th align=\"center\">A</th><th align=\"right\">B</th>"))
        #expect(html.contains("<pre><code>&lt;tag&gt;</code></pre>"))
        #expect(html.contains("<a href=\"#\">bad</a>"))
        #expect(html.contains("font-size:17px"))
    }

    @Test func templatesAddTheirRules() {
        #expect(HTMLExport.css(.book).contains("body p{margin:0;text-align:justify"))
        #expect(HTMLExport.css(.book).contains("'IBM Plex Serif'"))
        #expect(HTMLExport.css(.manuscript).contains("font-size:15.5px"))
        #expect(!HTMLExport.css(.modern).contains("text-indent"))
    }

    @Test func contentBlocksComeIn() {
        let html = HTMLExport.page(title: "t", markdown: "/pic.png\n\n/data.csv\n\n/Gone.md", template: .modern) { name in
            switch name {
            case "pic.png": .image(tinyPNG, mimeType: "image/png")
            case "data.csv": .table(header: ["a", "b"], rows: [["1", "2"]])
            default: .missing
            }
        }
        #expect(html.contains("<img src=\"data:image/png;base64,\(tinyPNG.base64EncodedString())\" alt=\"pic\">"))
        #expect(html.contains("<th>a</th><th>b</th>"))
        #expect(html.contains("<p class=\"missing\">“Gone.md” isn’t in the library</p>"))
    }

    @Test func embedsAreFoundBesideTheDocumentOrByName() throws {
        let s = try Scratch()
        try s.file("Research/data.csv", "x,y\n1,2")
        try s.file("Research/Deep/note.md", "# Note")
        #expect(s.library.embed("data.csv", from: "Research/a.md") == .table(header: ["x", "y"], rows: [["1", "2"]]))
        #expect(s.library.embed("note.md", from: "a.md") == .document([.heading(level: 1, text: "Note")]))
        #expect(s.library.embed("nope.png", from: "a.md") == .missing)
    }
}

@Suite("Word export")
struct DocxExportTests {
    func unzip(_ data: Data) throws -> URL {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("docx-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let file = dir.appendingPathComponent("doc.docx")
        try data.write(to: file)
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/usr/bin/unzip")
        p.arguments = ["-q", file.path, "-d", dir.appendingPathComponent("x").path]
        try p.run()
        p.waitUntilExit()
        #expect(p.terminationStatus == 0, "unzip reads the archive")
        return dir.appendingPathComponent("x")
    }

    @Test func aValidPackageWithStylesLinksAndImages() throws {
        let data = DocxExport.make(title: "T & U", markdown: "# Head\n\nPara with **bold** and [a link](https://example.com).\n\n- [x] task\n\n/pic.png\n\n| a | b |\n|---|---|\n| 1 | 2 |", template: .book) { _ in .image(tinyPNG, mimeType: "image/png") }
        let dir = try unzip(data)
        let parts = ["[Content_Types].xml", "_rels/.rels", "docProps/core.xml", "word/document.xml", "word/styles.xml", "word/_rels/document.xml.rels"]
        for part in parts {
            let xml = try Data(contentsOf: dir.appendingPathComponent(part))
            #expect(XMLParser(data: xml).parse(), "\(part) is well-formed XML")
        }
        let document = try String(contentsOf: dir.appendingPathComponent("word/document.xml"), encoding: .utf8)
        #expect(document.contains("<w:pStyle w:val=\"Heading1\"/>"))
        #expect(document.contains("<w:b/></w:rPr><w:t xml:space=\"preserve\">bold</w:t>"))
        #expect(document.contains("☑ "))
        #expect(document.contains("<w:hyperlink r:id="))
        #expect(document.contains("<a:blip r:embed="))
        #expect(document.contains("<w:tbl>"))
        let rels = try String(contentsOf: dir.appendingPathComponent("word/_rels/document.xml.rels"), encoding: .utf8)
        #expect(rels.contains("Target=\"https://example.com\" TargetMode=\"External\""))
        #expect(rels.contains("Target=\"media/image1.png\""))
        #expect(FileManager.default.fileExists(atPath: dir.appendingPathComponent("word/media/image1.png").path))
        let styles = try String(contentsOf: dir.appendingPathComponent("word/styles.xml"), encoding: .utf8)
        #expect(styles.contains("Georgia") && styles.contains("w:firstLine=\"432\""), "Book: Georgia, indented paragraphs")
        let core = try String(contentsOf: dir.appendingPathComponent("docProps/core.xml"), encoding: .utf8)
        #expect(core.contains("<dc:title>T &amp; U</dc:title>"))
    }

    @Test func zipChecksumsAreRight() {
        #expect(CRC32.checksum(Data("123456789".utf8)) == 0xCBF4_3926)
        #expect(ImageSize.pixels(tinyPNG)! == (2, 1))
    }
}

@Suite("PDF export")
struct PDFExportTests {
    func pdf(_ markdown: String, _ template: Template = .modern, _ options: PDFOptions = PDFOptions(paper: .a4), embed: (String) -> EmbedContent = { _ in .missing }) throws -> PDFDocument {
        let data = PDFExport.make(title: "My Title", markdown: markdown, template: template, options: options, embed: embed)
        return try #require(PDFDocument(data: data))
    }

    @Test func aShortDocumentIsOneA4Page() throws {
        let doc = try pdf("# Hello\n\nA short **page**.")
        #expect(doc.pageCount == 1)
        let text = doc.page(at: 0)?.string ?? ""
        #expect(text.contains("Hello") && text.contains("A short page."))
        #expect(abs((doc.page(at: 0)?.bounds(for: .mediaBox).width ?? 0) - 595.28) < 1)
        #expect(doc.documentAttributes?[PDFDocumentAttribute.titleAttribute] as? String == "My Title")
    }

    @Test func titlePageHeaderAndPageNumbers() throws {
        let long = (1...120).map { "Paragraph \($0) has a few words so the pages fill up nicely." }.joined(separator: "\n\n")
        let doc = try pdf("# Long\n\n" + long, .modern, PDFOptions(titlePage: true, header: true, pageNumbers: true, paper: .letter))
        #expect(doc.pageCount >= 4)
        let first = doc.page(at: 0)?.string ?? ""
        #expect(first.contains("My Title"), "the title page")
        #expect(!first.contains("1 of"), "the title page has no number")
        let second = doc.page(at: 1)?.string ?? ""
        let total = doc.pageCount - 1
        #expect(second.contains("1 of \(total)") && second.contains("My Title"), "header and page number")
        #expect((doc.page(at: doc.pageCount - 1)?.string ?? "").contains("\(total) of \(total)"))
        #expect((doc.string ?? "").contains("Paragraph 120 has"), "nothing is lost between pages")
        #expect(abs((doc.page(at: 0)?.bounds(for: .mediaBox).width ?? 0) - 612) < 1)
    }

    @Test func bookBreaksTablesListsCodeAndImages() throws {
        let doc = try pdf("Before.\n\n---\n\nAfter.\n\n| A | B |\n|---|---|\n| one | two |\n\n- [ ] task\n1. first\n\n```\nlet x = 1\n```\n\n/pic.png", .book) { _ in .image(tinyPNG, mimeType: "image/png") }
        let text = doc.string ?? ""
        for piece in ["⁂", "one", "two", "☐", "task", "1.", "let x = 1", "After."] {
            #expect(text.contains(piece), "\(piece) is typeset")
        }
    }

    @Test func aParagraphLongerThanAPageContinues() throws {
        let huge = Array(repeating: "word", count: 1500).joined(separator: " ")
        let doc = try pdf(huge)
        #expect(doc.pageCount >= 2)
        let words = (doc.string ?? "").split(whereSeparator: \.isWhitespace).filter { $0 == "word" }.count
        #expect(words == 1500)
    }
}

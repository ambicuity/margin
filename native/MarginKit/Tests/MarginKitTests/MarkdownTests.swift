import Foundation
import Testing
@testable import MarginKit

@Suite("Markdown blocks (the preview)")
struct MarkdownBlockTests {
    @Test func headingsParagraphsAndRules() {
        let blocks = MarkdownParser.blocks("# Title #\n\nOne line\nnext line\n\n---\n## Sub")
        #expect(blocks == [.heading(level: 1, text: "Title"), .paragraph("One line\nnext line"), .rule, .heading(level: 2, text: "Sub")])
    }

    @Test func listsWithTasksNumbersAndNesting() {
        let blocks = MarkdownParser.blocks("- [x] done\n- [ ] todo\n  - nested\n1. first\n2) second")
        #expect(blocks == [.list([
            ListItem(depth: 0, number: nil, checked: true, text: "done", line: 0),
            ListItem(depth: 0, number: nil, checked: false, text: "todo", line: 1),
            ListItem(depth: 1, number: nil, checked: nil, text: "nested", line: 2),
            ListItem(depth: 0, number: 1, checked: nil, text: "first", line: 3),
            ListItem(depth: 0, number: 2, checked: nil, text: "second", line: 4),
        ])])
    }

    @Test func quotesCodeTablesAndContentBlocks() {
        let text = "> quoted *text*\n> more\n\n```swift\nlet x = 1\n```\n\n| A | B |\n|:--|--:|\n| 1 | 2 |\n| 3 |\n\n/Elements.csv"
        #expect(MarkdownParser.blocks(text) == [
            .quote([.paragraph("quoted *text*\nmore")]),
            .code(language: "swift", text: "let x = 1"),
            .table(header: ["A", "B"], alignments: [.leading, .trailing], rows: [["1", "2"], ["3", ""]]),
            .embed("Elements.csv"),
        ])
    }

    @Test func anUnclosedFenceRunsToTheEnd() {
        #expect(MarkdownParser.blocks("```\na\nb") == [.code(language: "", text: "a\nb")])
    }
}

@Suite("Markdown highlighting (the editor)")
struct MarkdownHighlighterTests {
    func styles(_ text: String) -> [(String, MarkdownStyle)] {
        let ns = text as NSString
        return MarkdownHighlighter.spans(in: text).map { (ns.substring(with: $0.range), $0.style) }
    }

    @Test func headingsAndTheirMarks() {
        let s = styles("## Hello")
        #expect(s.contains { $0 == ("## Hello", .heading(2)) })
        #expect(s.contains { $0 == ("## ", .markup) })
    }

    @Test func emphasisCodeLinksAndTags() {
        let s = styles("A **bold**, *em*, `code`, [link](x.md) and #tag.")
        #expect(s.contains { $0 == ("**bold**", .strong) })
        #expect(s.contains { $0 == ("*em*", .emphasis) })
        #expect(s.contains { $0 == ("`code`", .code) })
        #expect(s.contains { $0 == ("link", .link) })
        #expect(s.contains { $0 == ("](x.md)", .markup) })
        #expect(s.contains { $0 == ("#tag", .tag) })
    }

    @Test func nothingInsideCodeIsStyled() {
        let s = styles("`*not em*` and\n```\n**not bold**\n```")
        #expect(!s.contains { $0.1 == .emphasis || $0.1 == .strong })
        #expect(s.contains { $0 == ("**not bold**", .codeBlock) })
    }

    @Test func rangesAreUTF16() {
        let text = "😀 **b**"
        let span = MarkdownHighlighter.spans(in: text).first { $0.style == .strong }
        #expect(span?.range == NSRange(location: 3, length: 5))
    }
}

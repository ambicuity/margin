import Foundation
import Testing
@testable import MarginKit

/// HTML written in a document (the Tauri app parses and cleans it in its web view): the tags a
/// writer uses become the Markdown they mean, so the preview and every export show them.
@Suite("HTML written in a document")
struct HTMLTextTests {
    func one(_ text: String) -> MarkdownBlock? { MarkdownParser.blocks(text).first }

    @Test func emphasisCodeAndStrikethrough() {
        #expect(one("A <b>bold</b> and <strong>strong</strong> word") == .paragraph("A **bold** and **strong** word"))
        #expect(one("<i>it</i> <em>em</em>") == .paragraph("*it* *em*"))
        #expect(one("<s>a</s> <del>b</del> <strike>c</strike>") == .paragraph("~~a~~ ~~b~~ ~~c~~"))
        #expect(one("Press <kbd>Cmd</kbd> or <code>x</code>") == .paragraph("Press `Cmd` or `x`"))
        #expect(one("<B>caps</B>") == .paragraph("**caps**"))
    }

    @Test func linksAndImages() {
        #expect(one("See <a href=\"https://example.com/a\">the site</a> now") == .paragraph("See [the site](https://example.com/a) now"))
        #expect(one("<a href='notes.md' title=\"t\">notes</a>") == .paragraph("[notes](notes.md)"))
        #expect(one("<a name=\"here\">anchor</a>") == .paragraph("anchor"))
        #expect(one("<img src=\"pics/map.png\" alt=\"A map\">") == .embed("pics/map.png"))
        #expect(one("Inline <img alt='x' src='a.png' width=\"10\"/> image") == .paragraph("Inline ![x](a.png) image"))
    }

    @Test func tagsThatOnlyStyleKeepTheirText() {
        #expect(one("<u>under</u> <mark>marked</mark> <span class=\"x\">span</span> <small>s</small>") == .paragraph("under marked span s"))
        #expect(one("<div align=\"center\">Centred</div>") == .paragraph("Centred"))
        #expect(MarkdownParser.blocks("<details>\n<summary>More</summary>\n\nHidden text.\n\n</details>") == [.paragraph("More"), .paragraph("Hidden text.")])
        #expect(one("<p>para</p>") == .paragraph("para"))
    }

    @Test func subscriptsAndSuperscripts() {
        #expect(one("H<sub>2</sub>O and x<sup>2</sup> + 10<sup>-3</sup>") == .paragraph("H₂O and x² + 10⁻³"))
        // Letters have no such characters everywhere: they stay, marked.
        #expect(one("x<sub>max</sub> y<sup>th</sup>") == .paragraph("x_max y^th"))
    }

    @Test func headingsRulesAndListItems() {
        #expect(one("<h2>Title</h2>") == .heading(level: 2, text: "Title"))
        #expect(one("<hr>") == .rule)
        #expect(one("<hr />") == .rule)
        #expect(MarkdownParser.blocks("<ul>\n<li>one</li>\n<li>two</li>\n</ul>") == [
            .list([ListItem(depth: 0, number: nil, checked: nil, text: "one", line: 1), ListItem(depth: 0, number: nil, checked: nil, text: "two", line: 2)]),
        ])
    }

    @Test func scriptsAndStylesAreNeverShown() {
        #expect(MarkdownParser.blocks("Before\n\n<script>\nalert(1)\n</script>\n\n<style>p { color: red }</style>After") == [.paragraph("Before"), .paragraph("After")])
        #expect(one("x <script>alert(1)</script> y") == .paragraph("x y"))
    }

    @Test func entities() {
        #expect(one("a &amp; b &lt;c&gt; &quot;q&quot; &mdash; &nbsp;x &#169; &#x263A; &copy;") == .paragraph("a & b <c> \"q\" — \u{A0}x © ☺ ©"))
        #expect(one("AT&T and &unknown; stay") == .paragraph("AT&T and &unknown; stay"))
    }

    @Test func whatIsNotHTMLStaysAsWritten() {
        #expect(one("if a < b and c > d") == .paragraph("if a < b and c > d"))
        #expect(one("<https://example.com> and <me@example.com>") == .paragraph("<https://example.com> and <me@example.com>"))
        #expect(one("a <custom-tag> b") == .paragraph("a <custom-tag> b"))
        #expect(one("`<b>code</b>` stays") == .paragraph("`<b>code</b>` stays"))
        #expect(MarkdownParser.blocks("```\n<b>x</b>\n```") == [.code(language: "", text: "<b>x</b>")])
        #expect(one("Vec<String> and List<int>") == .paragraph("Vec<String> and List<int>"))
    }

    @Test func theLineCountIsKept() {
        let (blocks, lines) = MarkdownParser.blocksWithLines("<script>\nx\n</script>\n\n- [ ] task\n\n<h1>T</h1>")
        #expect(blocks == [.list([ListItem(depth: 0, number: nil, checked: false, text: "task", line: 4)]), .heading(level: 1, text: "T")])
        #expect(lines == [4, 6])
    }

    /// A document's front matter (`---` … `---` at the very top) is data, not text.
    @Test func frontMatterIsNotShown() {
        #expect(MarkdownParser.blocks("---\ntitle: x\ntags: [a]\n---\n\nbody") == [.paragraph("body")])
        // A rule further down, or an unclosed one, is a rule.
        #expect(MarkdownParser.blocks("text\n\n---\n\nmore") == [.paragraph("text"), .rule, .paragraph("more")])
        #expect(MarkdownParser.blocks("---\nnot closed") == [.rule, .paragraph("not closed")])
    }
}

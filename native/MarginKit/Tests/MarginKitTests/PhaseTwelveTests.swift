import Foundation
import Testing
@testable import MarginKit

/// src/lib/markdown/blocks.test.ts (csvRows), ported.
@Suite("CSV content blocks, as the Tauri app reads them")
struct CSVTests {
    @Test func splitsRowsAndTrimsCells() {
        #expect(CSV.rows("Element, Symbol\nHydrogen ,H\n") == [["Element", "Symbol"], ["Hydrogen", "H"]])
    }
    @Test func skipsBlankLinesAndHandlesCRLF() {
        #expect(CSV.rows("a,b\r\n\r\n1,2\r\n   \r\n") == [["a", "b"], ["1", "2"]])
    }
    @Test func emptyTextHasNoRows() {
        #expect(CSV.rows("") == [])
        #expect(CSV.rows("  \n ") == [])
        #expect(CSV.rows("\n\n") == [])
    }
    @Test func keepsCommasQuotesAndLineBreaksInsideQuotedFields() {
        #expect(CSV.rows("name,note\n\"Smith, Jane\",\"She said \"\"hi\"\"\"\n\"Two\nlines\",x")
                == [["name", "note"], ["Smith, Jane", "She said \"hi\""], ["Two\nlines", "x"]])
    }
    @Test func detectsSemicolonAndTabSeparatedFiles() {
        #expect(CSV.rows("a;b;c\n1;2,5;3") == [["a", "b", "c"], ["1", "2,5", "3"]])
        #expect(CSV.rows("a\tb\n1\t2") == [["a", "b"], ["1", "2"]])
    }
    @Test func handlesABOMBlankLinesAndRaggedRows() {
        #expect(CSV.rows("\u{FEFF}a,b\r\n\r\n1\r\n2,3,4\r\n") == [["a", "b", ""], ["1", "", ""], ["2", "3", "4"]])
    }
    @Test func aContentBlockUsesIt() throws {
        let scratch = try Scratch()
        try scratch.file("People.csv", "name;note\n\"Smith; Jane\";x\n")
        try scratch.file("Doc.md", "/People.csv")
        #expect(scratch.library.embed("People.csv", from: "Doc.md") == .table(header: ["name", "note"], rows: [["Smith; Jane", "x"]]))
    }
}

/// The Tauri app's settings (its settings.json), as the native apps keep them.
@Suite("Settings carried over from the Tauri app")
struct TauriSettingsTests {
    func carried(_ json: String) -> [String: TauriSettings.Value] { TauriSettings.native(from: Data(json.utf8)) }

    @Test func mapsEveryKeyTheNativeAppsHave() {
        let json = """
        {"settings": {"appearance": "dark", "editorFont": "JetBrains Mono", "fontSize": 19, "lineChars": 80, "template": "classic",
          "sort": "name", "smartQuotes": false, "spell": false, "grammar": true, "focusOn": true, "focusUnit": "paragraph",
          "typewriter": true, "syntaxOn": true, "syntaxKinds": ["adj", "verb", "conj"], "styleCheck": true,
          "styleKinds": ["fillers", "redundancies", "custom"], "styleCustom": ["very", "/really+/"], "authorsHidden": true,
          "hiddenAuthors": ["ai", "reference"], "pdfTitlePage": true, "pdfHeader": false, "pdfPageNumbers": true,
          "aiProvider": "ollamacloud", "aiBaseUrl": "", "aiModel": "some-model", "aiThinking": "high",
          "automationToken": "0123456789abcdef0123456789abcdef", "appLock": "15",
          "snippets": [{"abbr": "sig", "text": "Yours, R."}]}}
        """
        let got = carried(json)
        #expect(got["appearance"] == .string("dark"))
        #expect(got["editorFont"] == .string("jetbrains"))
        #expect(got["fontSize"] == .number(19))
        #expect(got["lineWidth"] == .integer(80))
        #expect(got["template"] == .string("classic"))
        #expect(got["sort"] == .string("name"))
        #expect(got["smartQuotes"] == .bool(false))
        #expect(got["spell"] == .bool(false))
        #expect(got["grammar"] == .bool(true))
        #expect(got["focusMode"] == .string("paragraph"))
        #expect(got["typewriter"] == .bool(true))
        #expect(got["syntaxOn"] == .bool(true))
        #expect(got["syntaxKinds"] == .string("adjective,verb,conjunction"))
        #expect(got["styleCheck"] == .bool(true))
        #expect(got["styleKinds"] == .string("filler,redundant,custom"))
        #expect(got["styleWords"] == .string("very\n/really+/"))
        #expect(got["hiddenAuthors"] == .string("ai,reference"))
        #expect(got["pdfTitlePage"] == .bool(true))
        #expect(got["pdfHeader"] == .bool(false))
        #expect(got["pdfPageNumbers"] == .bool(true))
        #expect(got["aiProvider"] == .string("ollamacloud"))
        #expect(got["aiModel"] == .string("some-model"))
        #expect(got["aiThinking"] == .string("high"))
        // Not carried: what decides whom Margin trusts (see SecondReviewTests).
        #expect(got["automationToken"] == nil)
        #expect(got["appLock"] == .string("15"))
        #expect(got["snippets"] == .string(#"[{"abbr":"sig","text":"Yours, R."}]"#))
        // Empty values aren't carried: the native default stands.
        #expect(got["aiBaseUrl"] == nil)
    }

    @Test func focusOffAndAuthorsShownAreCarriedAsOff() {
        let got = carried(#"{"settings": {"focusOn": false, "focusUnit": "sentence", "authorsHidden": false, "hiddenAuthors": ["ai"]}}"#)
        #expect(got["focusMode"] == .string("off"))
        #expect(got["hiddenAuthors"] == .string(""))
    }

    @Test func valuesTheNativeAppsDoNotKnowAreLeftOut() {
        let got = carried("""
        {"settings": {"appearance": "sepia", "editorFont": "Comic Sans", "fontSize": 400, "lineChars": 70, "template": "custom:Mine",
          "sort": 3, "appLock": "7", "automationToken": "not-a-token", "aiProvider": "skynet", "syntaxKinds": ["adj", "bogus"]}}
        """)
        #expect(got["appearance"] == nil)
        #expect(got["editorFont"] == nil)
        #expect(got["fontSize"] == .number(32))
        #expect(got["lineWidth"] == nil)
        #expect(got["template"] == nil)
        #expect(got["sort"] == nil)
        #expect(got["appLock"] == nil)
        #expect(got["automationToken"] == nil)
        #expect(got["aiProvider"] == nil)
        #expect(got["syntaxKinds"] == .string("adjective"))
    }

    @Test func aFileThatIsNotSettingsCarriesNothing() {
        #expect(carried("not json").isEmpty)
        #expect(carried("[1, 2]").isEmpty)
        #expect(carried(#"{"settings": "x"}"#).isEmpty)
    }
}

#if canImport(PDFKit)
import PDFKit

@Suite("Links in the exported PDF")
struct PDFLinkTests {
    func links(_ markdown: String) throws -> [(url: String, bounds: CGRect, page: Int)] {
        let data = PDFExport.make(title: "T", markdown: markdown, template: .modern)
        let pdf = try #require(PDFDocument(data: data))
        var found: [(String, CGRect, Int)] = []
        for index in 0..<pdf.pageCount {
            for annotation in pdf.page(at: index)?.annotations ?? [] where annotation.type == "Link" {
                if let url = annotation.url { found.append((url.absoluteString, annotation.bounds, index)) }
            }
        }
        return found
    }

    @Test func aLinkCanBeClickedWhereItsWordsAre() throws {
        let found = try links("Read [the site](https://example.com/a?b=c) today.\n\nAnd write to [me](mailto:a@example.com).")
        #expect(found.map(\.url) == ["https://example.com/a?b=c", "mailto:a@example.com"])
        // On the text, inside the page's margins, about a line high.
        for link in found {
            #expect(link.bounds.minX >= 59 && link.bounds.maxX <= 540)
            #expect(link.bounds.height > 6 && link.bounds.height < 40 && link.bounds.width > 8)
        }
        #expect(found[0].bounds.minY > found[1].bounds.minY)
    }

    @Test func linksInListsTablesAndHeadingsWorkToo() throws {
        let found = try links("# [Top](https://a.example)\n\n- item [one](https://b.example)\n\n| a | b |\n|---|---|\n| [c](https://c.example) | d |\n")
        #expect(Set(found.map(\.url)) == ["https://a.example", "https://b.example", "https://c.example"])
    }

    @Test func scriptAndBrokenLinksAreNotMadeClickable() throws {
        let found = try links("[x](javascript:alert(1)) and [y](#top) and plain text")
        #expect(found.isEmpty)
    }

    @Test func aLinkOnALaterPageIsOnThatPage() throws {
        let filler = Array(repeating: "Paragraph of filler text to push things down the page.", count: 60).joined(separator: "\n\n")
        let found = try links(filler + "\n\n[late](https://late.example)")
        #expect(found.count == 1)
        #expect(found[0].page >= 1)
    }
}
#endif

@Suite("Footnotes, anchors, images and HTML comments in the preview and exports")
struct PreviewSyntaxTests {
    @Test func footnotesAreNumberedInOrderOfUseAndListedAtTheEnd() {
        let blocks = MarkdownParser.blocks("First[^b] and second[^a], first again[^b].\n\n[^a]: Alpha note.\n[^b]: Beta *note*,\n    carried on.\n\nAfter.")
        #expect(blocks == [
            .paragraph("First¹ and second², first again¹."),
            .paragraph("After."),
            .rule,
            .list([ListItem(depth: 0, number: 1, checked: nil, text: "Beta *note*, carried on.", line: -1),
                   ListItem(depth: 0, number: 2, checked: nil, text: "Alpha note.", line: -1)]),
        ])
    }

    @Test func aReferenceWithoutANoteStaysAsWritten() {
        #expect(MarkdownParser.blocks("Nothing[^x] here.") == [.paragraph("Nothing[^x] here.")])
        // A note nobody refers to isn't shown; code keeps its brackets.
        #expect(MarkdownParser.blocks("Text.\n\n[^unused]: Never used.") == [.paragraph("Text.")])
        #expect(MarkdownParser.blocks("Use `a[^1]` so[^1].\n\n```\nx[^1]\n```\n\n[^1]: Note.") == [
            .paragraph("Use `a[^1]` so¹."), .code(language: "", text: "x[^1]"), .rule,
            .list([ListItem(depth: 0, number: 1, checked: nil, text: "Note.", line: -1)]),
        ])
    }

    @Test func manyFootnotesGetSuperscriptNumbers() {
        #expect(Footnotes.superscript(1) == "¹")
        #expect(Footnotes.superscript(12) == "¹²")
        #expect(Footnotes.superscript(305) == "³⁰⁵")
    }

    @Test func aLocalImageOnItsOwnLineIsAContentBlock() {
        #expect(MarkdownParser.blocks("![A map](images/My%20Map.png)") == [.embed("images/My Map.png")])
        #expect(MarkdownParser.blocks("![A map](/map.png \"Title\")") == [.embed("map.png")])
        // An image from the web, or among words, stays in its paragraph (nothing is fetched: the Tauri app's rule).
        #expect(MarkdownParser.blocks("![Logo](https://example.com/logo.png)") == [.paragraph("![Logo](https://example.com/logo.png)")])
        #expect(MarkdownParser.blocks("See ![x](a.png) here") == [.paragraph("See ![x](a.png) here")])
    }

    @Test func htmlCommentsAreNotShownAndBreaksBreak() {
        #expect(MarkdownParser.blocks("One<!-- hidden --> two.\n\n<!--\nA whole\nblock\n-->\n\nThree<br>four<br/>five.") == [
            .paragraph("One two."), .paragraph("Three\u{2028}four\u{2028}five."),
        ])
        #expect(MarkdownParser.blocks("`<!-- kept -->`") == [.paragraph("`<!-- kept -->`")])
    }

    /// GitHub's rule (github-slugger), which the Tauri app's anchors follow.
    @Test func headingAnchors() {
        #expect(HeadingAnchor.slug("Hello, World!") == "hello-world")
        #expect(HeadingAnchor.slug("  Über *uns* & `code`  ") == "über-uns--code")
        #expect(HeadingAnchor.slug("C++ / C#") == "c--c")
        #expect(HeadingAnchor.slugs(["Intro", "Intro", "Other", "Intro"]) == ["intro", "intro-1", "other", "intro-2"])
        #expect(HeadingAnchor.fragment("#hello-world") == "hello-world")
        #expect(HeadingAnchor.fragment("#H%C3%A9") == "hé")
        #expect(HeadingAnchor.fragment("https://example.com/#x") == nil)
    }

    @Test func exportedHeadingsCarryTheirAnchors() {
        let html = HTMLExport.blocks(MarkdownParser.blocks("# Hello, World!\n\n## Hello, World!\n\n[up](#hello-world)"), embed: { _ in .missing })
        #expect(html.contains("<h1 id=\"hello-world\">"))
        #expect(html.contains("<h2 id=\"hello-world-1\">"))
        #expect(html.contains("href=\"#hello-world\""))
    }
}

/// Split preview: the preview follows the editor by source line (the Tauri app's scrollSync.ts).
@Suite("Blocks know the line they start on")
struct BlockLineTests {
    @Test func everyTopLevelBlockHasItsStartLine() {
        let text = "# Title\n\nFirst paragraph\ncarries on.\n\n- one\n- two\n\n> quote\n\n```\ncode\n```\n\nLast.\n\n[^1]: unused"
        let (blocks, lines) = MarkdownParser.blocksWithLines(text)
        #expect(blocks.count == lines.count)
        #expect(lines == [0, 2, 5, 8, 10, 14])
        #expect(blocks == MarkdownParser.blocks(text))
    }

    @Test func theBlockShowingALine() {
        let lines = [0, 2, 5, 8, 10, 14]
        #expect(MarkdownParser.blockIndex(atLine: 0, starts: lines) == 0)
        #expect(MarkdownParser.blockIndex(atLine: 4, starts: lines) == 1)
        #expect(MarkdownParser.blockIndex(atLine: 5, starts: lines) == 2)
        #expect(MarkdownParser.blockIndex(atLine: 99, starts: lines) == 5)
        #expect(MarkdownParser.blockIndex(atLine: 3, starts: []) == nil)
        #expect(MarkdownParser.blockIndex(atLine: 1, starts: [4, 9]) == 0)
    }
}

/// src-tauri/src/ai/models.rs and src/features/settings/aiModelChoice.test.ts, ported.
@Suite("How much a model can think, as its service reports it")
struct ThinkingLevelTests {
    func json(_ text: String) -> Data { Data(text.utf8) }

    @Test func anthropicEffortsAndDefaults() {
        let opus = json(#"{"id":"claude-opus-5-5","capabilities":{"effort":{"supported":true,"low":{"supported":true},"medium":{"supported":true},"high":{"supported":true},"xhigh":{"supported":true},"max":{"supported":true}}}}"#)
        #expect(ThinkingLevels.anthropic(opus) == ThinkingLevels(values: ["low", "medium", "high", "xhigh", "max"], default: "medium"))
        let sonnet = json(#"{"id":"claude-sonnet-5-5","capabilities":{"effort":{"supported":true,"low":{"supported":true},"high":{"supported":true},"max":{"supported":false}}}}"#)
        #expect(ThinkingLevels.anthropic(sonnet) == ThinkingLevels(values: ["low", "high"], default: "high"))
        #expect(ThinkingLevels.anthropic(json(#"{"id":"claude-haiku-4-5","capabilities":{"effort":{"supported":false}}}"#)) == nil)
        #expect(ThinkingLevels.anthropic(json("not json")) == nil)
    }

    @Test func ollamaValuesAndDefaultsAsTheServiceReportsThem() {
        #expect(ThinkingLevels.ollama(json(#"{"thinking":{"values":["low","medium","high"],"default":"medium"},"capabilities":["thinking"]}"#))
                == ThinkingLevels(values: ["low", "medium", "high"], default: "medium"))
        let kimi = ThinkingLevels.ollama(json(#"{"thinking":{"values":[false,"low","high","max"],"default":"max"}}"#))
        #expect(kimi == ThinkingLevels(values: ["off", "low", "high", "max"], default: "max"))
        #expect(ThinkingLevels.ollama(json(#"{"capabilities":["completion","thinking"]}"#)) == ThinkingLevels(values: ["off", "on"], default: "on"))
        #expect(ThinkingLevels.ollama(json(#"{"capabilities":["completion"]}"#)) == nil)
        #expect(ThinkingLevels.ollama(json(#"{"thinking":{"values":["turbo",7],"default":"turbo"},"capabilities":["completion"]}"#)) == nil)
    }

    @Test func theWritersChoiceWhereOfferedElseTheNearestElseTheDefault() {
        let levels = ThinkingLevels(values: ["off", "low", "high", "max"], default: "max")
        #expect(levels.pick("high") == "high")
        #expect(levels.pick("off") == "off")
        #expect(levels.pick("low") == "low")
        #expect(levels.pick("medium") == "low")
        #expect(levels.pick("xhigh") == "high")
        #expect(ThinkingLevels(values: ["low", "high"], default: "high").pick("max") == "high")
        #expect(levels.pick("") == "max")
        #expect(levels.pick("on") == "max")
        #expect(ThinkingLevels(values: ["low", "medium", "high"], default: "medium").pick("off") == "medium")
        #expect(ThinkingLevels(values: ["off", "on"], default: "on").pick("low") == "on")
    }

    @Test func whereToAskForAModelsLevels() throws {
        #expect(ThinkingLevels.question(.anthropic, model: "claude-opus-5-5")?.path == "models/claude-opus-5-5")
        #expect(ThinkingLevels.question(.anthropic, model: "claude-opus-5-5")?.body == nil)
        let ollama = try #require(ThinkingLevels.question(.ollama, model: "gpt-oss:20b"))
        #expect(ollama.path == "api/show" && ollama.body?["model"] == "gpt-oss:20b")
        // Other services don't say: their models think as they do by default.
        #expect(ThinkingLevels.question(.openAI, model: "gpt-x") == nil)
    }
}

@Suite("Heading 1, 2 and 3 from the keyboard")
struct HeadingLevelTests {
    func applied(_ level: Int, _ text: String, at caret: Int) -> (String, Int) {
        let edit = MarkdownEditing.heading(level, text: text, selection: NSRange(location: caret, length: 0))
        return (edit.applied(to: text), edit.selection.location)
    }

    @Test func setsChangesAndRemovesALevel() {
        #expect(applied(2, "Intro\nTitle here\nMore", at: 8).0 == "Intro\n## Title here\nMore")
        #expect(applied(1, "### Title", at: 5).0 == "# Title")
        #expect(applied(3, "### Title", at: 5).0 == "Title")
        #expect(applied(1, "", at: 0).0 == "# ")
        // "#tag" is a tag, not a heading.
        #expect(applied(1, "#tag first", at: 2).0 == "# #tag first")
    }

    @Test func theCaretGoesToTheEndOfTheLine() {
        let (text, caret) = applied(2, "Intro\nTitle\nMore", at: 7)
        #expect(text == "Intro\n## Title\nMore")
        #expect(caret == ("Intro\n## Title" as NSString).length)
    }
}

/// Display maths is kept whole, as its TeX: a block of its own, not a paragraph with its
/// asterisks and underscores read as emphasis. (Typesetting it needs a TeX renderer.)
@Suite("Display maths is a block of its own")
struct MathBlockTests {
    @Test func dollarsOnTheirOwnLinesOrAroundOneLine() {
        #expect(MarkdownParser.blocks("Before\n\n$$\nE = mc^2\n\\int_a^b x_i * y_i\n$$\n\nAfter") == [
            .paragraph("Before"), .code(language: "math", text: "E = mc^2\n\\int_a^b x_i * y_i"), .paragraph("After"),
        ])
        #expect(MarkdownParser.blocks("$$ a_1 * b_2 $$") == [.code(language: "math", text: "a_1 * b_2")])
        #expect(MarkdownParser.blocks("```math\nx^2\n```") == [.code(language: "math", text: "x^2")])
    }

    @Test func moneyAndUnclosedDollarsStayText() {
        #expect(MarkdownParser.blocks("It cost $$ and then some") == [.paragraph("It cost $$ and then some")])
        #expect(MarkdownParser.blocks("$$\nnever closed") == [.paragraph("$$\nnever closed")])
        #expect(MarkdownParser.blocks("$5 and $6") == [.paragraph("$5 and $6")])
    }

    @Test func aMathBlockKeepsItsLineForTheSplitPreview() {
        let (blocks, lines) = MarkdownParser.blocksWithLines("One\n\n$$\nx\n$$\n\nTwo")
        #expect(blocks.count == 3 && lines == [0, 2, 6])
    }
}

import Foundation
import Testing
@testable import MarginKit

/// src/lib/text/stats.test.ts, ported.
@Suite("Statistics, as the Tauri app counts")
struct StatisticsTests {
    @Test func countsAnOrdinaryPassage() {
        let s = DocumentStatistics("# Title\n\nOne sentence here. Another one!\n\nA second paragraph?")
        #expect((s.words, s.sentences, s.paragraphs, s.readingMinutes) == (9, 3, 2, 1))
    }
    @Test func charactersWithAndWithoutSpacesIgnoringLineBreaks() {
        let s = DocumentStatistics("ab c\nd")
        #expect(s.characters == 5 && s.charactersNoSpaces == 4)
    }
    @Test func aParagraphWithoutAFullStopIsASentenceHeadingsAreNot() {
        #expect(DocumentStatistics("## Heading\n\nNo full stop at the end").sentences == 1)
    }
    @Test func listsAndQuotesAreProseCodeIsNot() {
        let s = DocumentStatistics("- First item.\n- Second item.\n\n> Quoted line.\n\n```\nnot. counted. here.\n```")
        #expect(s.sentences == 3 && s.paragraphs == 2)
    }
    @Test func decimalsEllipsesAndAbbreviationsDontSplit() {
        #expect(DocumentStatistics("It cost 3.50 dollars, e.g. a lot. Then Mr. Smith left…").sentences == 2)
    }
    @Test func emptyIsEmpty() {
        #expect(DocumentStatistics("  \n\n ") == DocumentStatistics(words: 0, characters: 0, charactersNoSpaces: 0, sentences: 0, paragraphs: 0, readingMinutes: 0))
    }
    @Test func anyScriptIncludingCJKPunctuation() {
        let ru = DocumentStatistics("Привет, мир. Как дела?\n\nВторой абзац")
        #expect(ru.sentences == 3 && ru.paragraphs == 2)
        let ja = DocumentStatistics("今日は晴れです。明日は雨ですか？")
        #expect(ja.sentences == 2 && ja.paragraphs == 1)
    }
    @Test func setextTitleIsAHeading() {
        let s = DocumentStatistics("My Title\n========\n\nBody text.")
        #expect(s.paragraphs == 1 && s.sentences == 1)
    }
    @Test func skipsFrontmatter() {
        let s = DocumentStatistics("---\ntitle: Draft\ntags: [a]\n---\n\nOnly this.")
        #expect(s.paragraphs == 1 && s.sentences == 1)
    }
    @Test func anEmojiIsOneCharacter() {
        #expect(DocumentStatistics("Hi 👋").characters == 4)
        #expect(DocumentStatistics("Hi 👋").charactersNoSpaces == 3)
    }
}

/// src/lib/text/wikilinks.test.ts, ported.
@Suite("Wikilinks and backlinks, as the Tauri app reads them")
struct WikilinkTests {
    @Test func extractsEveryLinkInOrder() {
        #expect(Wikilinks.names(in: "See [[Earth]] and [[Pool of tears]] and [[Earth]]") == ["Earth", "Pool of tears", "Earth"])
        #expect(Wikilinks.names(in: "[[open\nline]] and [[ok]]") == ["ok"])
    }
    @Test func resolvesIgnoringCaseAndExtension() {
        #expect(Wikilinks.resolve("earth", in: [("r/Earth.md", "Earth.md")]) == "r/Earth.md")
        #expect(Wikilinks.resolve("Earth.MD", in: [("x", "earth.txt")]) == "x")
        #expect(Wikilinks.resolve("Mars", in: [("x", "Earth.md")]) == nil)
    }
    @Test func ranksPrefixThenWordStartThenSubstring() {
        #expect(Wikilinks.suggestions("Ear", in: [("a", "2.1 Pool of tears.md"), ("b", "Earth.md")]).map(\.id) == ["b", "a"])
        #expect(Wikilinks.suggestions("ear", in: [("sub", "Bearing.md"), ("word", "Planet Earth.md"), ("prefix", "Earth.md")]).map(\.id) == ["prefix", "word", "sub"])
        #expect(Wikilinks.suggestions("earth", in: [("1", "Earth one.md"), ("2", "Earth two.md"), ("3", "Earth three.md")], excluding: "2").map(\.id) == ["1", "3"])
        #expect(Wikilinks.suggestions("earth", in: (0..<10).map { ("\($0)", "Earth \($0).md") }).count == 6)
        #expect(Wikilinks.suggestions("", in: [("a", "A.md"), ("b", "B.md")], excluding: "a").map(\.id) == ["b"])
    }
    @Test func backlinksByWikilinkOrEmbedLine() {
        let files: [(id: String, name: String, text: String)] = [
            ("earth", "Earth.md", "[[Earth]] self link"), ("a", "A.md", "see [[earth]]"), ("b", "B.md", "intro\n/Earth.md\nend"),
            ("c", "C.md", "path /Earth.md inline"), ("d", "D.md", "nothing here"),
        ]
        #expect(Wikilinks.backlinks(to: ("earth", "Earth.md"), in: files) == ["a", "b"])
        #expect(Wikilinks.backlinks(to: ("e", "Earth.md"), in: [("x", "X.md", "a\r\n  /earth.md  \r\nb")]) == ["x"])
    }
    /// The link under the caret (to open it), in UTF-16 offsets.
    @Test func linkAtAPosition() {
        let text = "See [[Earth]] now"
        #expect(Wikilinks.link(in: text, at: 7) == "Earth")
        #expect(Wikilinks.link(in: text, at: 4) == "Earth")
        #expect(Wikilinks.link(in: text, at: 2) == nil)
        // An open `[[` just before the caret: what's typed so far, for completion.
        let open = Wikilinks.openLink(in: "Go to [[Ea", at: 10)
        #expect(open?.start == 8 && open?.query == "Ea")
        #expect(Wikilinks.openLink(in: "Go to [[Ea]] x", at: 14) == nil)
    }
}

/// src/features/palette/paletteItems.ts: the prototype's scores, files newest first, commands,
/// text hits (three a document, thirty in all).
@Suite("The command palette's rows, as the Tauri app ranks them")
struct PaletteTests {
    let files: [PaletteSearch.File] = [
        .init(id: "Research/Earth.md", name: "Earth.md", folder: "Research", modified: 3),
        .init(id: "Welcome.md", name: "Welcome.md", folder: "", modified: 5),
        .init(id: "Drafts/Letter.md", name: "Letter.md", folder: "Drafts", modified: 1),
    ]
    let commands: [PaletteSearch.Command] = [
        .init(id: "newDocument", title: "New Document", group: "File", shortcut: "⌘N"),
        .init(id: "showPreview", title: "Show Preview", group: "View", shortcut: "⌘R"),
    ]

    @Test func scoresPrefixSubstringSubsequence() {
        #expect(PaletteSearch.score("ear", "Earth") == 4)
        #expect(PaletteSearch.score("art", "Earth") == 3)
        #expect(PaletteSearch.score("eth", "Earth") == 1)
        #expect(PaletteSearch.score("xyz", "Earth") == 0)
        #expect(PaletteSearch.score("", "Earth") == 1)
    }

    @Test func withoutAQueryRecentDocumentsThenCommands() {
        let rows = PaletteSearch.rows(query: "", files: files, texts: [:], commands: commands, documentsOnly: false)
        #expect(rows.map(\.label) == ["Welcome", "Earth", "Letter", "New Document", "Show Preview"])
        // Open Quickly: documents only.
        #expect(PaletteSearch.rows(query: "", files: files, texts: [:], commands: commands, documentsOnly: true).map(\.label) == ["Welcome", "Earth", "Letter"])
    }

    @Test func aQueryRanksAndFindsText() {
        let texts = ["Research/Earth.md": "The earth is round. Earth orbits.", "Welcome.md": "Hello"]
        let rows = PaletteSearch.rows(query: "ear", files: files, texts: texts, commands: commands, documentsOnly: false)
        #expect(rows.first?.label == "Earth")
        let hits = rows.filter { $0.kind == .text }
        #expect(hits.count == 2)
        #expect(hits.first?.target == "Research/Earth.md" && hits.first?.offset == 4)
        // Matching the folder counts a little.
        #expect(PaletteSearch.rows(query: "draf", files: files, texts: [:], commands: [], documentsOnly: true).map(\.label) == ["Letter"])
    }
}

/// src/stores/editorNav.ts: opening pushes the document left; Back and Forward walk the list.
@Suite("Back and Forward")
struct NavigationHistoryTests {
    @Test func backAndForwardWalkTheDocumentsOpened() {
        var history = NavigationHistory()
        history.opened("B", from: "A")
        history.opened("C", from: "B")
        #expect(history.canGoBack && !history.canGoForward)
        #expect(history.back(from: "C") == "B")
        #expect(history.back(from: "B") == "A")
        #expect(!history.canGoBack)
        #expect(history.forward(from: "A") == "B")
        // Opening something new drops what was ahead.
        history.opened("D", from: "B")
        #expect(!history.canGoForward)
        #expect(history.back(from: "D") == "B")
    }

    @Test func keepsFiftyAndForgetsGoneDocuments() {
        var history = NavigationHistory()
        for i in 0..<60 { history.opened("\(i + 1)", from: "\(i)") }
        #expect(history.backList.count == 50)
        history.forget { $0 == "59" || $0 == "58" }
        #expect(history.back(from: "60") == "57")
    }
}

/// src/features/speech/listen.test.ts, ported.
@Suite("Listen reads words, not Markdown")
struct SpeakableTests {
    @Test func readsTheWordsNotTheMarkdown() {
        #expect(Speakable.paragraphs("# Title\n\nSome **bold** and _italic_ text with a [link](https://x.y) and `code`.\n\n- item one\n- [ ] task\n\n![a picture](p.png)")
            == ["Title", "Some bold and italic text with a link and code.", "item one", "task", "a picture"])
    }
    @Test func skipsBlocksReadsTablesSkipsTagLines() {
        let doc = "Intro.\n\n/margin.png\n/Earth.md\n\n| Chapter | Words |\n|---|--:|\n| 1 | 2,183 |\n\nA #draft about #work.\n\n#guide #notes"
        #expect(Speakable.paragraphs(doc) == ["Intro.", "Chapter, Words", "1, 2,183", "A draft about work."])
    }
    @Test func wikilinksByTheirShownName() {
        #expect(Speakable.paragraphs("See [[Earth]] and [[Research/Mars|the red planet]].") == ["See Earth and the red planet."])
    }
    @Test func underscoresInWordsAndSpacedStarsAreNotEmphasis() {
        #expect(Speakable.paragraphs("Use snake_case_name and 2 * 3 * 4 here, but _this_ is *emphasis*.") == ["Use snake_case_name and 2 * 3 * 4 here, but this is emphasis."])
    }
    @Test func skipsCodeRulesAndEmptyLines() {
        #expect(Speakable.paragraphs("Before.\n\n```js\nconst x = 1;\n```\n\n---\n\nAfter.") == ["Before.", "After."])
        #expect(Speakable.paragraphs("```\ncode\n```").isEmpty)
    }
}

import Foundation
import Testing
@testable import MarginKit

@Suite("Words, reading time, excerpts — as the Tauri app counts them")
struct TextStatsTests {
    @Test func countsWordsInAnyScript() {
        #expect(TextStats.words("It’s a well-known fact.") == 4)
        #expect(TextStats.words("# Heading\n\n- one *two*") == 3)
        #expect(TextStats.words("日本語") == 3)
        #expect(TextStats.words("Привет мир") == 2)
        #expect(TextStats.words("") == 0)
    }

    @Test func readingTimeIsAtLeastAMinute() {
        #expect(TextStats.readingMinutes(words: 0) == 1)
        #expect(TextStats.readingMinutes(words: 220) == 1)
        #expect(TextStats.readingMinutes(words: 221) == 2)
        #expect(TextStats.label(words: 288) == "288 words · 2 min read")
        #expect(TextStats.label(words: 1) == "1 word · 1 min read")
        #expect(TextStats.label(words: 120, goal: 500) == "120 of 500 words · 24%")
        #expect(TextStats.label(words: 900, goal: 500) == "900 of 500 words · 100%")
        #expect(TextStats.label(words: 12, goal: 0) == "12 words · 1 min read")
    }

    @Test func excerptsSkipHeadingsTagsCodeAndMarkup() {
        let text = "# Title\n\n```\ncode\n```\nSome **bold** and [a link](x.md).\n#draft #guide\n- [ ] a task"
        #expect(TextStats.excerpt(text, name: "a.md") == "Some bold and a link. a task")
        #expect(TextStats.excerpt("a,b,c\n1,2,3", name: "t.csv") == "a · b · c")
    }
}

@Suite("Hashtags")
struct HashtagTests {
    @Test func findsTagsButNotHeadingsCodeOrLinks() {
        let text = "# Heading\nWrite #Draft and #guide-2.\n`#notatag` (#paren) https://x.y/#anchor [s](#section) #draft"
        #expect(Hashtags.extract(text) == ["draft", "guide-2", "paren"])
    }
}

@Suite("Search")
struct SearchTests {
    @Test func everyWordMustMatchIgnoringCaseAndAccents() {
        #expect(LibrarySearch.matches("cafe RABBIT", name: "Notes.md", text: "A café and a rabbit."))
        #expect(!LibrarySearch.matches("cafe dog", name: "Notes.md", text: "A café and a rabbit."))
        #expect(LibrarySearch.matches("notes", name: "Notes.md", text: ""))
        let node = Node(id: "a.md", kind: .file, name: "a.md", parent: "", modifiedMs: 0, createdMs: 0, size: 0)
        let hits = LibrarySearch.search("rabbit", in: [(node, "first line\nThe White Rabbit ran.")])
        #expect(hits == [SearchHit(id: "a.md", title: "a", snippet: "The White Rabbit ran.")])
    }
}

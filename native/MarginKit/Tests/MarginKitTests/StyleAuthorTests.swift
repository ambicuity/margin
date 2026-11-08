import Foundation
import Testing
@testable import MarginKit

@Suite("Style check, as the Tauri app marks")
struct StyleTests {
    @Test func theRuleListsAreTheTauriAppsOwn() throws {
        for suffix in ["", ".de", ".es", ".fr", ".it"] {
            let ours = try Data(contentsOf: try #require(MarginKitResources.bundle.url(forResource: "rules\(suffix)", withExtension: "json", subdirectory: "Rules")))
            let theirs = try Data(contentsOf: repoRoot.appendingPathComponent("src/lib/style/rules\(suffix).json"))
            #expect(ours == theirs, "rules\(suffix).json is a copy of src/lib/style/rules\(suffix).json")
        }
    }

    func kinds(_ text: String, custom: [String] = []) -> [String] {
        StyleCheck.issues(in: text, rules: .forLanguage("en"), custom: custom).map { "\($0.kind.rawValue):\($0.word)" }
    }

    @Test func fillersClichesAndRepeats() {
        #expect(kinds("It is really very good.").contains("filler:really"))
        #expect(kinds("At the end of the day it works.").contains("cliche:At the end of the day"))
        #expect(kinds("the the cat").contains("repeat:the"))
        #expect(kinds("Margin writes. Margin reads.").contains("repeat:Margin"))
        #expect(!kinds("Margin writes.\n\nMargin reads.").contains("repeat:Margin"), "a new paragraph starts afresh")
        #expect(!kinds("`really` in code\n```\nvery\n```").contains { $0.hasPrefix("filler") }, "code is not prose")
        #expect(kinds("Don’t just do it.").contains("filler:just"))
    }

    @Test func customWordsRegexAndExceptions() {
        #expect(kinds("I utilize tools.", custom: ["utilize"]).contains("custom:utilize"))
        #expect(kinds("Version 1.2.3 out.", custom: ["/\\d+\\.\\d+\\.\\d+/"]).contains("custom:1.2.3"))
        #expect(!kinds("It is really good.", custom: ["-really good"]).contains("filler:really"), "an exception silences what it covers")
        #expect(CustomPatterns.hasNestedRepeat("(a+)+") && !CustomPatterns.hasNestedRepeat("(ab)+c*"))
        #expect(kinds("aaaa", custom: ["/(a+)+$/"]).isEmpty, "an unsafe pattern is refused")
    }

    @Test func languagePicksTheLists() {
        #expect(StyleCheck.language(of: "Das ist eigentlich ein sehr guter Text, den wir hier schreiben.") == "de")
        #expect(StyleCheck.language(of: "This is plainly English text written here.") == "en")
    }

    @Test func partsOfSpeech() {
        let text = "The quick fox runs slowly and sleeps."
        let found = PartOfSpeech.ranges(in: text, kinds: Set(PartOfSpeech.allCases)).map { ((text as NSString).substring(with: $0.0), $0.1) }
        #expect(found.contains { $0 == ("quick", .adjective) })
        #expect(found.contains { $0 == ("fox", .noun) })
        #expect(found.contains { $0 == ("runs", .verb) })
        #expect(found.contains { $0 == ("slowly", .adverb) })
        #expect(found.contains { $0 == ("and", .conjunction) })
        #expect(PartOfSpeech.ranges(in: text, kinds: [.noun]).allSatisfy { $0.1 == .noun })
    }
}

@Suite("Authorship, shared with the Tauri app")
struct AuthorshipTests {
    @Test func theHashIsTheTauriAppsOverUTF16() {
        // Values from the Tauri app's textHash (src/lib/authors/spans.ts), run in Node.
        #expect(Authorship.hash("Hello") == "5:f55c314b")
        #expect(Authorship.hash("") == "0:811c9dc5")
        #expect(Authorship.hash("😀 café\nline") == "12:18ace23b")
    }

    @Test func pastedTypedAndAITextAreMarked() {
        var spans: [AuthorSpan] = []
        // "Hello" + pasted " A quote." at 5 → Reference; typing at the end stays Human.
        spans = Authorship.edit(spans, range: NSRange(location: 5, length: 0), inserted: 9, author: .reference, newLength: 14)
        spans = Authorship.edit(spans, range: NSRange(location: 14, length: 0), inserted: 10, author: .human, newLength: 24)
        #expect(spans == [AuthorSpan(from: 5, to: 14, author: .reference)])
        // Typing before a mark moves it; typing inside it splits it.
        spans = Authorship.edit(spans, range: NSRange(location: 0, length: 0), inserted: 3, author: .human, newLength: 27)
        #expect(spans == [AuthorSpan(from: 8, to: 17, author: .reference)])
        spans = Authorship.edit(spans, range: NSRange(location: 10, length: 0), inserted: 2, author: .human, newLength: 29)
        #expect(spans == [AuthorSpan(from: 8, to: 10, author: .reference), AuthorSpan(from: 12, to: 19, author: .reference)])
        // Deleting a marked stretch removes its mark; AI text is marked AI.
        spans = Authorship.edit(spans, range: NSRange(location: 8, length: 11), inserted: 0, author: .human, newLength: 18)
        #expect(spans.isEmpty)
        spans = Authorship.edit(spans, range: NSRange(location: 2, length: 3), inserted: 6, author: .ai, newLength: 21)
        #expect(spans == [AuthorSpan(from: 2, to: 8, author: .ai)])
        #expect(Authorship.mark(spans, from: 0, to: 21, author: .human, length: 21).isEmpty)
    }

    @Test func sidecarsAreReadOnlyForTheTextTheyDescribeAndFollowRenames() throws {
        let s = try Scratch()
        try s.file("a.md", "Hello world")
        try s.library.writeAuthors([AuthorSpan(from: 6, to: 11, author: .ai)], of: "a.md", text: "Hello world")
        #expect(s.exists(".margin/authors/a.md.json"))
        #expect(s.library.authors(of: "a.md", text: "Hello world") == [AuthorSpan(from: 6, to: 11, author: .ai)])
        #expect(s.library.authors(of: "a.md", text: "Hello there").isEmpty, "another app changed the text: marks dropped, not misplaced")
        try s.library.rename("a.md", to: "b.md")
        #expect(s.library.authors(of: "b.md", text: "Hello world").count == 1)
        // The Tauri app's own sidecar (JSON.stringify of its AuthorsFile) reads the same.
        try s.file(".margin/authors/c.md.json", #"{"version":1,"hash":"5:f55c314b","spans":[{"from":0,"to":5,"author":"reference"}]}"#)
        #expect(s.library.authors(of: "c.md", text: "Hello") == [AuthorSpan(from: 0, to: 5, author: .reference)])
    }
}

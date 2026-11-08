import Testing
@testable import MarginKit

/// The Tauri app's own cases (src/lib/search/query.test.ts), so smart folders agree.
@Suite("The search language (smart folders), as the Tauri app reads it")
struct SearchQueryTests {
    static let docs = [
        SearchDocument(name: "Trip to Rome.md", text: "We flew to Rome in May. The pasta was great.\n- [ ] book hotel\n- [x] pack", tags: ["travel"]),
        SearchDocument(name: "Novel draft.md", text: "Chapter one. The detective walked into the rain, thinking about the case.", tags: ["draft", "fiction"]),
        SearchDocument(name: "Groceries.md", text: "Milk, eggs, pasta.\n- [x] milk", tags: []),
        SearchDocument(name: "Meeting notes.md", text: "Discussed the budget and the hiring plan with Rome office.", tags: ["work"]),
    ]

    func names(_ query: String) -> [String] {
        let q = SearchQuery(query)
        return Self.docs.filter(q.matches).map(\.name)
    }

    @Test func emptyMatchesEverything() { #expect(names("  ").count == 4) }

    @Test func wordsMustAllAppearIgnoringCase() {
        #expect(names("pasta rome") == ["Trip to Rome.md"])
        #expect(names("NOVEL") == ["Novel draft.md"])
    }

    @Test func exactPhrases() {
        #expect(names("\"the pasta was\"") == ["Trip to Rome.md"])
        #expect(names("\"pasta was the\"") == [])
    }

    @Test func exclusions() {
        #expect(names("pasta -rome") == ["Groceries.md"])
        #expect(names("rome -\"rome office\"") == ["Trip to Rome.md"])
        #expect(names("rome -#travel") == ["Meeting notes.md"])
    }

    @Test func orBetweenWords() {
        #expect(names("detective OR budget") == ["Novel draft.md", "Meeting notes.md"])
        #expect(names("pasta milk OR hotel") == ["Trip to Rome.md", "Groceries.md"])
    }

    @Test func nameOnly() {
        #expect(names("name:rome") == ["Trip to Rome.md"])
        #expect(names("name:\"meeting notes\"") == ["Meeting notes.md"])
    }

    @Test func wholeTags() {
        #expect(names("#draft") == ["Novel draft.md"])
        #expect(names("#dra") == [])
    }

    @Test func near() {
        #expect(names("NEAR(detective, rain)") == ["Novel draft.md"])
        #expect(names("NEAR(detective, case, 3)") == [])
        #expect(names("NEAR(detective, case, 8)") == ["Novel draft.md"])
        #expect(names("near(budget, hiring)") == ["Meeting notes.md"])
        #expect(!SearchQuery("NEAR(rome, rome)").matches(SearchDocument(name: "a.md", text: "Rome only once", tags: [])))
        #expect(SearchQuery("NEAR(rome, rome, 3)").matches(SearchDocument(name: "a.md", text: "Rome and Rome", tags: [])))
    }

    @Test func tasks() {
        #expect(names("[ ]") == ["Trip to Rome.md"])
        #expect(names("[x]") == ["Trip to Rome.md", "Groceries.md"])
        #expect(names("[x] -[ ]") == ["Groceries.md"])
    }

    @Test func brokenSyntaxDegradesToWords() {
        #expect(names("\"pasta") == ["Trip to Rome.md", "Groceries.md"])
        #expect(names("NEAR(detective") == ["Novel draft.md"])
        #expect(names("OR").count == 4)
        #expect(names("-").count == 4)
        #expect(SearchQuery("\"\"").isEmpty)
        #expect(names("\"\" pasta") == ["Trip to Rome.md", "Groceries.md"])
        #expect(!SearchQuery("pasta -rome").isEmpty && SearchQuery("").isEmpty)
    }
}

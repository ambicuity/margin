import Foundation
import Testing
@testable import MarginKit

/// src/stores/editor.test.ts (the tab cases), ported: the Tauri app's tab rules.
@Suite("Tabs, as the Tauri app keeps them")
struct TabListTests {
    @Test func openingADocumentReplacesTheActiveTab() {
        var tabs = TabList()
        tabs.opened("Welcome.md", from: nil)
        #expect(tabs.ids == ["Welcome.md"])
        tabs.opened("Earth.md", from: "Welcome.md")
        #expect(tabs.ids == ["Earth.md"])
    }

    @Test func openInTabAddsBesideTheActiveOneAndOpeningItAgainChangesNothing() {
        var tabs = TabList()
        tabs.opened("Earth.md", from: nil)
        tabs.openInTab("Rabbit.md", after: "Earth.md")
        tabs.opened("Rabbit.md", from: "Earth.md")
        #expect(tabs.ids == ["Earth.md", "Rabbit.md"])
        tabs.opened("Earth.md", from: "Rabbit.md")
        #expect(tabs.ids == ["Earth.md", "Rabbit.md"])
        // A third goes right after the active tab, not at the end.
        tabs.openInTab("Mars.md", after: "Earth.md")
        #expect(tabs.ids == ["Earth.md", "Mars.md", "Rabbit.md"])
    }

    @Test func openingWithNoActiveTabAppends() {
        var tabs = TabList()
        tabs.opened("A.md", from: nil)
        tabs.opened("B.md", from: nil)
        #expect(tabs.ids == ["A.md", "B.md"])
    }

    @Test func closingTheLastTabDoesNothing() {
        var tabs = TabList()
        tabs.opened("Welcome.md", from: nil)
        do { let result = tabs.close("Welcome.md", active: "Welcome.md"); #expect(result == nil) }
        #expect(tabs.ids == ["Welcome.md"])
    }

    @Test func closingTheActiveTabActivatesItsNeighbour() {
        var tabs = TabList()
        tabs.opened("Welcome.md", from: nil)
        tabs.openInTab("Earth.md", after: "Welcome.md")
        tabs.openInTab("Rabbit.md", after: "Earth.md")
        #expect(tabs.ids == ["Welcome.md", "Earth.md", "Rabbit.md"])
        do { let result = tabs.close("Rabbit.md", active: "Rabbit.md"); #expect(result == "Earth.md") }
        #expect(tabs.ids == ["Welcome.md", "Earth.md"])
        // The tab that takes a closed middle tab's place is the next one.
        tabs.openInTab("Mars.md", after: "Welcome.md")
        do { let result = tabs.close("Welcome.md", active: "Welcome.md"); #expect(result == "Mars.md") }
    }

    @Test func closingAnotherTabKeepsTheActiveOne() {
        var tabs = TabList()
        tabs.opened("A.md", from: nil)
        tabs.openInTab("B.md", after: "A.md")
        do { let result = tabs.close("B.md", active: "A.md"); #expect(result == nil) }
        #expect(tabs.ids == ["A.md"])
        do { let result = tabs.close("Nowhere.md", active: "A.md"); #expect(result == nil) }
    }

    @Test func cyclingWrapsAround() {
        var tabs = TabList()
        tabs.opened("A.md", from: nil)
        #expect(tabs.cycled(from: "A.md", by: 1) == nil)
        tabs.openInTab("B.md", after: "A.md")
        #expect(tabs.cycled(from: "B.md", by: 1) == "A.md")
        #expect(tabs.cycled(from: "A.md", by: -1) == "B.md")
    }

    @Test func forgetsDocumentsThatAreGone() {
        var tabs = TabList()
        tabs.opened("A.md", from: nil)
        tabs.openInTab("B.md", after: "A.md")
        tabs.forget { $0 == "B.md" }
        #expect(tabs.ids == ["A.md"])
    }
}

/// src/editor/extensions/sectionFolding.ts, ported: which text a folded heading hides.
@Suite("Section folding")
struct FoldingTests {
    static let text = "Intro\n\n# One\nalpha\nbeta\n\n## Sub\ngamma\n\n# Two\ndelta\n\n# Empty\n"
    //                 0      7     13     19    25 26      33      40 41     47      54 55

    func at(_ needle: String) -> Int { (Self.text as NSString).range(of: needle).location }

    @Test func foldsTheSectionTheCaretIsInAndHidesItsLines() {
        var folds = Folds()
        do { let result = folds.fold(at: at("beta"), in: Self.text); #expect(result) }
        let hidden = folds.hidden(in: Self.text)
        #expect(hidden.count == 1)
        // Everything under "# One" up to "# Two", but for the blank line before it.
        #expect((Self.text as NSString).substring(with: hidden[0].range) == "alpha\nbeta\n\n## Sub\ngamma\n")
        #expect(hidden[0].lines == 5)
        #expect(hidden[0].heading == at("# One"))
        #expect(hidden[0].headingEnd == at("# One") + 5)
        // Folding it again changes nothing.
        do { let result = folds.fold(at: at("# One"), in: Self.text); #expect(!result) }
    }

    @Test func aCaretInASubsectionFoldsTheSubsection() {
        var folds = Folds()
        do { let result = folds.fold(at: at("gamma"), in: Self.text); #expect(result) }
        #expect((Self.text as NSString).substring(with: folds.hidden(in: Self.text)[0].range) == "gamma\n")
    }

    @Test func nothingFoldsAboveTheFirstHeadingOrUnderAnEmptyOne() {
        var folds = Folds()
        do { let result = folds.fold(at: 2, in: Self.text); #expect(!result) }
        do { let result = folds.fold(at: at("# Empty") + 3, in: Self.text); #expect(!result) }
        #expect(folds.isEmpty)
    }

    @Test func unfoldOpensTheFoldedSectionTheCaretIsOn() {
        var folds = Folds()
        _ = folds.fold(at: at("alpha"), in: Self.text)
        do { let result = folds.unfold(at: at("delta"), in: Self.text); #expect(!result) }
        do { let result = folds.unfold(at: at("# One") + 2, in: Self.text); #expect(result) }
        #expect(folds.isEmpty)
    }

    @Test func foldAllFoldsEveryTopLevelSectionAndUnfoldAllOpensThem() {
        var folds = Folds()
        do { let result = folds.foldAll(in: Self.text); #expect(result) }
        // "## Sub" folds with its parent; "# Empty" has nothing to fold.
        #expect(folds.hidden(in: Self.text).map(\.heading) == [at("# One"), at("# Two")])
        do { let result = folds.foldAll(in: Self.text); #expect(!result) }
        do { let result = folds.unfoldAll(); #expect(result) }
        do { let result = folds.unfoldAll(); #expect(!result) }
    }

    @Test func aCaretInsideAFoldIsParkedOnItsHeading() {
        var folds = Folds()
        _ = folds.fold(at: at("# One"), in: Self.text)
        #expect(folds.parked(at("beta"), in: Self.text) == at("# One") + 5)
        #expect(folds.parked(at("delta"), in: Self.text) == at("delta"))
        #expect(folds.parked(2, in: Self.text) == 2)
    }

    @Test func arrowKeysStepOverAFold() {
        var folds = Folds()
        _ = folds.fold(at: at("# One"), in: Self.text)
        let headingEnd = at("# One") + 5
        let fold = folds.hidden(in: Self.text)[0]
        // → from the heading's end lands after the hidden lines; ← or ↑ from below lands on the heading.
        #expect(folds.stepped(from: headingEnd, to: headingEnd + 1, in: Self.text) == NSMaxRange(fold.range))
        #expect(folds.stepped(from: NSMaxRange(fold.range), to: NSMaxRange(fold.range) - 1, in: Self.text) == headingEnd)
        #expect(folds.stepped(from: at("delta"), to: at("gamma"), in: Self.text) == headingEnd)
        // Outside a fold nothing changes.
        #expect(folds.stepped(from: 0, to: 3, in: Self.text) == 3)
    }

    @Test func aFoldReachingTheEndOfTheTextHasNowhereAfterIt() {
        let text = "# Only\nlast line"
        var folds = Folds()
        do { let result = folds.fold(at: 0, in: text); #expect(result) }
        #expect(folds.hidden(in: text)[0].lines == 1)
        #expect(folds.parked(16, in: text) == 6)
        #expect(folds.stepped(from: 6, to: 7, in: text) == 6)
    }

    @Test func aSelectionReachingIntoAFoldOpensIt() {
        var folds = Folds()
        _ = folds.foldAll(in: Self.text)
        do { let result = folds.unfold(touching: NSRange(location: 0, length: 4), in: Self.text); #expect(!result) }
        do { let result = folds.unfold(touching: NSRange(location: at("gamma"), length: 3), in: Self.text); #expect(result) }
        #expect(folds.hidden(in: Self.text).map(\.heading) == [at("# Two")])
        // A selection over the whole fold (Select All) doesn't open it.
        do { let result = folds.unfold(touching: NSRange(location: 0, length: (Self.text as NSString).length), in: Self.text); #expect(!result) }
    }

    @Test func foldsFollowTheTextAsItChanges() {
        var folds = Folds()
        _ = folds.fold(at: at("# Two"), in: Self.text)
        // Typing above moves the fold with its heading.
        var text = "New. " + Self.text
        folds.edited(range: NSRange(location: 0, length: 0), replacement: "New. ", in: text)
        #expect(folds.hidden(in: text).map(\.heading) == [at("# Two") + 5])
        // Typing in the heading itself keeps it folded.
        let end = at("# Two") + 5 + 5
        text = (text as NSString).replacingCharacters(in: NSRange(location: end, length: 0), with: "!")
        folds.edited(range: NSRange(location: end, length: 0), replacement: "!", in: text)
        #expect(folds.hidden(in: text).count == 1)
        // Return at the end of a folded heading opens it (the new line would be hidden otherwise).
        text = (text as NSString).replacingCharacters(in: NSRange(location: end + 1, length: 0), with: "\n")
        folds.edited(range: NSRange(location: end + 1, length: 0), replacement: "\n", in: text)
        #expect(folds.isEmpty)
    }

    @Test func aFoldWhoseHeadingIsGoneIsForgotten() {
        var folds = Folds()
        _ = folds.fold(at: at("# Two"), in: Self.text)
        let text = (Self.text as NSString).replacingCharacters(in: NSRange(location: at("# Two"), length: 2), with: "")
        folds.edited(range: NSRange(location: at("# Two"), length: 2), replacement: "", in: text)
        #expect(folds.isEmpty)
    }

    @Test func aFoldButtonBelongsBesideHeadingsWithSomethingUnderThem() {
        #expect(Folds.foldableHeading(at: at("# One") + 3, in: Self.text) == at("# One"))
        #expect(Folds.foldableHeading(at: at("## Sub"), in: Self.text) == at("## Sub"))
        #expect(Folds.foldableHeading(at: at("alpha"), in: Self.text) == nil)
        #expect(Folds.foldableHeading(at: at("# Empty") + 1, in: Self.text) == nil)
        #expect(Folds.foldableHeading(at: 9_999, in: Self.text) == nil)
    }

    @Test func toggleFoldsAndUnfoldsAHeading() {
        var folds = Folds()
        folds.toggle(heading: at("# One"), in: Self.text)
        #expect(folds.hidden(in: Self.text).count == 1)
        folds.toggle(heading: at("# One"), in: Self.text)
        #expect(folds.isEmpty)
    }
}

import Foundation
import Testing
@testable import MarginKit

/// src/lib/text/snippets.test.ts, ported.
@Suite("Snippets, as the Tauri app expands them")
struct SnippetTests {
    @Test func cleaningKeepsOneWordAbbreviationsUniqueCapped() {
        let cleaned = Snippet.clean([
            .init(abbr: " sig ", text: "Best, Ritesh"), .init(abbr: "sig", text: "duplicate loses"), .init(abbr: "two words", text: "x"),
            .init(abbr: "empty", text: ""), .init(abbr: String(repeating: "a", count: 33), text: "too long"), .init(abbr: ";addr", text: "Main Street 1"),
        ])
        #expect(cleaned == [.init(abbr: "sig", text: "Best, Ritesh"), .init(abbr: ";addr", text: "Main Street 1")])
        #expect(Snippet.clean((0..<300).map { .init(abbr: "s\($0)", text: "x") }).count == Snippet.maxCount)
    }

    @Test func placeholdersDateTimeAndCursor() {
        let now = Calendar(identifier: .gregorian).date(from: DateComponents(year: 2026, month: 11, day: 7, hour: 9, minute: 5))!
        let en = Locale(identifier: "en_US"), de = Locale(identifier: "de_DE")
        let dated = Snippet.expand("Dated {date}.", now: now, locale: en)
        #expect(dated.text == "Dated November 7, 2026." && dated.cursor == 23)
        #expect(Snippet.expand("At {time}", now: now, locale: en).text == "At 9:05 AM")
        let dear = Snippet.expand("Dear {cursor},\n\nBest", now: now, locale: en)
        #expect(dear.text == "Dear ,\n\nBest" && dear.cursor == 5)
        #expect(Snippet.expand("{date}", now: now, locale: de).text == "7. November 2026")
    }

    @Test func expandsOnlyWhereTheAbbreviationStartsAWord() {
        let list: [Snippet] = [.init(abbr: "sig", text: "S"), .init(abbr: ";d", text: "D"), .init(abbr: "brb", text: "B")]
        #expect(Snippet.before("Thanks sig", at: 10, in: list)?.abbr == "sig")
        #expect(Snippet.before("sig", at: 3, in: list)?.abbr == "sig")
        #expect(Snippet.before("design", at: 6, in: list) == nil)
        #expect(Snippet.before("(;d", at: 3, in: list)?.abbr == ";d")
        #expect(Snippet.before("sig more", at: 3, in: list)?.abbr == "sig")
        #expect(Snippet.before("nothing", at: 7, in: list) == nil)
    }

    /// Tab after an abbreviation: the edit the editor makes.
    @Test func tabExpandsAtTheCaret() {
        let list: [Snippet] = [.init(abbr: "sig", text: "Best,\n{cursor}Ritesh")]
        let edit = Snippet.expansion(in: "Thanks\nsig", caret: 10, snippets: list, now: .now, locale: .current)
        #expect(edit == TextEdit(range: NSRange(location: 7, length: 3), replacement: "Best,\nRitesh", selection: NSRange(location: 13, length: 0)))
        #expect(Snippet.expansion(in: "design", caret: 6, snippets: list, now: .now, locale: .current) == nil)
    }
}

/// src/lib/markdown/pipeTable.test.ts and src/editor/extensions/tableEditing.test.ts, ported.
@Suite("Smart tables, as the Tauri app edits them")
struct TableTests {
    let doc = "Intro.\n\n| Name | Words |\n|:--|--:|\n| Alice | 2,183 |\n| Bob | 9 |\n\nAfter."
    var lines: [String] { doc.components(separatedBy: "\n") }

    @Test func findsTheTableAroundALine() {
        #expect(PipeTable.find(lines, at: 4) == 2...5)
        #expect(PipeTable.find(lines, at: 0) == nil)
        #expect(PipeTable.find(["a | b", "not a table"], at: 0) == nil)
    }
    @Test func formatsKeepingAlignment() {
        #expect(PipeTable.format(Array(lines[2...5])) == ["| Name  | Words |", "| :---- | ----: |", "| Alice | 2,183 |", "| Bob   |     9 |"])
        #expect(PipeTable.format(["| a | b |", "|---|---|", "| x \\| y |"]) == ["| a      | b   |", "| ------ | --- |", "| x \\| y |     |"])
        #expect(PipeTable.format(["|a|", "|:-:|", "|long text|"]) == ["|     a     |", "| :-------: |", "| long text |"])
    }
    @Test func cellPositions() {
        #expect(PipeTable.cells("| Alice | 2,183 |") == [2..<7, 10..<15])
        #expect(PipeTable.cells("|  |  |") == [2..<2, 5..<5])
        #expect(PipeTable.cells("a | bb") == [0..<1, 4..<6])
        #expect(PipeTable.find(["a | b", "--|--", "1 | 2"], at: 2) == 0...2)
        #expect(PipeTable.format(["a | b", "--|--", "1 | 2"]) == ["| a   | b   |", "| --- | --- |", "| 1   | 2   |"])
        let line = "| a | b \\|"
        #expect(PipeTable.cells(line).map { String(Array(line.utf16)[$0].map { Character(UnicodeScalar($0)!) }) } == ["a", "b \\|"])
    }

    let table = "| Name | Words |\n|---|---|\n| Alice | 2,183 |"
    func at(_ needle: String, in text: String) -> Int { (text as NSString).range(of: needle).location }
    func applied(_ edit: TextEdit, to text: String) -> (String, String) {
        let out = (text as NSString).replacingCharacters(in: edit.range, with: edit.replacement)
        return (out, (out as NSString).substring(with: edit.selection))
    }

    @Test func tabAlignsAndSelectsTheNextCell() throws {
        let edit = try #require(TableEditing.tab(table, selection: NSRange(location: at("Name", in: table), length: 0), forward: true))
        let (text, selected) = applied(edit, to: table)
        #expect(text == "| Name  | Words |\n| ----- | ----- |\n| Alice | 2,183 |")
        #expect(selected == "Words")
        let next = try #require(TableEditing.tab(text, selection: edit.selection, forward: true))
        #expect(applied(next, to: text).1 == "Alice")
    }
    @Test func shiftTabGoesBackAndStaysInTheFirstCell() throws {
        var text = table
        var selection = NSRange(location: at("2,183", in: table), length: 0)
        var picks: [String] = []
        for _ in 0..<4 {
            let edit = try #require(TableEditing.tab(text, selection: selection, forward: false))
            (text, _) = applied(edit, to: text)
            selection = edit.selection
            picks.append((text as NSString).substring(with: selection))
        }
        #expect(picks == ["Alice", "Words", "Name", "Name"])
    }
    @Test func tabInTheLastCellAddsARow() throws {
        let edit = try #require(TableEditing.tab(table, selection: NSRange(location: at("2,183", in: table) + 2, length: 0), forward: true))
        let text = applied(edit, to: table).0
        let rows = text.components(separatedBy: "\n")
        #expect(rows.count == 4 && rows[3] == "|       |       |")
        #expect(edit.selection.location == (text as NSString).length - rows[3].count + 2)
    }
    @Test func returnAddsARowAndLeavesFromAnEmptyLastRow() throws {
        let first = try #require(TableEditing.enter(table, selection: NSRange(location: (table as NSString).length, length: 0)))
        let text = applied(first, to: table).0
        #expect(text.components(separatedBy: "\n").count == 4)
        let second = try #require(TableEditing.enter(text, selection: first.selection))
        let left = applied(second, to: text).0
        #expect(left == "| Name  | Words |\n| ----- | ----- |\n| Alice | 2,183 |\n")
        #expect(second.selection.location == (left as NSString).length)
    }
    @Test func outsideATableNothing() {
        #expect(TableEditing.tab("Plain text", selection: NSRange(location: 3, length: 0), forward: true) == nil)
        #expect(TableEditing.enter("Plain text", selection: NSRange(location: 3, length: 0)) == nil)
    }
    @Test func formatTableKeepsTheCaretInItsCell() throws {
        let edit = try #require(TableEditing.format(table, selection: NSRange(location: at("Alice", in: table) + 1, length: 0)))
        let text = applied(edit, to: table).0
        #expect(text.hasPrefix("| Name  | Words |"))
        #expect((text as NSString).substring(with: NSRange(location: edit.selection.location - 1, length: 2)) == "Al")
    }
    /// The Tauri app's `insertBlock`: after the caret's line, a blank line first; the caret after it.
    @Test func insertTableAndDivider() {
        let edit = TableEditing.insertBlock(TableEditing.newTable, in: "Text", selection: NSRange(location: 2, length: 0))
        let text = applied(edit, to: "Text").0
        #expect(text == "Text\n\n| Column | Column |\n|---|---|\n| Cell | Cell |")
        #expect(edit.selection.location == (text as NSString).length)
        #expect(applied(TableEditing.insertBlock("---", in: "", selection: NSRange(location: 0, length: 0)), to: "").0 == "---")
    }
}

/// src/lib/markdown/tableFormulas.test.ts, ported.
@Suite("Table formulas")
struct FormulaTests {
    @Test func aggregatesOverTheCellsAbove() {
        let column = ["2,183", "2,091", "1,654"]
        #expect(TableFormulas.evaluate("=SUM(above)", column) == "5,928")
        #expect(TableFormulas.evaluate("=average(above)", column) == "1,976")
        #expect(TableFormulas.evaluate("=COUNT(above)", column + ["n/a"]) == "3")
        #expect(TableFormulas.evaluate("=MIN(above)", column) == "1,654")
        #expect(TableFormulas.evaluate("= MAX( above )", column) == "2,183")
    }
    @Test func keepsTheInputsStyle() {
        #expect(TableFormulas.evaluate("=SUM(above)", ["$1,200.50", "$99.5"]) == "$1,300.00")
        #expect(TableFormulas.evaluate("=AVERAGE(above)", ["10%", "15%"]) == "12.5%")
        #expect(TableFormulas.evaluate("=SUM(above)", ["0.1", "0.2"]) == "0.3")
        #expect(TableFormulas.evaluate("=SUM(above)", ["-5", "3"]) == "-2")
    }
    @Test func emptyRangesAndOthers() {
        #expect(TableFormulas.evaluate("=AVERAGE(above)", ["x"]) == "–")
        #expect(TableFormulas.evaluate("=SUM(above)", []) == "0")
        #expect(TableFormulas.evaluate("=MEDIAN(above)", ["1"]) == nil)
        #expect(TableFormulas.evaluate("plain", ["1"]) == nil)
    }
    @Test func downColumnsAndAlongRowsTopToBottom() {
        let rows = [["Item", "Q1", "Q2", "Year"], ["A", "10", "20", "=SUM(left)"], ["B", "5", "7", "=SUM(left)"], ["Total", "=SUM(above)", "=SUM(above)", "=SUM(above)"]]
        #expect(TableFormulas.evaluate(rows).dropFirst().flatMap { $0 } == ["A", "10", "20", "30", "B", "5", "7", "12", "Total", "15", "27", "42"])
    }
    @Test func thePreviewAndExportsShowResults() {
        let blocks = MarkdownParser.blocks("| Item | Q1 |\n|---|--:|\n| A | 10 |\n| B | 5 |\n| Total | =SUM(above) |")
        guard case .table(_, _, let rows) = blocks.first else { Issue.record("no table"); return }
        #expect(rows.last == ["Total", "15"])
    }
    @Test func floatNoiseShowsNoMinus() {
        #expect(TableFormulas.evaluate("=SUM(above)", ["-0.1", "-0.2", "0.3"]) == "0.0")
        #expect(TableFormulas.evaluate("=SUM(above)", ["-0.1", "-0.2"]) == "-0.3")
    }
}

/// src/lib/markdown/sections.test.ts, ported.
@Suite("Moving sections in the outline")
struct SectionTests {
    let doc = "# Book\n\n## One\n\nFirst.\n\n### One A\n\nSub.\n\n## Two\n\nSecond.\n\n## Three\n\nThird."
    var items: [OutlineItem] { Outline.items(doc) }
    func titles(_ text: String) -> [String] { Outline.items(text).map(\.title) }
    func index(_ title: String, _ list: [OutlineItem]) -> Int { list.firstIndex { $0.title == title }! }

    @Test func aSectionRunsToTheNextHeadingOfTheSameOrHigherLevel() {
        let range = Sections.range(items, index("One", items), text: doc)
        #expect((doc as NSString).substring(with: range) == "## One\n\nFirst.\n\n### One A\n\nSub.\n\n")
    }
    @Test func knowsTheCurrentSection() {
        #expect(Sections.current(items, caret: 0) == 0)
        #expect(Sections.current(items, caret: (doc as NSString).range(of: "Sub.").location) == index("One A", items))
        #expect(Sections.current(Outline.items("No headings"), caret: 3) == -1)
    }
    @Test func movesWithSubsectionsAmongSiblings() throws {
        let down = try #require(Sections.step(doc, items, index("One", items), down: true))
        #expect(titles(down.text) == ["Book", "Two", "One", "One A", "Three"])
        let again = Outline.items(down.text)
        #expect(Sections.step(down.text, again, index("One", again), down: false)?.text == doc)
    }
    @Test func movingTheLastSectionKeepsLines() throws {
        let up = try #require(Sections.step(doc, items, index("Three", items), down: false))
        #expect(titles(up.text) == ["Book", "One", "One A", "Three", "Two"])
        #expect(up.text.contains("Third.\n\n## Two") && up.text.hasSuffix("Second."))
        #expect((up.text as NSString).substring(from: up.offset).hasPrefix("## Three"))
    }
    @Test func cannotPassItsParentOrTheEnds() {
        #expect(Sections.step(doc, items, index("One", items), down: false) == nil)
        #expect(Sections.step(doc, items, index("One A", items), down: true) == nil)
        #expect(Sections.step(doc, items, index("Three", items), down: true) == nil)
    }
    @Test func dragBeforeAnotherHeadingNeverIntoItself() throws {
        let moved = try #require(Sections.move(doc, items, index("Three", items), before: items[index("One", items)].location))
        #expect(titles(moved.text) == ["Book", "Three", "One", "One A", "Two"])
        #expect(Sections.move(doc, items, index("One", items), before: items[index("One", items) + 1].location) == nil)
    }
    @Test func downPastTheLast() throws {
        let down = try #require(Sections.step(doc, items, index("Two", items), down: true))
        #expect(titles(down.text) == ["Book", "One", "One A", "Three", "Two"])
        #expect(down.text.contains("Third.\n\n## Two\n\nSecond.") && down.text.hasSuffix("Second."))
    }
}

/// Return in a list or quote continues it, as CodeMirror's Markdown keymap does in the Tauri app.
@Suite("Return continues lists and quotes")
struct ListContinuationTests {
    func enter(_ text: String) -> String? {
        let caret = (text as NSString).range(of: "|").location
        let plain = text.replacingOccurrences(of: "|", with: "")
        guard let edit = ListContinuation.newline(plain, selection: NSRange(location: caret, length: 0)) else { return nil }
        let out = (plain as NSString).replacingCharacters(in: edit.range, with: edit.replacement) as NSString
        return out.replacingCharacters(in: edit.selection, with: "|")
    }

    @Test func continuesEachKindOfItem() {
        #expect(enter("- one|") == "- one\n- |")
        #expect(enter("  * deep|") == "  * deep\n  * |")
        #expect(enter("1. first|") == "1. first\n2. |")
        #expect(enter("9) ninth|") == "9) ninth\n10) |")
        #expect(enter("- [x] done|") == "- [x] done\n- [ ] |")
        #expect(enter("> quoted|") == "> quoted\n> |")
    }
    @Test func anEmptyItemEndsTheList() {
        #expect(enter("- one\n- |") == "- one\n|")
        #expect(enter("1. a\n2. |") == "1. a\n|")
        #expect(enter("- [ ] |") == "|")
    }
    @Test func inTheMiddleOfAnItemSplitsIt() {
        #expect(enter("- one| two") == "- one\n- | two")
    }
    @Test func otherwiseNothing() {
        #expect(enter("Plain|") == nil)
        #expect(enter("-not a list|") == nil)
        #expect(enter("```\n- code|") == nil)
    }
}

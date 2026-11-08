import Foundation
import Testing
@testable import MarginKit

@Suite("Formatting commands (both editors)")
struct EditingTests {
    func run(_ command: MarkdownCommand, _ text: String, _ location: Int, _ length: Int = 0) -> (String, NSRange) {
        let edit = MarkdownEditing.edit(command, text: text, selection: NSRange(location: location, length: length))
        return (edit.applied(to: text), edit.selection)
    }

    @Test func boldWrapsAndUnwraps() {
        let (wrapped, sel) = run(.bold, "make bold now", 5, 4)
        #expect(wrapped == "make **bold** now")
        #expect(sel == NSRange(location: 7, length: 4))
        // Again, with the same selection inside the markers: unwrapped.
        let edit = MarkdownEditing.edit(.bold, text: wrapped, selection: sel)
        #expect(edit.applied(to: wrapped) == "make bold now")
        #expect(edit.selection == NSRange(location: 5, length: 4))
    }

    @Test func anEmptySelectionGetsAPairWithTheCaretInside() {
        let (text, sel) = run(.italic, "ab", 1)
        #expect(text == "a**b")
        #expect(sel == NSRange(location: 2, length: 0))
    }

    @Test func linksPutTheCaretWhereTheWriterTypesNext() {
        #expect(run(.link, "see docs", 4, 4) == ("see [docs]()", NSRange(location: 11, length: 0)))
        #expect(run(.link, "https://a.b", 0, 11) == ("[](https://a.b)", NSRange(location: 1, length: 0)))
    }

    @Test func listsToggleAndReplaceOtherMarkers() {
        #expect(run(.bulletList, "one\ntwo", 0, 7).0 == "- one\n- two")
        #expect(run(.bulletList, "- one\n- two", 0, 11).0 == "one\ntwo")
        #expect(run(.taskList, "- one", 2).0 == "- [ ] one")
        #expect(run(.quote, "1. one", 0).0 == "> one")
    }

    @Test func headingsCycle() {
        #expect(run(.heading, "Title", 2).0 == "# Title")
        #expect(run(.heading, "# Title", 2).0 == "## Title")
        #expect(run(.heading, "### Title", 2).0 == "Title")
        #expect(run(.heading, "a\nTitle\nb", 3).0 == "a\n# Title\nb")
    }

    @Test func codeBlocksFenceTheLines() {
        #expect(run(.codeBlock, "let x = 1", 0).0 == "```\nlet x = 1\n```")
    }
}

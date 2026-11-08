import Testing
@testable import MarginKit

@Suite("AppleScript commands, as the Tauri app turns them into links")
struct ScriptLinkTests {
    /// src-tauri/src/scripting.rs `commands_become_the_same_links_shortcuts_use`, verbatim.
    @Test func commandsBecomeTheSameLinksShortcutsUse() {
        #expect(ScriptLink.link(for: "new", direct: nil, text: "Hello world & more", title: "Inbox") == "margin://new?text=Hello+world+%26+more&title=Inbox")
        #expect(ScriptLink.link(for: "new", direct: nil, text: nil, title: "  ") == "margin://new?text=")
        #expect(ScriptLink.link(for: "open", direct: " Research/Earth.md ", text: nil, title: nil) == "margin://open?path=Research%2FEarth.md")
        #expect(ScriptLink.link(for: "search", direct: "rabbit hole", text: nil, title: nil) == "margin://search?q=rabbit+hole")
        #expect(ScriptLink.link(for: "open", direct: "", text: nil, title: nil) == nil)
        #expect(ScriptLink.link(for: "delete", direct: "x", text: nil, title: nil) == nil)
    }

    /// The links then take the same checks as any other link.
    @Test func theLinksReadBackAsTheirCommands() {
        let new = ScriptLink.link(for: "new", direct: nil, text: "Café ☕︎ 50% off?", title: "Inbox")!
        #expect(MarginLink(string: new) == .new(text: "Café ☕︎ 50% off?", title: "Inbox"))
        #expect(MarginLink(string: ScriptLink.link(for: "open", direct: "Research/Earth.md", text: nil, title: nil)!) == .open(path: "Research/Earth.md"))
        #expect(MarginLink(string: ScriptLink.link(for: "search", direct: "a+b", text: nil, title: nil)!) == .search(query: "a+b"))
        // Outside the library: the link is made, and refused like any other.
        #expect(MarginLink(string: ScriptLink.link(for: "open", direct: "../secrets.md", text: nil, title: nil)!) == nil)
    }
}

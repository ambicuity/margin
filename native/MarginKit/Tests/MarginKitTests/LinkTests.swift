import Foundation
import Testing
@testable import MarginKit

/// The Tauri app's own cases (src/lib/urlScheme.test.ts, src/app/writeLink.ts).
@Suite("margin:// links, as the Tauri app reads them")
struct LinkTests {
    @Test func newOpenSearch() {
        #expect(MarginLink(string: "margin://new?text=Hello%20world&title=Ideas") == .new(text: "Hello world", title: "Ideas"))
        #expect(MarginLink(string: "margin://new") == .new(text: "", title: nil))
        #expect(MarginLink(string: "margin://new?text=a+b") == .new(text: "a b", title: nil), "+ is a space, as browsers read it")
        #expect(MarginLink(string: "margin://open?path=Research%2FEarth.md") == .open(path: "Research/Earth.md"))
        #expect(MarginLink(string: "margin://open?path=/Welcome.md") == .open(path: "Welcome.md"))
        #expect(MarginLink(string: "margin://OPEN?path=Notes.md") == .open(path: "Notes.md"))
        #expect(MarginLink(string: "margin://search?q=rabbit") == .search(query: "rabbit"))
        #expect(MarginLink(string: "margin://search") == .search(query: ""))
    }

    @Test func refusesAnythingElse() {
        for bad in ["https://example.com/new?text=x", "margin://append?path=Welcome.md&text=x", "margin://patch?path=Welcome.md&text=x",
                    "margin://open?path=../secret.md", "margin://open?path=Research/../../x.md", "margin://open?path=.margin/meta.json",
                    "margin://open", "not a url"] {
            #expect(MarginLink(string: bad) == nil, "\(bad)")
        }
    }

    @Test func capsTextAndKeepsTitlesToAFileName() {
        #expect(MarginLink(string: "margin://new?text=" + String(repeating: "a", count: MarginLink.maxText + 1)) == nil)
        #expect(MarginLink(string: "margin://new?title=a%2Fb%3Ac") == .new(text: "", title: "a-b-c"))
    }

    @Test func writeLinks() {
        #expect(MarginLink(string: "margin://write?path=Diary.md&text=Hello&token=abc") == .write(path: "Diary.md", text: "Hello", mode: .append, token: "abc", open: false))
        #expect(MarginLink(string: "margin://write?path=Notes/Log&text=x&mode=prepend&token=t&open=1") == .write(path: "Notes/Log.md", text: "x", mode: .prepend, token: "t", open: true))
        #expect(MarginLink(string: "margin://write?path=a.txt&text=new&mode=replace&token=t") == .write(path: "a.txt", text: "new", mode: .replace, token: "t", open: false))
        for bad in ["margin://write?path=Diary.md&text=x&mode=delete&token=t", "margin://write?path=photo.png&text=x&token=t",
                    "margin://write?path=Diary.md&text=&token=t", "margin://write?path=a.txt&text=&mode=replace&token=t",
                    "margin://write?path=../x.md&text=x&token=t", "margin://write?text=x&token=t"] {
            #expect(MarginLink(string: bad) == nil, "\(bad)")
        }
        #expect(MarginLink(string: "margin://write?path=Diary.md&text=x") == .write(path: "Diary.md", text: "x", mode: .append, token: "", open: false))
    }

    @Test func combineAndSecrets() {
        #expect(MarginLink.combine("a", "b", mode: .append) == "a\nb")
        #expect(MarginLink.combine("a\n", "b", mode: .append) == "a\nb")
        #expect(MarginLink.combine("a", "b", mode: .prepend) == "b\na")
        #expect(MarginLink.combine("a", "b", mode: .replace) == "b")
        #expect(MarginLink.combine("", "b", mode: .prepend) == "b")
        #expect(MarginLink.sameSecret("abc", "abc") && !MarginLink.sameSecret("abd", "abc") && !MarginLink.sameSecret("", ""))
        let token = MarginLink.newToken()
        #expect(token.count == 32 && token != MarginLink.newToken())
    }

    @Test func writesFindDocumentsIgnoringCaseAndCreateOnlyInExistingFolders() throws {
        let s = try Scratch()
        try s.file("Diary.md", "Monday")
        #expect(try s.library.write("diary.md", text: "Tuesday", mode: .append) == ("Diary.md", false))
        #expect(s.text("Diary.md") == "Monday\nTuesday")
        try s.folder("Logs")
        #expect(try s.library.write("logs/Run.md", text: "5 km", mode: .append) == ("Logs/Run.md", true))
        #expect(throws: LibraryError.missing("Nowhere")) { try s.library.write("Nowhere/x.md", text: "x", mode: .append) }
    }

    @Test func lockPolicy() {
        #expect(!AppLock.off.locksAtLaunch && AppLock.launch.locksAtLaunch)
        #expect(AppLock.away.locksAfterAway(1))
        #expect(!AppLock.after5.locksAfterAway(299) && AppLock.after5.locksAfterAway(300))
        #expect(!AppLock.launch.locksAfterAway(10_000))
    }
}

import Foundation
import Testing
@testable import MarginKit

/// src/lib/color/oklch.test.ts and src/app/systemAccent.test.ts, ported.
@Suite("The Mac's accent colour, as the Tauri app follows it")
struct AccentTests {
    @Test func referenceValues() {
        let blue = Oklch(srgbRed: 0, green: 0, blue: 1)
        #expect(abs(blue.l - 0.452) < 0.005 && abs(blue.c - 0.313) < 0.005 && abs(blue.h - 264.05) < 0.5)
        let red = Oklch(srgbRed: 1, green: 0, blue: 0)
        #expect(abs(red.l - 0.628) < 0.005 && abs(red.h - 29.23) < 0.5)
        let white = Oklch(srgbRed: 1, green: 1, blue: 1)
        #expect(abs(white.l - 1) < 0.0005 && white.c < 0.001)
        #expect(Oklch(srgbRed: 0.55, green: 0.55, blue: 0.55).c < 0.001)
    }
    @Test func keepsTheHueAndCapsTheChroma() {
        let blue = Oklch.accent(srgbRed: 0, green: 0.48, blue: 1)
        #expect(blue.h > 240 && blue.h < 270)
        #expect(blue.c == Oklch.maxAccentChroma)
        #expect(Oklch.accent(srgbRed: 0.55, green: 0.55, blue: 0.56).c < 0.02)
    }
}

/// src/features/document/titleCommit.ts, ported: the title menu's tags.
@Suite("File tags from the title menu")
struct FileTagTests {
    @Test func parsesLowerCaseUniqueTagsWithOrWithoutTheSign() {
        #expect(FileTags.parse("#Draft alice #draft, x-1  #2bad") == ["draft", "alice", "x-1", "bad"])
        #expect(FileTags.parse("   ") == [])
    }
    @Test func settingTagsReplacesAndEmptyRemoves() {
        let meta = Meta().settingTags(["draft"], for: "A.md")
        #expect(meta.fileTags("A.md") == ["draft"])
        #expect(meta.settingTags([], for: "A.md").tags["A.md"] == nil)
    }
}

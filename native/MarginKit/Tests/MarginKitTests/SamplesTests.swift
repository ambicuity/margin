import Foundation
import Testing
@testable import MarginKit

@Suite("The sample library, the Tauri app's")
struct SamplesTests {
    /// Each sample is the text of its constant in src-tauri/src/commands/seed.rs, and every file
    /// there (but the Welcome, which each app writes for its own keys) is here.
    @Test func samplesAreTheTauriAppsOwn() throws {
        let rust = try String(contentsOf: repoRoot.appendingPathComponent("src-tauri/src/commands/seed.rs"), encoding: .utf8)
        let constants = Dictionary(uniqueKeysWithValues: rust.matches(of: /const (\w+): &str = r####"(?s)(.*?)"####;/).map { (String($0.1), String($0.2)) })
        let list = try #require(rust.firstRange(of: "const FILES").flatMap { start in rust[start.lowerBound...].firstRange(of: "];").map { rust[start.lowerBound..<$0.lowerBound] } })
        let files = list.matches(of: /\("([^"]+)", (\w+)\),/).map { (String($0.1), String($0.2)) }.filter { $0.0 != "Welcome.md" }
        #expect(files.count == 12)
        #expect(Samples.paths == (files.map(\.0) + ["margin.png"]).sorted())
        for (rel, constant) in files {
            let ours = try String(contentsOf: try #require(Samples.folder).appendingPathComponent(rel), encoding: .utf8)
            #expect(ours == constants[constant], "\(rel) is seed.rs's \(constant)")
        }
        let image = try Data(contentsOf: try #require(Samples.folder).appendingPathComponent("margin.png"))
        #expect(image == (try Data(contentsOf: repoRoot.appendingPathComponent("src-tauri/icons/128x128@2x.png"))))
    }

    /// seed.rs's `seed_creates_welcome_library`, and "existing files are left untouched".
    @Test func seedingWritesTheLibraryAndNeverOverwrites() throws {
        let scratch = try Scratch()
        try scratch.file("Research/Earth.md", "My own Earth")
        let written = try Samples.seed(scratch.library, welcome: "# Welcome to Margin\n")
        #expect(written == 13)
        #expect(scratch.text("Welcome.md") == "# Welcome to Margin\n")
        #expect(scratch.exists("margin.png"))
        #expect(scratch.exists("Research/Elements.csv"))
        #expect(scratch.exists("Documents/Drafts/Letter to the editor.md"))
        #expect(scratch.exists("Desktop/Ideas.txt"))
        #expect(scratch.text("Research/Earth.md") == "My own Earth")
        #expect(try Samples.seed(scratch.library, welcome: "other") == 0, "a second time writes nothing")
        // The Content blocks sample finds what it embeds.
        #expect(scratch.library.embed("margin.png", from: "Content blocks.md") != .missing)
    }
}

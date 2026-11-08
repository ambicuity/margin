// Checks the Shortcuts actions' file operations (Sources/app/MarginLibrary.swift)
// in a scratch library. Run by scripts/check-intents.sh; exits non-zero on failure.

import Foundation

var failures = 0
func check(_ ok: Bool, _ what: String, line: Int = #line) {
    if ok { print("ok   \(what)") } else { print("FAIL \(what) (line \(line))"); failures += 1 }
}
func throwsError(_ body: () throws -> Void) -> Bool {
    do { try body(); return false } catch { return true }
}
func text(_ url: URL) -> String? { try? String(contentsOf: url, encoding: .utf8) }

let scratch = FileManager.default.temporaryDirectory.appendingPathComponent("margin-intents-\(UUID().uuidString)", isDirectory: true)
try FileManager.default.createDirectory(at: scratch.appendingPathComponent("Research"), withIntermediateDirectories: true)
MarginLibrary.rootOverride = scratch
defer { try? FileManager.default.removeItem(at: scratch) }

// Save
try MarginLibrary.save("Hello", as: "Notes")
check(text(scratch.appendingPathComponent("Notes.md")) == "Hello", "Save creates Notes.md")
try MarginLibrary.save("Again", as: "Notes.md")
check(text(scratch.appendingPathComponent("Notes.md")) == "Again", "Save replaces the text")
try MarginLibrary.save("Deep", as: "Drafts/Deep")
check(text(scratch.appendingPathComponent("Drafts/Deep.md")) == "Deep", "Save creates its folders")
check(throwsError { try MarginLibrary.save("x", as: "../escape") }, "Save refuses to climb out of the library")
check(throwsError { try MarginLibrary.save("x", as: ".margin/meta.json") }, "Save refuses Margin's private folder")
check(throwsError { try MarginLibrary.save("x", as: "picture.png") }, "Save refuses non-text files")
check(throwsError { try MarginLibrary.save(String(repeating: "x", count: MarginLibrary.maxAddedText + 1), as: "Big") }, "Save refuses text that is too long")

// Rename
check(try MarginLibrary.rename("Notes", to: "Journal") == "Journal.md", "Rename keeps the extension")
check(FileManager.default.fileExists(atPath: scratch.appendingPathComponent("Journal.md").path), "Rename moved the file")
try MarginLibrary.save("Other", as: "Other")
check(throwsError { _ = try MarginLibrary.rename("Other", to: "Journal") }, "Rename never replaces another document")
check(text(scratch.appendingPathComponent("Journal.md")) == "Again", "…and the other document is untouched")
check(throwsError { _ = try MarginLibrary.rename("Other", to: "a/b") }, "Rename refuses a name with a folder")
check(throwsError { _ = try MarginLibrary.rename("Other", to: ".hidden") }, "Rename refuses a hidden name")
check(throwsError { _ = try MarginLibrary.rename("Nope", to: "X") }, "Rename of a missing document is an error")

// Move
check(try MarginLibrary.move("Journal", to: "Research") == "Research/Journal.md", "Move into a folder")
check(try MarginLibrary.move("Research/Journal", to: "") == "Journal.md", "Move back to the library itself")
try MarginLibrary.save("Clash", as: "Research/Other")
check(throwsError { _ = try MarginLibrary.move("Other", to: "Research") }, "Move never replaces another document")
check(throwsError { _ = try MarginLibrary.move("Other", to: "Missing") }, "Move to a missing folder is an error")
check(throwsError { _ = try MarginLibrary.move("Other", to: "..") }, "Move refuses to climb out")

// Duplicate
check(try MarginLibrary.duplicate("Journal") == "Journal copy.md", "Duplicate makes “copy”")
check(try MarginLibrary.duplicate("Journal") == "Journal copy 2.md", "…then “copy 2”")
check(text(scratch.appendingPathComponent("Journal copy 2.md")) == "Again", "…with the same text")

// Link
check(try MarginLibrary.linkTo("Research/Other").absoluteString == "margin://open?path=Research/Other.md", "Get Link names the document")
check(throwsError { _ = try MarginLibrary.linkTo("Nope") }, "Get Link to a missing document is an error")

// Find
let all = try MarginLibrary.documents(named: "")
check(all.count == 6, "Find lists every text document (\(all.count))")
check(try MarginLibrary.documents(named: "jour").sorted() == ["Journal copy 2.md", "Journal copy.md", "Journal.md"], "Find matches names, ignoring case")
check(!all.contains { $0.hasPrefix(".") }, "Find skips hidden files")

print(failures == 0 ? "All Shortcuts file checks passed." : "\(failures) check(s) failed.")
exit(failures == 0 ? 0 : 1)

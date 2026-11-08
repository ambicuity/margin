import Foundation

/// Where `/name` lines go for images dropped or pasted at `at` (UTF-16, as the text views
/// count): a content block must be alone on its line, so a drop inside a line goes after that
/// line instead of splitting it. The caret goes just after them. The Tauri app's
/// `embedInsertion` (src/features/document/fileDrop.ts).
public struct EmbedInsertion: Equatable, Sendable {
    public let from: Int
    public let insert: String
    public let caret: Int

    public init(from: Int, insert: String, caret: Int) {
        self.from = from
        self.insert = insert
        self.caret = caret
    }

    public init(_ text: String, at: Int, names: [String]) {
        let string = text as NSString
        let position = max(0, min(at, string.length))
        let lineStart = position == 0 ? 0 : string.lineRange(for: NSRange(location: position - 1, length: 0)).location
        let target: Int
        if position == lineStart || (position > 0 && string.character(at: position - 1) == 10) {
            target = position
        } else {
            let next = string.range(of: "\n", range: NSRange(location: position, length: string.length - position))
            target = next.location == NSNotFound ? string.length : next.location + 1
        }
        let lead = target > 0 && string.character(at: target - 1) != 10 ? "\n" : ""
        let insert = lead + names.map { "/" + $0 }.joined(separator: "\n") + "\n"
        self.init(from: target, insert: insert, caret: target + (insert as NSString).length)
    }
}

extension Library {
    /// Saves an image beside a document under a name free across the whole library (content
    /// blocks find a file by its name): "Photo.png", else "Photo 2.png"…; returns the name.
    public func saveImage(_ data: Data, named name: String, nextTo documentRel: String) throws -> String {
        let (stem, ext) = LibraryPath.split(name)
        let base = stem.trimmingCharacters(in: .whitespaces).isEmpty || stem.hasPrefix(".") ? "image" : stem
        let dotExt = ext.isEmpty && stem.hasPrefix(".") ? stem.lowercased() : ext.lowercased()
        let taken = allNames()
        var candidate = base + dotExt
        var n = 1
        while taken.contains(candidate.lowercased()) {
            n += 1
            candidate = "\(base) \(n)\(dotExt)"
        }
        try LibraryPath.validate(name: candidate)
        let dir = try existingFolder(LibraryPath.parent(of: documentRel))
        try writeAtomic(dir.appendingPathComponent(candidate), data)
        return candidate
    }
}

import Foundation

/// Who wrote a stretch of text that the writer didn't type.
public enum Author: String, Codable, CaseIterable, Sendable { case human, ai, reference }

/// A marked stretch (UTF-16 offsets, as text views and the Tauri app count).
public struct AuthorSpan: Codable, Equatable, Sendable {
    public var from: Int
    public var to: Int
    public var author: Author
    public init(from: Int, to: Int, author: Author) { self.from = from; self.to = to; self.author = author }
}

/// Authorship, as the Tauri app keeps it (src/lib/authors/spans.ts): text is Human unless a span
/// says AI or Reference. Spans live beside the document (`.margin/authors/<encoded path>.json`,
/// never in the .md file) with a hash of the text, so marks are dropped rather than misplaced
/// when another app edits the file.
public enum Authorship {
    struct File: Codable { let version: Int; let hash: String; let spans: [AuthorSpan] }

    /// FNV-1a over UTF-16 units: "<length>:<hex>", as the Tauri app computes it.
    public static func hash(_ text: String) -> String {
        var hash: UInt32 = 0x811c_9dc5
        var length = 0
        for unit in text.utf16 {
            hash ^= UInt32(unit)
            hash = hash &* 0x0100_0193
            length += 1
        }
        return "\(length):\(String(hash, radix: 16))"
    }

    /// Sorted, clamped, no empty or Human spans; neighbours by the same author merged.
    public static func normalize(_ spans: [AuthorSpan], length: Int) -> [AuthorSpan] {
        let clamped: [AuthorSpan] = spans.map { (s: AuthorSpan) -> AuthorSpan in
            AuthorSpan(from: max(0, min(s.from, length)), to: max(0, min(s.to, length)), author: s.author)
        }
        .filter { (s: AuthorSpan) -> Bool in s.to > s.from && s.author != .human }
        .sorted { (a: AuthorSpan, b: AuthorSpan) -> Bool in a.from != b.from ? a.from < b.from : a.to < b.to }
        var out: [AuthorSpan] = []
        for span in clamped {
            if let last = out.last, last.author == span.author, span.from <= last.to {
                out[out.count - 1].to = max(last.to, span.to)
            } else {
                out.append(span)
            }
        }
        return out
    }

    /// Marks `[from, to)` as `author` (Human clears), splitting what it overlaps.
    public static func mark(_ spans: [AuthorSpan], from: Int, to: Int, author: Author, length: Int) -> [AuthorSpan] {
        guard to > from else { return spans }
        let kept = spans.flatMap { s -> [AuthorSpan] in
            if s.to <= from || s.from >= to { return [s] }
            return [AuthorSpan(from: s.from, to: from, author: s.author), AuthorSpan(from: to, to: s.to, author: s.author)].filter { $0.to > $0.from }
        }
        return normalize(kept + (author == .human ? [] : [AuthorSpan(from: from, to: to, author: author)]), length: length)
    }

    /// The spans after replacing `range` with `inserted` UTF-16 units written by `author`:
    /// marks before move with the text, marks in the replaced part shrink, the new text is marked.
    public static func edit(_ spans: [AuthorSpan], range: NSRange, inserted: Int, author: Author, newLength: Int) -> [AuthorSpan] {
        let delta = inserted - range.length
        let end = NSMaxRange(range)
        func map(_ p: Int, after: Bool) -> Int {
            if p < range.location { return p }
            if p > end { return p + delta }
            if p == range.location && p == end { return after ? p + inserted : p }
            return after ? range.location + inserted : range.location
        }
        let moved = spans.map { AuthorSpan(from: map($0.from, after: true), to: map($0.to, after: false), author: $0.author) }
        let normalized = normalize(moved, length: newLength)
        return inserted > 0 ? mark(normalized, from: range.location, to: range.location + inserted, author: author, length: newLength) : normalized
    }

    /// The spans saved for `text`, or none when the file is unreadable or the text changed since.
    public static func spans(json: Data?, for text: String) -> [AuthorSpan] {
        guard let json, let file = try? JSONDecoder().decode(File.self, from: json), file.version == 1, file.hash == hash(text) else { return [] }
        return normalize(file.spans, length: (text as NSString).length)
    }

    public static func json(for text: String, spans: [AuthorSpan]) -> Data {
        (try? JSONEncoder().encode(File(version: 1, hash: hash(text), spans: normalize(spans, length: (text as NSString).length)))) ?? Data()
    }
}

extension Library {
    var authorsFolder: URL { marginFolder.appendingPathComponent("authors", isDirectory: true) }

    func authorsFile(_ rel: String) throws(LibraryError) -> URL {
        _ = try LibraryPath.resolve(rel, in: root)
        return authorsFolder.appendingPathComponent(Self.encodeKey(rel) + ".json")
    }

    public func authors(of rel: String, text: String) -> [AuthorSpan] {
        Authorship.spans(json: (try? authorsFile(rel)).flatMap { try? Data(contentsOf: $0) }, for: text)
    }

    /// Saves the marks for `text`; no marks removes the file.
    public func writeAuthors(_ spans: [AuthorSpan], of rel: String, text: String) throws(LibraryError) {
        let file = try authorsFile(rel)
        let normalized = Authorship.normalize(spans, length: (text as NSString).length)
        if normalized.isEmpty {
            try? fm.removeItem(at: file)
            return
        }
        do { try fm.createDirectory(at: authorsFolder, withIntermediateDirectories: true) } catch {
            throw .io("Can’t create the authorship folder: \(error.localizedDescription)")
        }
        try writeAtomic(file, Authorship.json(for: text, spans: normalized))
    }

    /// The marks follow a renamed or moved document (a folder's documents too).
    func moveAuthors(from old: String, to new: String) {
        guard let names = try? fm.contentsOfDirectory(atPath: authorsFolder.path) else { return }
        for name in names where name.hasSuffix(".json") {
            let rel = Self.decodeKey(String(name.dropLast(5)))
            let moved: String
            if rel == old { moved = new } else if rel.hasPrefix(old + "/") { moved = new + rel.dropFirst(old.count) } else { continue }
            try? fm.moveItem(at: authorsFolder.appendingPathComponent(name), to: authorsFolder.appendingPathComponent(Self.encodeKey(moved) + ".json"))
        }
    }
}

import Foundation

/// A saved version of a document: `.margin/versions/<encoded path>/<ms>.md`, the newest 40 kept —
/// the Tauri app's layout (src-tauri/src/commands/versions.rs), so both apps share history.
public struct DocumentVersion: Hashable, Identifiable, Sendable {
    public let ms: UInt64
    public let words: Int
    public var id: UInt64 { ms }
    public var date: Date { Date(timeIntervalSince1970: Double(ms) / 1000) }
}

/// When to keep a version (the Tauri app's rule, src/stores/editorSave.ts): the text as it was
/// before the first edit, then the current text at most every two minutes.
public enum VersionPolicy {
    public static let gapMs: UInt64 = 120_000

    public static func isDue(latestMs: UInt64?, nowMs: UInt64 = millis()) -> Bool {
        guard let latestMs else { return true }
        return nowMs >= latestMs + gapMs
    }
}

extension Library {
    public static let maxVersions = 40

    var versionsFolder: URL { marginFolder.appendingPathComponent("versions", isDirectory: true) }

    /// `%` and `/` percent-encoded, so "a/b.md" and a file named "a%2Fb.md" never share history.
    static func encodeKey(_ rel: String) -> String {
        rel.replacingOccurrences(of: "%", with: "%25").replacingOccurrences(of: "/", with: "%2F")
    }

    static func decodeKey(_ key: String) -> String {
        key.replacingOccurrences(of: "%2F", with: "/").replacingOccurrences(of: "%25", with: "%")
    }

    func versionFolder(_ rel: String) throws(LibraryError) -> URL {
        _ = try LibraryPath.resolve(rel, in: root)
        return versionsFolder.appendingPathComponent(Self.encodeKey(rel), isDirectory: true)
    }

    func storedMs(_ folder: URL) -> [UInt64] {
        let names = (try? fm.contentsOfDirectory(atPath: folder.path)) ?? []
        return names.compactMap { $0.hasSuffix(".md") ? UInt64($0.dropLast(3)) : nil }.sorted(by: >)
    }

    /// When each version was kept, newest first — without reading any of them.
    public func versionStamps(of rel: String) -> [UInt64] {
        (try? versionFolder(rel)).map(storedMs) ?? []
    }

    /// Newest first.
    public func versions(of rel: String) throws(LibraryError) -> [DocumentVersion] {
        let folder = try versionFolder(rel)
        return storedMs(folder).map { ms in
            let text = (try? String(contentsOf: folder.appendingPathComponent("\(ms).md"), encoding: .utf8)) ?? ""
            return DocumentVersion(ms: ms, words: TextStats.words(text))
        }
    }

    public func version(of rel: String, ms: UInt64) throws(LibraryError) -> String {
        let url = try versionFolder(rel).appendingPathComponent("\(ms).md")
        guard let text = try? String(contentsOf: url, encoding: .utf8) else { throw .missing("\(rel) @ \(ms)") }
        return text
    }

    /// Keeps `text` as a version of `rel` (at `ms`, or the next free millisecond); prunes to 40.
    @discardableResult
    public func snapshot(_ rel: String, text: String, at ms: UInt64 = millis()) throws(LibraryError) -> UInt64 {
        let folder = try versionFolder(rel)
        do { try fm.createDirectory(at: folder, withIntermediateDirectories: true) } catch {
            throw .io("Can’t create versions folder: \(error.localizedDescription)")
        }
        var at = ms
        while fm.fileExists(atPath: folder.appendingPathComponent("\(at).md").path) { at += 1 }
        do { try Data(text.utf8).write(to: folder.appendingPathComponent("\(at).md")) } catch {
            throw .io("Can’t write version: \(error.localizedDescription)")
        }
        for old in storedMs(folder).dropFirst(Self.maxVersions) {
            try? fm.removeItem(at: folder.appendingPathComponent("\(old).md"))
        }
        return at
    }

    /// Moves the history of a file, or of every file inside a folder, to its new path.
    func moveHistory(from old: String, to new: String) {
        guard let keys = try? fm.contentsOfDirectory(atPath: versionsFolder.path) else { return }
        for key in keys {
            let rel = Self.decodeKey(key)
            let moved: String
            if rel == old { moved = new } else if rel.hasPrefix(old + "/") { moved = new + rel.dropFirst(old.count) } else { continue }
            let src = versionsFolder.appendingPathComponent(key, isDirectory: true)
            let dest = versionsFolder.appendingPathComponent(Self.encodeKey(moved), isDirectory: true)
            if !fm.fileExists(atPath: dest.path) {
                try? fm.moveItem(at: src, to: dest)
                continue
            }
            // Both have history: merge, never overwriting a version.
            for name in (try? fm.contentsOfDirectory(atPath: src.path)) ?? [] {
                var target = dest.appendingPathComponent(name)
                if let ms = UInt64(name.replacingOccurrences(of: ".md", with: "")) {
                    var at = ms
                    while fm.fileExists(atPath: dest.appendingPathComponent("\(at).md").path) { at += 1 }
                    target = dest.appendingPathComponent("\(at).md")
                }
                if !fm.fileExists(atPath: target.path) { try? fm.moveItem(at: src.appendingPathComponent(name), to: target) }
            }
            try? fm.removeItem(at: src)
            for stale in storedMs(dest).dropFirst(Self.maxVersions) {
                try? fm.removeItem(at: dest.appendingPathComponent("\(stale).md"))
            }
        }
    }
}

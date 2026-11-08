// Margin's library on disk, for the Shortcuts actions (MarginIntents.swift).
// Foundation only, so scripts/check-intents.sh can compile and check it on the Mac.

import Foundation

// MARK: - The library on disk

/// Where Margin's library is, as the Rust side keeps it (src-tauri/src/commands/root.rs,
/// src-tauri/src/library_folder.rs): a bookmarked folder anywhere in Files, else the
/// folder in root.txt, else Documents/Margin.
enum MarginLibrary {
    static let identifier = "engineer.riteshrana.margin"
    static let textExtensions: Set<String> = ["md", "markdown", "txt"]
    /// About 2,000 pages, the same cap margin:// links have (src/lib/urlScheme.ts).
    static let maxAddedText = 4_000_000

    private static var configDir: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(identifier, isDirectory: true)
    }

    /// Tests only (scripts/check-intents.sh): a scratch library, so a check never touches a real one.
    static var rootOverride: URL?

    static func root() throws -> URL {
        if let rootOverride { return rootOverride }
        let bookmarkFile = configDir.appendingPathComponent("library-bookmark.bin")
        if let data = try? Data(contentsOf: bookmarkFile) {
            var stale = false
            if let url = try? URL(resolvingBookmarkData: data, bookmarkDataIsStale: &stale),
               url.startAccessingSecurityScopedResource() {
                return url
            }
        }
        let rootFile = configDir.appendingPathComponent("root.txt")
        if let stored = try? String(contentsOf: rootFile, encoding: .utf8) {
            let path = stored.trimmingCharacters(in: .whitespacesAndNewlines)
            var isDir: ObjCBool = false
            if !path.isEmpty, FileManager.default.fileExists(atPath: path, isDirectory: &isDir), isDir.boolValue {
                return URL(fileURLWithPath: path, isDirectory: true)
            }
        }
        return FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Margin", isDirectory: true)
    }

    /// A text document in the library, from a library-relative path ("Research/Earth" or
    /// "Research/Earth.md"). Same rules as margin:// links: no climbing out, no hidden parts.
    static func document(_ raw: String) throws -> URL {
        let parts = raw.split(separator: "/").map(String.init).filter { !$0.isEmpty }
        guard !parts.isEmpty, !parts.contains(where: { $0 == ".." || $0 == "." || $0.hasPrefix(".") }) else {
            throw MarginIntentError.badPath(raw)
        }
        var url = try root()
        for part in parts { url.appendPathComponent(part) }
        if url.pathExtension.isEmpty { url.appendPathExtension("md") }
        guard textExtensions.contains(url.pathExtension.lowercased()) else { throw MarginIntentError.badPath(raw) }
        return url
    }

    /// A folder in the library ("" or "/" is the library itself), by the same rules.
    static func folder(_ raw: String) throws -> URL {
        let parts = raw.split(separator: "/").map(String.init).filter { !$0.isEmpty }
        guard !parts.contains(where: { $0 == ".." || $0 == "." || $0.hasPrefix(".") }) else { throw MarginIntentError.badPath(raw) }
        var url = try root()
        for part in parts { url.appendPathComponent(part, isDirectory: true) }
        var isDir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: url.path, isDirectory: &isDir), isDir.boolValue else {
            throw MarginIntentError.missingFolder(raw)
        }
        return url
    }

    /// The library-relative path of a URL inside it ("Research/Earth.md").
    static func relative(_ url: URL) throws -> String {
        let base = try root().standardizedFileURL.path
        let path = url.standardizedFileURL.path
        guard path.hasPrefix(base + "/") else { return url.lastPathComponent }
        return String(path.dropFirst(base.count + 1))
    }

    /// An existing document, or an error naming it.
    static func existing(_ raw: String) throws -> URL {
        let url = try document(raw)
        guard FileManager.default.fileExists(atPath: url.path) else { throw MarginIntentError.missing(raw) }
        return url
    }

    /// A plain name for a document: no folders, no hidden name, its text extension kept.
    static func renamed(_ url: URL, to raw: String) throws -> URL {
        let name = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty, !name.contains("/"), !name.hasPrefix(".") else { throw MarginIntentError.badName(raw) }
        var target = url.deletingLastPathComponent().appendingPathComponent(name)
        if target.pathExtension.isEmpty || !textExtensions.contains(target.pathExtension.lowercased()) {
            target.appendPathExtension(url.pathExtension)
        }
        return target
    }

    /// Never replaces a document: a name that is taken is an error, not an overwrite.
    static func ensureFree(_ url: URL) throws {
        if FileManager.default.fileExists(atPath: url.path) { throw MarginIntentError.taken(url.lastPathComponent) }
    }

    /// Library-relative paths of the text documents, newest first; only names containing `needle` when given.
    static func documents(named needle: String) throws -> [String] {
        let root = try root()
        let keys: [URLResourceKey] = [.contentModificationDateKey]
        guard let walk = FileManager.default.enumerator(at: root, includingPropertiesForKeys: keys, options: [.skipsHiddenFiles]) else {
            return []
        }
        let wanted = needle.trimmingCharacters(in: .whitespacesAndNewlines)
        var found: [(String, Date)] = []
        for case let url as URL in walk {
            guard textExtensions.contains(url.pathExtension.lowercased()) else { continue }
            if !wanted.isEmpty, url.deletingPathExtension().lastPathComponent.range(of: wanted, options: [.caseInsensitive, .diacriticInsensitive]) == nil { continue }
            let date = (try? url.resourceValues(forKeys: Set(keys)).contentModificationDate) ?? .distantPast
            found.append((try relative(url), date))
        }
        return found.sorted { $0.1 > $1.1 }.map(\.0)
    }

    // MARK: Operations (each Shortcuts action is one of these)

    /// Saves `text` as the document, replacing it or creating it (and its folders).
    static func save(_ text: String, as path: String) throws {
        guard text.utf8.count <= maxAddedText else { throw MarginIntentError.tooLong }
        let url = try document(path)
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data(text.utf8).write(to: url, options: .atomic)
    }

    /// Renames a document in its folder; returns its new path. Never replaces another document.
    static func rename(_ path: String, to newName: String) throws -> String {
        let url = try existing(path)
        let target = try renamed(url, to: newName)
        try ensureFree(target)
        try FileManager.default.moveItem(at: url, to: target)
        return try relative(target)
    }

    /// Moves a document into another folder ("" for the library itself); returns its new path.
    static func move(_ path: String, to folderPath: String) throws -> String {
        let url = try existing(path)
        let target = try folder(folderPath).appendingPathComponent(url.lastPathComponent)
        try ensureFree(target)
        try FileManager.default.moveItem(at: url, to: target)
        return try relative(target)
    }

    /// Copies a document beside itself ("Notes copy", "Notes copy 2"…); returns the copy's path.
    static func duplicate(_ path: String) throws -> String {
        let url = try existing(path)
        let folder = url.deletingLastPathComponent()
        let stem = url.deletingPathExtension().lastPathComponent
        var copy = folder.appendingPathComponent("\(stem) copy").appendingPathExtension(url.pathExtension)
        var n = 2
        while FileManager.default.fileExists(atPath: copy.path) {
            copy = folder.appendingPathComponent("\(stem) copy \(n)").appendingPathExtension(url.pathExtension)
            n += 1
        }
        try FileManager.default.copyItem(at: url, to: copy)
        return try relative(copy)
    }

    /// The margin:// link that opens an existing document.
    static func linkTo(_ path: String) throws -> URL {
        let url = try existing(path)
        guard let link = link(try relative(url)) else { throw MarginIntentError.badPath(path) }
        return link
    }

    /// The margin:// link that opens a document.
    static func link(_ rel: String) -> URL? {
        var link = URLComponents()
        link.scheme = "margin"
        link.host = "open"
        link.queryItems = [URLQueryItem(name: "path", value: rel)]
        return link.url
    }
}

enum MarginIntentError: Error, CustomLocalizedStringResourceConvertible {
    case badPath(String)
    case missing(String)
    case missingFolder(String)
    case badName(String)
    case taken(String)
    case tooLong

    var localizedStringResource: LocalizedStringResource {
        switch self {
        case .badPath(let path): return "“\(path)” isn’t a document in your Margin library."
        case .missing(let path): return "There is no document “\(path)” in your Margin library."
        case .missingFolder(let path): return "There is no folder “\(path)” in your Margin library."
        case .badName(let name): return "“\(name)” can’t be a document’s name."
        case .taken(let name): return "There is already a document named “\(name)” there."
        case .tooLong: return "That text is too long to add to a document."
        }
    }
}


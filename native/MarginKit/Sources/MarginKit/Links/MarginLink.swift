import Foundation

/// margin:// links (Shortcuts "Open URL", other apps, web pages), as the Tauri app reads them
/// (src/lib/urlScheme.ts):
///   margin://new?text=…&title=…   a new document
///   margin://open?path=…          a library document (path relative to the library)
///   margin://search?q=…           search, on a query
///   margin://write?path=…&text=…&mode=append|prepend|replace&token=…[&open=1]
/// Any web page can open such a link, so nothing reaches outside the library or brings in
/// unlimited text, and only `write` changes an existing document: it must carry the secret
/// token from Settings ▸ Automation (checked when handled).
public enum MarginLink: Equatable, Sendable {
    case new(text: String, title: String?)
    case open(path: String)
    case search(query: String)
    case write(path: String, text: String, mode: WriteMode, token: String, open: Bool)

    public enum WriteMode: String, Sendable { case append, prepend, replace }

    /// About 2,000 pages of text (UTF-16 units, as the Tauri app counts).
    public static let maxText = 5_000_000
    static let maxTitle = 120

    public init?(_ url: URL) { self.init(string: url.absoluteString) }

    public init?(string raw: String) {
        guard let sep = raw.range(of: "://"), raw[..<sep.lowerBound].lowercased() == "margin" else { return nil }
        let rest = raw[sep.upperBound...]
        let hostEnd = rest.firstIndex(where: { $0 == "?" || $0 == "/" || $0 == "#" }) ?? rest.endIndex
        let host = rest[..<hostEnd].lowercased()
        var query: [String: String] = [:]
        if let q = rest.firstIndex(of: "?") {
            let end = rest[q...].firstIndex(of: "#") ?? rest.endIndex
            for pair in rest[rest.index(after: q)..<end].split(separator: "&") {
                let parts = pair.split(separator: "=", maxSplits: 1, omittingEmptySubsequences: false)
                // As browsers read a query: + is a space.
                func decode(_ s: Substring) -> String { s.replacingOccurrences(of: "+", with: " ").removingPercentEncoding ?? String(s) }
                let key = decode(parts[0])
                if query[key] == nil { query[key] = parts.count > 1 ? decode(parts[1]) : "" }
            }
        }
        switch host {
        case "new":
            let text = query["text"] ?? ""
            guard text.utf16.count <= Self.maxText else { return nil }
            self = .new(text: text, title: Self.fileTitle(query["title"]))
        case "open":
            guard let path = Self.libraryPath(query["path"]) else { return nil }
            self = .open(path: path)
        case "search":
            // No query just opens search (the Home-screen quick action).
            self = .search(query: String((query["q"] ?? "").prefix(500)))
        case "write":
            guard let path = Self.writablePath(query["path"]), let mode = WriteMode(rawValue: query["mode"] ?? "append") else { return nil }
            let text = query["text"] ?? ""
            // No mode writes empty text: a link never empties a document.
            guard !text.isEmpty, text.utf16.count <= Self.maxText else { return nil }
            let open = ["1", "true", "yes"].contains((query["open"] ?? "").lowercased())
            self = .write(path: path, text: text, mode: mode, token: query["token"] ?? "", open: open)
        default:
            return nil
        }
    }

    /// A library-relative path with no climbing out and no hidden parts (.margin, dotfiles).
    static func libraryPath(_ raw: String?) -> String? {
        guard let raw, !raw.isEmpty else { return nil }
        let parts = raw.drop(while: { $0 == "/" }).split(separator: "/", omittingEmptySubsequences: false)
        guard !parts.isEmpty, !parts.contains(where: { $0.isEmpty || $0 == "." || $0 == ".." || $0.hasPrefix(".") }) else { return nil }
        return parts.joined(separator: "/")
    }

    /// A title usable as a file name.
    static func fileTitle(_ raw: String?) -> String? {
        guard let raw else { return nil }
        var title = raw.replacing(/[\/\\:]/, with: "-")
        while title.hasPrefix(".") { title.removeFirst() }
        title = String(title.trimmingCharacters(in: .whitespaces).prefix(maxTitle)).trimmingCharacters(in: .whitespaces)
        return title.isEmpty ? nil : title
    }

    /// A text document to write: .md is added to a path without an extension.
    static func writablePath(_ raw: String?) -> String? {
        guard let path = libraryPath(raw) else { return nil }
        if LibraryPath.isText(LibraryPath.name(of: path)) { return path }
        return LibraryPath.split(LibraryPath.name(of: path)).ext.isEmpty ? path + ".md" : nil
    }

    /// A text document path for the Shortcuts actions (the same rules as a write link).
    public static func writablePathForIntents(_ raw: String) -> String? { writablePath(raw) }

    /// The document after a write: appended and prepended text go on their own line.
    public static func combine(_ existing: String, _ text: String, mode: WriteMode) -> String {
        if mode == .replace || existing.isEmpty { return text }
        if mode == .append { return existing.hasSuffix("\n") ? existing + text : existing + "\n" + text }
        return text.hasSuffix("\n") ? text + existing : text + "\n" + existing
    }

    /// Compares without stopping at the first difference (the automation token).
    public static func sameSecret(_ given: String, _ expected: String) -> Bool {
        let a = Array(given.utf16), b = Array(expected.utf16)
        guard !b.isEmpty, a.count == b.count else { return false }
        var diff: UInt16 = 0
        for i in 0..<b.count { diff |= a[i] ^ b[i] }
        return diff == 0
    }

    /// A new automation token: 32 random URL-safe characters.
    public static func newToken() -> String {
        let alphabet = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_")
        var generator = SystemRandomNumberGenerator()
        return String((0..<32).map { _ in alphabet[Int(generator.next() % UInt64(alphabet.count))] })
    }
}

extension Library {
    /// Carries out a write link's change on disk (the token is the caller's to check): the
    /// document is found ignoring case, or created inside a folder that already exists.
    /// Returns the document's id, and whether it was created.
    public func write(_ path: String, text: String, mode: MarginLink.WriteMode) throws(LibraryError) -> (id: String, created: Bool) {
        let wanted = path.lowercased()
        if let existing = try tree().first(where: { $0.isFile && $0.id.lowercased() == wanted }) {
            try write(existing.id, MarginLink.combine(try read(existing.id), text, mode: mode))
            return (existing.id, false)
        }
        let parent = LibraryPath.parent(of: path)
        let folder = parent.isEmpty ? "" : try tree().first(where: { $0.kind == .folder && $0.id.lowercased() == parent.lowercased() })?.id
        guard let folder else { throw .missing(parent) }
        let node = try createFile(in: folder, named: LibraryPath.name(of: path), text: text)
        return (node.id, true)
    }
}

/// When the app locks itself (Settings ▸ Privacy): never, at launch, on leaving it, or on coming
/// back after so many minutes away (wall-clock time, sleep included) — the Tauri app's choices.
public enum AppLock: String, CaseIterable, Sendable {
    case off, launch, away
    case after5 = "5", after15 = "15", after60 = "60"

    public var locksAtLaunch: Bool { self != .off }

    /// Whether coming back after `seconds` away locks.
    public func locksAfterAway(_ seconds: TimeInterval) -> Bool {
        switch self {
        case .off, .launch: false
        case .away: true
        case .after5: seconds >= 5 * 60
        case .after15: seconds >= 15 * 60
        case .after60: seconds >= 60 * 60
        }
    }
}

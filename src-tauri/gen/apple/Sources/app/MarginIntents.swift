// Margin's actions for Shortcuts, Siri and Spotlight (App Intents).
//
// Actions that show something (new document, open, search) open Margin with a
// margin:// link, so they go through exactly the checks those links get in the
// page (src/lib/urlScheme.ts, src/app/urlLinks.ts). Actions that only read or
// add text (Get Text, Add Text) work on the library's files directly, without
// opening Margin, as iA Writer's do.

import AppIntents
import Foundation
import UIKit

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

    static func root() throws -> URL {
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
}

enum MarginIntentError: Error, CustomLocalizedStringResourceConvertible {
    case badPath(String)
    case missing(String)
    case tooLong

    var localizedStringResource: LocalizedStringResource {
        switch self {
        case .badPath(let path): return "“\(path)” isn’t a document in your Margin library."
        case .missing(let path): return "There is no document “\(path)” in your Margin library."
        case .tooLong: return "That text is too long to add to a document."
        }
    }
}

/// Opens Margin on a margin:// link (the page checks and carries it out).
@MainActor
private func openMargin(_ action: String, _ query: [URLQueryItem]) async {
    var link = URLComponents()
    link.scheme = "margin"
    link.host = action
    link.queryItems = query.isEmpty ? nil : query
    guard let url = link.url else { return }
    await UIApplication.shared.open(url)
}

// MARK: - Actions that open Margin

struct NewMarginDocument: AppIntent {
    static var title: LocalizedStringResource = "New Document"
    static var description = IntentDescription("Starts a document in Margin, with a title and text if you give them.")
    static var openAppWhenRun = true

    @Parameter(title: "Title")
    var documentTitle: String?

    @Parameter(title: "Text", inputOptions: String.IntentInputOptions(multiline: true))
    var text: String?

    static var parameterSummary: some ParameterSummary {
        Summary("New document \(\.$documentTitle)") { \.$text }
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        var query = [URLQueryItem(name: "text", value: text ?? "")]
        if let title = documentTitle, !title.isEmpty { query.append(URLQueryItem(name: "title", value: title)) }
        await openMargin("new", query)
        return .result()
    }
}

struct OpenMarginDocument: AppIntent {
    static var title: LocalizedStringResource = "Open Document"
    static var description = IntentDescription("Opens a document from your Margin library, by its path in the library (for example Research/Notes).")
    static var openAppWhenRun = true

    @Parameter(title: "Path")
    var path: String

    static var parameterSummary: some ParameterSummary { Summary("Open \(\.$path) in Margin") }

    @MainActor
    func perform() async throws -> some IntentResult {
        await openMargin("open", [URLQueryItem(name: "path", value: path)])
        return .result()
    }
}

struct SearchMargin: AppIntent {
    static var title: LocalizedStringResource = "Search Margin"
    static var description = IntentDescription("Opens Margin’s search, with your words already typed.")
    static var openAppWhenRun = true

    @Parameter(title: "Search for")
    var query: String?

    static var parameterSummary: some ParameterSummary { Summary("Search Margin for \(\.$query)") }

    @MainActor
    func perform() async throws -> some IntentResult {
        await openMargin("search", [URLQueryItem(name: "q", value: query ?? "")])
        return .result()
    }
}

// MARK: - Actions that work without opening Margin

struct GetMarginDocumentText: AppIntent {
    static var title: LocalizedStringResource = "Get Text of Document"
    static var description = IntentDescription("Gives the text of a document in your Margin library, without opening Margin.")

    @Parameter(title: "Path")
    var path: String

    static var parameterSummary: some ParameterSummary { Summary("Get the text of \(\.$path)") }

    func perform() async throws -> some IntentResult & ReturnsValue<String> {
        let url = try MarginLibrary.document(path)
        guard let text = try? String(contentsOf: url, encoding: .utf8) else { throw MarginIntentError.missing(path) }
        return .result(value: text)
    }
}

enum MarginAddPosition: String, AppEnum {
    case end
    case beginning

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Position"
    static var caseDisplayRepresentations: [MarginAddPosition: DisplayRepresentation] = [
        .end: "At the End",
        .beginning: "At the Beginning",
    ]
}

struct AddTextToMarginDocument: AppIntent {
    static var title: LocalizedStringResource = "Add Text to Document"
    static var description = IntentDescription("Adds text to a document in your Margin library — a diary, a log, a list — without opening Margin. A document that doesn’t exist yet is created.")

    @Parameter(title: "Text", inputOptions: String.IntentInputOptions(multiline: true))
    var text: String

    @Parameter(title: "Path")
    var path: String

    @Parameter(title: "Position", default: .end)
    var position: MarginAddPosition

    static var parameterSummary: some ParameterSummary { Summary("Add \(\.$text) to \(\.$path) \(\.$position)") }

    func perform() async throws -> some IntentResult {
        guard text.utf8.count <= MarginLibrary.maxAddedText else { throw MarginIntentError.tooLong }
        let url = try MarginLibrary.document(path)
        let existing = (try? String(contentsOf: url, encoding: .utf8)) ?? ""
        let joined: String
        switch position {
        case .end: joined = existing.isEmpty ? text : (existing.hasSuffix("\n") ? existing : existing + "\n") + text
        case .beginning: joined = existing.isEmpty ? text : text + (text.hasSuffix("\n") ? "" : "\n") + existing
        }
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        // Margin sees the change like any outside edit (its file watcher and save checks).
        try Data(joined.utf8).write(to: url, options: .atomic)
        return .result()
    }
}

// MARK: - Ready-made shortcuts (Shortcuts app, Spotlight, Siri; no setup needed)

struct MarginShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: NewMarginDocument(), phrases: [
            "New document in \(.applicationName)",
            "Write in \(.applicationName)",
        ])
        AppShortcut(intent: SearchMargin(), phrases: [
            "Search \(.applicationName)",
        ])
    }
}

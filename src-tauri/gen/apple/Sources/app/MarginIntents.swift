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

// The library on disk and its errors: MarginLibrary.swift (Foundation only, checked by
// scripts/check-intents.sh).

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

struct SaveTextToMarginDocument: AppIntent {
    static var title: LocalizedStringResource = "Save Text as Document"
    static var description = IntentDescription("Saves text as a document in your Margin library, replacing what it said, or creating it. Margin keeps the earlier text in the document’s Version History when it is open.")

    @Parameter(title: "Text", inputOptions: String.IntentInputOptions(multiline: true))
    var text: String

    @Parameter(title: "Path")
    var path: String

    static var parameterSummary: some ParameterSummary { Summary("Save \(\.$text) as \(\.$path)") }

    func perform() async throws -> some IntentResult {
        try MarginLibrary.save(text, as: path)
        return .result()
    }
}

struct RenameMarginDocument: AppIntent {
    static var title: LocalizedStringResource = "Rename Document"
    static var description = IntentDescription("Gives a document in your Margin library a new name, in the same folder. It never replaces another document.")

    @Parameter(title: "Path")
    var path: String

    @Parameter(title: "New Name")
    var newName: String

    static var parameterSummary: some ParameterSummary { Summary("Rename \(\.$path) to \(\.$newName)") }

    func perform() async throws -> some IntentResult & ReturnsValue<String> {
        return .result(value: try MarginLibrary.rename(path, to: newName))
    }
}

struct MoveMarginDocument: AppIntent {
    static var title: LocalizedStringResource = "Move Document"
    static var description = IntentDescription("Moves a document to another folder of your Margin library (leave the folder empty for the library itself). It never replaces another document.")

    @Parameter(title: "Path")
    var path: String

    @Parameter(title: "Folder", default: "")
    var folder: String

    static var parameterSummary: some ParameterSummary { Summary("Move \(\.$path) to \(\.$folder)") }

    func perform() async throws -> some IntentResult & ReturnsValue<String> {
        return .result(value: try MarginLibrary.move(path, to: folder))
    }
}

struct DuplicateMarginDocument: AppIntent {
    static var title: LocalizedStringResource = "Duplicate Document"
    static var description = IntentDescription("Makes a copy of a document beside it (“Notes copy”, “Notes copy 2”…).")

    @Parameter(title: "Path")
    var path: String

    static var parameterSummary: some ParameterSummary { Summary("Duplicate \(\.$path)") }

    func perform() async throws -> some IntentResult & ReturnsValue<String> {
        return .result(value: try MarginLibrary.duplicate(path))
    }
}

struct GetMarginDocumentLink: AppIntent {
    static var title: LocalizedStringResource = "Get Link to Document"
    static var description = IntentDescription("Gives a margin:// link that opens the document in Margin, for notes, reminders or other apps.")

    @Parameter(title: "Path")
    var path: String

    static var parameterSummary: some ParameterSummary { Summary("Get a link to \(\.$path)") }

    func perform() async throws -> some IntentResult & ReturnsValue<URL> {
        return .result(value: try MarginLibrary.linkTo(path))
    }
}

struct ListMarginDocuments: AppIntent {
    static var title: LocalizedStringResource = "Find Documents"
    static var description = IntentDescription("Lists the documents in your Margin library (paths, newest first), optionally only those whose name contains some words.")

    @Parameter(title: "Name Contains")
    var nameContains: String?

    static var parameterSummary: some ParameterSummary { Summary("Find documents named \(\.$nameContains)") }

    func perform() async throws -> some IntentResult & ReturnsValue<[String]> {
        return .result(value: try MarginLibrary.documents(named: nameContains ?? ""))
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

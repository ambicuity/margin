import AppIntents
import Foundation
import MarginKit

// Margin's actions for Shortcuts, Siri and Spotlight, on iPhone, iPad and the Mac. They work
// through MarginKit, the same code (and the same checks) as the app: a path can't leave the
// library, a document is never silently replaced, the Trash and favorites are Margin's own.
// Actions that show something hand a margin:// link to the app (LinkRouter), which opens it.

enum IntentLibrary {
    static var library: Library { Library(root: LibraryLocation.root()) }
    /// Saves the document open in Margin's window, if any (set by the window).
    @MainActor static var saveOpenDocument: (() -> Void)?

    /// The app's lock (set as Margin starts, also when an action starts it in the background).
    @MainActor static var lock: LockModel?

    /// A locked Margin gives nothing away and changes nothing that is there, as with AppleScript.
    /// Adding text is still allowed: it shows nothing, and diaries and logs count on it.
    @MainActor static func refuseIfLocked() throws {
        if lock?.isLocked ?? false { throw IntentFailure.failed(String(localized: "Margin is locked.")) }
    }

    /// A text document from a library path ("Research/Earth" or "Research/Earth.md").
    static func document(_ raw: String) throws -> String {
        guard let path = MarginLink.writablePathForIntents(raw) else { throw IntentFailure.badPath(raw) }
        return path
    }

    @MainActor static func existing(_ raw: String) throws -> String {
        try refuseIfLocked()
        let path = try document(raw)
        guard (try? library.node(path))?.isFile == true else { throw IntentFailure.missing(raw) }
        return path
    }
}

enum IntentFailure: Error, CustomLocalizedStringResourceConvertible {
    case badPath(String)
    case missing(String)
    case failed(String)

    var localizedStringResource: LocalizedStringResource {
        switch self {
        case .badPath(let path): "“\(path)” isn’t a document in your Margin library."
        case .missing(let path): "There is no document “\(path)” in your Margin library."
        case .failed(let message): "\(message)"
        }
    }
}

/// Runs a library change, turning its error into a sentence Shortcuts shows.
@MainActor
func libraryStep<T>(_ body: () throws -> T) throws -> T {
    // What is being written in the open document goes to its file first, so an action reads the
    // latest text and a later autosave doesn't undo the action's change.
    IntentLibrary.saveOpenDocument?()
    do { return try body() } catch let error as LibraryError { throw IntentFailure.failed(error.localizedDescription) }
}

// MARK: - Actions that open Margin

struct NewMarginDocument: AppIntent {
    static let title: LocalizedStringResource = "New Document"
    static let description = IntentDescription("Starts a document in Margin, with a title and text if you give them.")
    static let openAppWhenRun = true

    @Parameter(title: "Title") var documentTitle: String?
    @Parameter(title: "Text", inputOptions: String.IntentInputOptions(multiline: true)) var text: String?

    static var parameterSummary: some ParameterSummary { Summary("New document \(\.$documentTitle)") { \.$text } }

    @MainActor func perform() async throws -> some IntentResult {
        LinkRouter.shared.receive(.new(text: text ?? "", title: documentTitle.flatMap { $0.isEmpty ? nil : $0 }))
        return .result()
    }
}

struct OpenMarginDocument: AppIntent {
    static let title: LocalizedStringResource = "Open Document"
    static let description = IntentDescription("Opens a document from your Margin library, by its path in the library (for example Research/Notes).")
    static let openAppWhenRun = true

    @Parameter(title: "Path") var path: String

    static var parameterSummary: some ParameterSummary { Summary("Open \(\.$path) in Margin") }

    @MainActor func perform() async throws -> some IntentResult {
        LinkRouter.shared.receive(.open(path: try IntentLibrary.document(path)))
        return .result()
    }
}

struct SearchMargin: AppIntent {
    static let title: LocalizedStringResource = "Search Margin"
    static let description = IntentDescription("Opens Margin’s search, with your words already typed.")
    static let openAppWhenRun = true

    @Parameter(title: "Search for") var query: String?

    static var parameterSummary: some ParameterSummary { Summary("Search Margin for \(\.$query)") }

    @MainActor func perform() async throws -> some IntentResult {
        LinkRouter.shared.receive(.search(query: query ?? ""))
        return .result()
    }
}

// MARK: - Actions that work without opening Margin
// They read or change the writer's documents, so they need the device unlocked: by default Siri
// and Shortcuts would run them from the Lock Screen.

struct GetMarginDocumentText: AppIntent {
    static let title: LocalizedStringResource = "Get Text of Document"
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    static let description = IntentDescription("Gives the text of a document in your Margin library, without opening Margin.")

    @Parameter(title: "Path") var path: String

    static var parameterSummary: some ParameterSummary { Summary("Get the text of \(\.$path)") }

    @MainActor func perform() async throws -> some IntentResult & ReturnsValue<String> {
        let id = try IntentLibrary.existing(path)
        return .result(value: try libraryStep { try IntentLibrary.library.read(id) })
    }
}

enum MarginAddPosition: String, AppEnum {
    case end, beginning
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Position"
    static let caseDisplayRepresentations: [MarginAddPosition: DisplayRepresentation] = [.end: "At the End", .beginning: "At the Beginning"]
}

struct AddTextToMarginDocument: AppIntent {
    static let title: LocalizedStringResource = "Add Text to Document"
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    static let description = IntentDescription("Adds text to a document in your Margin library — a diary, a log, a list — without opening Margin. A document that doesn’t exist yet is created.")

    @Parameter(title: "Text", inputOptions: String.IntentInputOptions(multiline: true)) var text: String
    @Parameter(title: "Path") var path: String
    @Parameter(title: "Position", default: .end) var position: MarginAddPosition

    static var parameterSummary: some ParameterSummary { Summary("Add \(\.$text) to \(\.$path) \(\.$position)") }

    @MainActor func perform() async throws -> some IntentResult {
        guard text.utf16.count <= MarginLink.maxText else { throw IntentFailure.failed("That text is too long to add to a document.") }
        let id = try IntentLibrary.document(path)
        _ = try libraryStep { try IntentLibrary.library.write(id, text: text, mode: position == .end ? .append : .prepend) }
        return .result()
    }
}

struct SaveTextToMarginDocument: AppIntent {
    static let title: LocalizedStringResource = "Save Text as Document"
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    static let description = IntentDescription("Saves text as a document in your Margin library, replacing what it said, or creating it. Margin keeps the earlier text in the document’s Version History.")

    @Parameter(title: "Text", inputOptions: String.IntentInputOptions(multiline: true)) var text: String
    @Parameter(title: "Path") var path: String

    static var parameterSummary: some ParameterSummary { Summary("Save \(\.$text) as \(\.$path)") }

    @MainActor func perform() async throws -> some IntentResult {
        guard text.utf16.count <= MarginLink.maxText else { throw IntentFailure.failed("That text is too long to add to a document.") }
        try IntentLibrary.refuseIfLocked()
        let id = try IntentLibrary.document(path)
        let library = IntentLibrary.library
        try libraryStep {
            if let earlier = try? library.read(id), earlier != text { try library.snapshot(id, text: earlier) }
            _ = try library.write(id, text: text, mode: .replace)
        }
        return .result()
    }
}

struct RenameMarginDocument: AppIntent {
    static let title: LocalizedStringResource = "Rename Document"
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    static let description = IntentDescription("Gives a document in your Margin library a new name, in the same folder. A name that is taken gets a number.")

    @Parameter(title: "Path") var path: String
    @Parameter(title: "New Name") var newName: String

    static var parameterSummary: some ParameterSummary { Summary("Rename \(\.$path) to \(\.$newName)") }

    @MainActor func perform() async throws -> some IntentResult & ReturnsValue<String> {
        let id = try IntentLibrary.existing(path)
        let ext = LibraryPath.split(LibraryPath.name(of: id)).ext
        let name = LibraryPath.isText(newName) ? newName : newName + ext
        return .result(value: try libraryStep { try IntentLibrary.library.rename(id, to: name).id })
    }
}

struct MoveMarginDocument: AppIntent {
    static let title: LocalizedStringResource = "Move Document"
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    static let description = IntentDescription("Moves a document to another folder of your Margin library (leave the folder empty for the library itself).")

    @Parameter(title: "Path") var path: String
    @Parameter(title: "Folder", default: "") var folder: String

    static var parameterSummary: some ParameterSummary { Summary("Move \(\.$path) to \(\.$folder)") }

    @MainActor func perform() async throws -> some IntentResult & ReturnsValue<String> {
        let id = try IntentLibrary.existing(path)
        let target = folder.trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
        return .result(value: try libraryStep { try IntentLibrary.library.move(id, toFolder: target).id })
    }
}

struct DuplicateMarginDocument: AppIntent {
    static let title: LocalizedStringResource = "Duplicate Document"
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    static let description = IntentDescription("Makes a copy of a document beside it (“Notes 2”…).")

    @Parameter(title: "Path") var path: String

    static var parameterSummary: some ParameterSummary { Summary("Duplicate \(\.$path)") }

    @MainActor func perform() async throws -> some IntentResult & ReturnsValue<String> {
        let id = try IntentLibrary.existing(path)
        let library = IntentLibrary.library
        return .result(value: try libraryStep {
            try library.createFile(in: LibraryPath.parent(of: id), named: LibraryPath.name(of: id), text: try library.read(id)).id
        })
    }
}

struct DeleteMarginDocument: AppIntent {
    static let title: LocalizedStringResource = "Delete Document"
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    static let description = IntentDescription("Moves a document to Margin’s Trash, where it can be put back.")

    @Parameter(title: "Path") var path: String

    static var parameterSummary: some ParameterSummary { Summary("Move \(\.$path) to the Trash") }

    @MainActor func perform() async throws -> some IntentResult {
        let id = try IntentLibrary.existing(path)
        try await requestConfirmation(actionName: .continue, dialog: IntentDialog("Move “\(LibraryPath.title(of: LibraryPath.name(of: id)))” to Margin’s Trash?"))
        _ = try libraryStep { try IntentLibrary.library.moveToTrash(id) }
        return .result()
    }
}

struct FavoriteMarginDocument: AppIntent {
    static let title: LocalizedStringResource = "Set Favorite"
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    static let description = IntentDescription("Adds a document to Margin’s Favorites, or takes it off.")

    @Parameter(title: "Path") var path: String
    @Parameter(title: "Favorite", default: true) var favorite: Bool

    static var parameterSummary: some ParameterSummary { Summary("Set favorite of \(\.$path) to \(\.$favorite)") }

    @MainActor func perform() async throws -> some IntentResult {
        let id = try IntentLibrary.existing(path)
        let library = IntentLibrary.library
        try libraryStep {
            try library.updateMeta { meta in meta.favorites.contains(id) == favorite ? meta : meta.togglingFavorite(id) }
        }
        return .result()
    }
}

struct GetMarginDocumentLink: AppIntent {
    static let title: LocalizedStringResource = "Get Link to Document"
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    static let description = IntentDescription("Gives a margin:// link that opens the document in Margin, for notes, reminders or other apps.")

    @Parameter(title: "Path") var path: String

    static var parameterSummary: some ParameterSummary { Summary("Get a link to \(\.$path)") }

    @MainActor func perform() async throws -> some IntentResult & ReturnsValue<URL> {
        let id = try IntentLibrary.existing(path)
        var link = URLComponents()
        link.scheme = "margin"
        link.host = "open"
        link.queryItems = [URLQueryItem(name: "path", value: id)]
        guard let url = link.url else { throw IntentFailure.badPath(path) }
        return .result(value: url)
    }
}

struct ListMarginDocuments: AppIntent {
    static let title: LocalizedStringResource = "Find Documents"
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    static let description = IntentDescription("Lists the documents in your Margin library (paths, newest first), optionally only those matching a search — the same search language as in Margin.")

    @Parameter(title: "Matching") var query: String?

    static var parameterSummary: some ParameterSummary { Summary("Find documents matching \(\.$query)") }

    @MainActor func perform() async throws -> some IntentResult & ReturnsValue<[String]> {
        try IntentLibrary.refuseIfLocked()
        let library = IntentLibrary.library
        let compiled = SearchQuery(query ?? "")
        let docs = try libraryStep { try library.tree() }.filter { $0.isFile && LibraryPath.isText($0.name) }.sorted { $0.modifiedMs > $1.modifiedMs }
        let matching = docs.filter { node in
            compiled.isEmpty || compiled.matches(SearchDocument(name: node.name, text: (try? library.read(node.id)) ?? "", tags: []))
        }
        return .result(value: matching.map(\.id))
    }
}

// MARK: - Ready-made shortcuts

struct MarginShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: NewMarginDocument(), phrases: ["New document in \(.applicationName)", "Write in \(.applicationName)"],
                    shortTitle: "New Document", systemImageName: "square.and.pencil")
        AppShortcut(intent: SearchMargin(), phrases: ["Search \(.applicationName)"], shortTitle: "Search", systemImageName: "magnifyingglass")
    }
}

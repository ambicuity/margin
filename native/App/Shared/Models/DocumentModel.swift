import MarginKit
import Observation
import SwiftUI

/// The open document: its text, kept saved. Saves a moment after typing stops, when another
/// document opens, and when the app goes to the background.
@Observable
final class DocumentModel {
    /// `-MarginAutosaveSeconds <n>` (development): UI tests hold the autosave back to check that
    /// a rename or a move saves what is being written first.
    static let autosaveDelay: Duration = {
        let seconds = UserDefaults.standard.double(forKey: "MarginAutosaveSeconds")
        return seconds > 0 ? .seconds(seconds) : .milliseconds(800)
    }()

    let id: String
    private let library: Library
    private(set) var savedText = ""
    var text = "" {
        didSet {
            guard isLoaded, text != oldValue else { return }
            scheduleSave()
        }
    }
    /// Whether the file's text is here to edit. Nothing is ever saved before it is: a document
    /// that couldn't be read must not be written over.
    private(set) var isLoaded = false
    /// Why the document couldn't be opened (missing, unreadable, or not UTF-8 text).
    private(set) var loadProblem: String?
    private(set) var problem: String?
    /// The saved versions, newest first — read when Version History asks (`refreshVersions`).
    private(set) var versions: [DocumentVersion] = []
    /// Who wrote what: `.margin/authors/…` beside the document (shared with the Tauri app).
    var authors: [AuthorSpan] = [] {
        didSet { if isLoaded, authors != oldValue { scheduleSave() } }
    }
    private var savedAuthors: [AuthorSpan] = []
    private var pendingSave: Task<Void, Never>?
    /// The text as it was opened: kept as a version before the first change, if there is none yet.
    private var baseline: String?
    /// Set while the library renames, moves or trashes this document: the file at `id` is going
    /// away, and a late save must not bring it back under its old name.
    @ObservationIgnored var isRetired = false
    @ObservationIgnored private var didTryLoad = false

    /// Reads nothing: SwiftUI builds this with every render of the window. `load()` reads the file.
    init(id: String, library: Library) {
        self.id = id
        self.library = library
    }

    /// Reads the document, once. A file that can't be read as UTF-8 text stays closed; a failed
    /// read isn't tried again by itself (`retryLoad` — the Try Again button).
    func load() {
        guard !isLoaded, !didTryLoad else { return }
        didTryLoad = true
        do {
            let loaded = try library.readForEditing(id)
            savedText = loaded
            text = loaded
            baseline = loaded
            authors = library.authors(of: id, text: loaded)
            savedAuthors = authors
            loadProblem = nil
            isLoaded = true
        } catch {
            loadProblem = error.localizedDescription
        }
    }

    func retryLoad() {
        didTryLoad = false
        load()
    }

    var title: String { LibraryPath.title(of: LibraryPath.name(of: id)) }
    var words: Int { TextStats.words(text) }
    var hasUnsavedChanges: Bool { isLoaded && (text != savedText || authors != savedAuthors) }

    private func scheduleSave() {
        pendingSave?.cancel()
        pendingSave = Task { [weak self] in
            try? await Task.sleep(for: Self.autosaveDelay)
            guard !Task.isCancelled else { return }
            self?.save()
        }
    }

    /// Writes the text now, if it changed. False when there is still something unsaved afterwards
    /// (the write failed: `problem` says why).
    @discardableResult
    func save() -> Bool {
        pendingSave?.cancel()
        guard hasUnsavedChanges, !isRetired else { return !hasUnsavedChanges }
        do {
            keepOutsideChange()
            try library.write(id, text)
            // The marks are saved with the text they describe (their hash is of this text).
            try library.writeAuthors(authors, of: id, text: text)
            savedText = text
            savedAuthors = authors
            problem = nil
            keepVersionIfDue()
            return true
        } catch {
            problem = error.localizedDescription
            return false
        }
    }

    /// Another app (or another device, through a synced folder) changed the file while there
    /// were unsaved changes here: what it wrote is kept as a version before this save replaces it.
    private func keepOutsideChange() {
        guard let disk = try? library.readForEditing(id), disk != savedText, disk != text else { return }
        _ = try? library.snapshot(id, text: disk)
    }

    /// The Tauri app's rule: the text as it was before the first change, then the current text at
    /// most every two minutes (`VersionPolicy`).
    private func keepVersionIfDue() {
        let stamps = library.versionStamps(of: id)
        if stamps.isEmpty, let baseline, baseline != text {
            _ = try? library.snapshot(id, text: baseline)
        }
        baseline = nil
        if VersionPolicy.isDue(latestMs: library.versionStamps(of: id).first) {
            _ = try? library.snapshot(id, text: text)
        }
    }

    /// Reads the versions (and counts their words) for Version History.
    func refreshVersions() {
        versions = (try? library.versions(of: id)) ?? []
    }

    func versionText(_ version: DocumentVersion) -> String? {
        try? library.version(of: id, ms: version.ms)
    }

    /// Brings an earlier version back; what was there is kept as a version first.
    func restore(_ version: DocumentVersion) {
        // A version that can't be read restores nothing (never an empty document).
        guard isLoaded, let earlier = versionText(version) else {
            problem = String(localized: "This version could not be read.")
            return
        }
        save()
        _ = try? library.snapshot(id, text: text)
        // Nobody knows who wrote an earlier version's text: its marks start empty.
        authors = []
        text = earlier
        save()
        refreshVersions()
    }

    /// Takes the file's text when another app changed it and nothing here is unsaved.
    func reloadFromDisk() {
        guard isLoaded, !hasUnsavedChanges, let disk = try? library.readForEditing(id), disk != savedText else { return }
        savedText = disk
        text = disk
        authors = library.authors(of: id, text: disk)
        savedAuthors = authors
    }

    /// Ticks or unticks the task on `line` (0-based), from the preview.
    func toggleTask(onLine line: Int) {
        var lines = text.components(separatedBy: "\n")
        guard lines.indices.contains(line) else { return }
        let current = lines[line]
        if let range = current.range(of: "[ ]") {
            lines[line] = current.replacingCharacters(in: range, with: "[x]")
        } else if let range = current.range(of: "[x]") ?? current.range(of: "[X]") {
            lines[line] = current.replacingCharacters(in: range, with: "[ ]")
        } else {
            return
        }
        text = lines.joined(separator: "\n")
    }
}

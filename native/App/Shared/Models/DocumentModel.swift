import MarginKit
import Observation
import SwiftUI

/// The open document: its text, kept saved. Saves a moment after typing stops, when another
/// document opens, and when the app goes to the background.
@Observable
final class DocumentModel {
    static let autosaveDelay: Duration = .milliseconds(800)

    let id: String
    private let library: Library
    private(set) var savedText: String
    var text: String {
        didSet {
            guard text != oldValue else { return }
            scheduleSave()
        }
    }
    private(set) var problem: String?
    private(set) var versions: [DocumentVersion] = []
    /// Who wrote what: `.margin/authors/…` beside the document (shared with the Tauri app).
    var authors: [AuthorSpan] = [] {
        didSet { if authors != oldValue { scheduleSave() } }
    }
    private var savedAuthors: [AuthorSpan] = []
    private var pendingSave: Task<Void, Never>?
    /// The text as it was opened: kept as a version before the first change, if there is none yet.
    private var baseline: String?

    init(id: String, library: Library) {
        self.id = id
        self.library = library
        let loaded = (try? library.read(id)) ?? ""
        savedText = loaded
        text = loaded
        baseline = loaded
        versions = (try? library.versions(of: id)) ?? []
        authors = library.authors(of: id, text: loaded)
        savedAuthors = authors
    }

    var title: String { LibraryPath.title(of: LibraryPath.name(of: id)) }
    var words: Int { TextStats.words(text) }
    var hasUnsavedChanges: Bool { text != savedText || authors != savedAuthors }

    private func scheduleSave() {
        pendingSave?.cancel()
        pendingSave = Task { [weak self] in
            try? await Task.sleep(for: Self.autosaveDelay)
            guard !Task.isCancelled else { return }
            self?.save()
        }
    }

    /// Writes the text now, if it changed.
    func save() {
        pendingSave?.cancel()
        guard hasUnsavedChanges else { return }
        do {
            try library.write(id, text)
            // The marks are saved with the text they describe (their hash is of this text).
            try library.writeAuthors(authors, of: id, text: text)
            savedText = text
            savedAuthors = authors
            problem = nil
            keepVersionIfDue()
        } catch {
            problem = error.localizedDescription
        }
    }

    /// The Tauri app's rule: the text as it was before the first change, then the current text at
    /// most every two minutes (`VersionPolicy`).
    private func keepVersionIfDue(force: Bool = false) {
        if versions.isEmpty, let baseline, baseline != text {
            _ = try? library.snapshot(id, text: baseline)
        }
        baseline = nil
        let latest = (try? library.versions(of: id))?.first?.ms
        if force || VersionPolicy.isDue(latestMs: latest) {
            _ = try? library.snapshot(id, text: text)
        }
        versions = (try? library.versions(of: id)) ?? []
    }

    func versionText(_ version: DocumentVersion) -> String {
        (try? library.version(of: id, ms: version.ms)) ?? ""
    }

    /// Brings an earlier version back; what was there is kept as a version first.
    func restore(_ version: DocumentVersion) {
        let earlier = versionText(version)
        save()
        _ = try? library.snapshot(id, text: text)
        // Nobody knows who wrote an earlier version's text: its marks start empty.
        authors = []
        text = earlier
        save()
        versions = (try? library.versions(of: id)) ?? []
    }

    /// Takes the file's text when another app changed it and nothing here is unsaved.
    func reloadFromDisk() {
        guard !hasUnsavedChanges, let disk = try? library.read(id), disk != savedText else { return }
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

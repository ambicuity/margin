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
    private var pendingSave: Task<Void, Never>?

    init(id: String, library: Library) {
        self.id = id
        self.library = library
        let loaded = (try? library.read(id)) ?? ""
        savedText = loaded
        text = loaded
    }

    var title: String { LibraryPath.title(of: LibraryPath.name(of: id)) }
    var words: Int { TextStats.words(text) }
    var hasUnsavedChanges: Bool { text != savedText }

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
            savedText = text
            problem = nil
        } catch {
            problem = error.localizedDescription
        }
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

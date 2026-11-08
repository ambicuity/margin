import MarginKit
import SwiftUI

/// Files coming into and going out of the library: Import… and dropped files, images in a
/// document, library archives, the sample documents and choosing the library folder — the
/// Tauri app's rules (MarginKit's `importFile`, `saveImage`, `writeArchive`, `restoreArchive`,
/// `Samples`). Files picked or dropped from elsewhere may be outside Margin's reach on iOS until
/// opened for it, so each is opened (security scope) while it's read.
extension LibraryModel {
    /// Where imported files go: the folder shown, else the open document's folder, else the top.
    var importFolder: String {
        if let folder = place.folder { return folder }
        return selection.map(LibraryPath.parent(of:)) ?? ""
    }

    /// File ▸ Import… and files dropped on the list. One file that fails doesn't stop the others;
    /// it's named in the message. Returns the library paths added.
    @discardableResult
    func importFiles(_ urls: [URL], into folder: String? = nil) async -> [String] {
        let folder = folder ?? importFolder
        let library = self.library
        let outcome = await Task.detached(priority: .userInitiated) { () -> (added: [String], failed: [String]) in
            var added: [String] = [], failed: [String] = []
            for url in urls {
                let opened = url.startAccessingSecurityScopedResource()
                defer { if opened { url.stopAccessingSecurityScopedResource() } }
                do {
                    added.append(try library.importFile(url, into: folder))
                } catch {
                    failed.append(String(localized: "Couldn’t import “\(url.lastPathComponent)”: \(error.localizedDescription)"))
                }
            }
            return (added, failed)
        }.value
        await reload()
        if let failure = outcome.failed.first {
            problem = failure
        } else if outcome.added.count == 1, let only = outcome.added.first {
            notice = String(localized: "Imported “\(LibraryPath.name(of: only))”")
        } else if outcome.added.count > 1 {
            notice = String(localized: "Imported \(outcome.added.count) files")
        }
        return outcome.added
    }

    /// Images picked, dropped or pasted into a document: saved beside it (names free across the
    /// library); returns their names for the `/name` lines. A file that isn't an image is named.
    func saveImages(_ urls: [URL], nextTo document: String) async -> [String] {
        var names: [String] = []
        for url in urls {
            let ext = LibraryPath.split(url.lastPathComponent).ext.dropFirst().lowercased()
            guard Library.imageExtensions.contains(ext) else {
                problem = String(localized: "“\(url.lastPathComponent)” isn’t an image Margin can show (JPEG, PNG, GIF or WebP)")
                continue
            }
            let opened = url.startAccessingSecurityScopedResource()
            defer { if opened { url.stopAccessingSecurityScopedResource() } }
            do {
                let data = try Data(contentsOf: url)
                guard data.count <= Library.maxImportSize else { throw ImportError.tooLarge(url.lastPathComponent) }
                names.append(try library.saveImage(data, named: url.lastPathComponent, nextTo: document))
            } catch {
                problem = String(localized: "Couldn’t insert “\(url.lastPathComponent)”") + "\n" + error.localizedDescription
            }
        }
        await reload()
        return names
    }

    /// An image pasted as data (a screenshot, a copied picture), saved beside the document as PNG.
    func saveImage(_ data: Data, nextTo document: String) async -> String? {
        do {
            let name = try library.saveImage(data, named: "image.png", nextTo: document)
            await reload()
            return name
        } catch {
            problem = error.localizedDescription
            return nil
        }
    }

    /// File ▸ Export Library Archive…: writes the archive to a temporary file to hand to the
    /// system's Save sheet; nil (and a message) when it couldn't.
    func makeArchive() async -> URL? {
        let library = self.library
        let name = String(localized: "Margin Library") + " " + Date().formatted(.iso8601.year().month().day()) + ".zip"
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true).appendingPathComponent(name)
        let result = await Task.detached(priority: .userInitiated) { () -> Result<Int, Error> in
            Result {
                try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
                return try library.writeArchive(to: url)
            }
        }.value
        switch result {
        case .success: return url
        case .failure(let error):
            problem = error.localizedDescription
            return nil
        }
    }

    /// File ▸ Restore Library Archive…: into a new "Restored …" folder, which is then shown.
    func restoreArchive(_ url: URL) async {
        let library = self.library
        let result = await Task.detached(priority: .userInitiated) { () -> Result<String, Error> in
            let opened = url.startAccessingSecurityScopedResource()
            defer { if opened { url.stopAccessingSecurityScopedResource() } }
            return Result { try library.restoreArchive(url) }
        }.value
        await reload()
        switch result {
        case .success(let folder):
            place = .folder(folder)
            notice = String(localized: "Restored into “\(folder)”")
        case .failure(let error):
            problem = error.localizedDescription
        }
    }

    /// Settings ▸ Library ▸ Restore Sample Documents: writes the samples that are missing.
    func restoreSamples() async {
        do {
            try Samples.seed(library, welcome: Welcome.text)
            notice = String(localized: "Sample documents restored")
        } catch {
            problem = String(localized: "Couldn’t restore the sample documents")
        }
        await reload()
    }

    /// Settings ▸ Library ▸ Choose…: the picked folder becomes the library from now on.
    func chooseRoot(_ url: URL) async {
        do {
            let root = try LibraryLocation.choose(url)
            LibraryLocation.prepare(root)
            await switchRoot(to: root)
        } catch {
            problem = String(localized: "Couldn’t open that folder")
        }
    }

    /// Settings ▸ Library ▸ Use Default Folder.
    func useDefaultRoot() async {
        let root = LibraryLocation.useDefault()
        LibraryLocation.prepare(root)
        await switchRoot(to: root)
    }
}

extension EditorController {
    /// `/name` lines for images, on their own line at `at` (else the caret); one Undo removes them.
    func insertEmbeds(_ names: [String], at: Int? = nil) {
        guard !names.isEmpty, let textView else { return }
        #if os(macOS)
        let text = textView.string
        let caret = textView.selectedRange().location
        #else
        let text = textView.text ?? ""
        let caret = textView.selectedRange.location
        #endif
        let insertion = EmbedInsertion(text, at: at ?? caret, names: names)
        apply(TextEdit(range: NSRange(location: insertion.from, length: 0), replacement: insertion.insert,
                       selection: NSRange(location: insertion.caret, length: 0)))
    }
}

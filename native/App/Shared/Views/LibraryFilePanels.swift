import MarginKit
import SwiftUI
import UniformTypeIdentifiers

/// The file panels the library's commands open (the system's own: Open and Save on the Mac,
/// the Files browser on iOS).
enum FileRequest: Equatable {
    case importFiles, restoreArchive, exportArchive, chooseFolder

    var contentTypes: [UTType] {
        switch self {
        case .importFiles: Self.importTypes
        case .restoreArchive: [.zip]
        case .chooseFolder: [.folder]
        case .exportArchive: []
        }
    }

    /// What Import… takes: Markdown and text, CSV, Word, RTF, Word 97, OpenDocument, images.
    static let importTypes: [UTType] = {
        let extensions = Library.plainExtensions.union(Library.imageExtensions).union(OfficeImport.extensions).union(["docx"])
        return extensions.sorted().compactMap { UTType(filenameExtension: $0) } + [.plainText, .image]
    }()
}

/// A library archive handed to the system's Save sheet, read from the temporary file it was
/// written to (not held in memory).
struct ArchiveFile: FileDocument {
    static let readableContentTypes: [UTType] = [.zip]
    let url: URL

    init(url: URL) { self.url = url }
    init(configuration: ReadConfiguration) throws { throw CocoaError(.fileReadUnsupportedScheme) }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        try FileWrapper(url: url, options: .immediate)
    }
}

extension View {
    /// Shows the file panel `request` asks for and carries out the library's side of it.
    func libraryFilePanels(_ request: Binding<FileRequest?>, library: LibraryModel) -> some View {
        modifier(LibraryFilePanels(request: request, library: library))
    }
}

private struct LibraryFilePanels: ViewModifier {
    @Binding var request: FileRequest?
    let library: LibraryModel
    @State private var archive: ArchiveFile?
    /// The request the open panel is showing (kept while it's up, for its content types).
    @State private var opening: FileRequest = .importFiles

    func body(content: Content) -> some View {
        content
            // One importer for every request: SwiftUI shows only one per view.
            .fileImporter(isPresented: Binding(get: { request != nil && request != .exportArchive }, set: { if !$0 { request = nil } }),
                          allowedContentTypes: (request ?? opening).contentTypes,
                          allowsMultipleSelection: (request ?? opening) == .importFiles) { result in
                let kind = opening
                request = nil
                guard case .success(let urls) = result, !urls.isEmpty else { return }
                Task {
                    switch kind {
                    case .importFiles: await library.importFiles(urls)
                    case .restoreArchive: await library.restoreArchive(urls[0])
                    case .chooseFolder: await library.chooseRoot(urls[0])
                    case .exportArchive: break
                    }
                }
            }
            .onChange(of: request) { _, new in
                if let new { opening = new }
                // Called off (Margin locked) while the archive was waiting to be saved.
                if new == nil, archive != nil { finishExport() }
                if new == .exportArchive {
                    Task {
                        let made = await library.makeArchive().map(ArchiveFile.init)
                        archive = made
                        // Failed, or called off meanwhile (Margin locked): nothing to save.
                        if made == nil { request = nil } else if request != .exportArchive { finishExport() }
                    }
                }
            }
            .fileExporter(isPresented: Binding(get: { archive != nil }, set: { if !$0 { finishExport() } }),
                          document: archive, contentType: .zip,
                          defaultFilename: archive?.url.lastPathComponent) { result in
                if case .success = result { library.notice = String(localized: "Library archive saved") }
                if case .failure(let error) = result { library.problem = error.localizedDescription }
                finishExport()
            }
    }

    private func finishExport() {
        if let archive { try? FileManager.default.removeItem(at: archive.url.deletingLastPathComponent()) }
        archive = nil
        request = nil
    }
}

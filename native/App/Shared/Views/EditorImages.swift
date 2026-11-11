import MarginKit
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// Images in a document: Insert Image… (the system's file panel), a photo from the library on
/// iPhone and iPad, and files dropped or pasted on the text. Images are saved beside the
/// document (names free across the library) and written as `/name` lines on their own line;
/// documents dropped on the text come into its folder. The Tauri app's rules.
extension View {
    func imageInsertion(isPresented: Binding<Bool>, document: String, controller: EditorController, library: LibraryModel) -> some View {
        modifier(ImageInsertion(isPresented: isPresented, document: document, controller: controller, library: library))
    }
}

private struct ImageInsertion: ViewModifier {
    @Binding var isPresented: Bool
    let document: String
    let controller: EditorController
    let library: LibraryModel

    func body(content: Content) -> some View {
        content
            .fileImporter(isPresented: $isPresented, allowedContentTypes: [.image], allowsMultipleSelection: true) { result in
                guard case .success(let urls) = result else { return }
                Task { controller.insertEmbeds(await library.saveImages(urls, nextTo: document)) }
            }
            .onAppear { connect() }
            .onChange(of: document) { _, _ in connect() }
    }

    /// What the text view does with files and image data dropped or pasted on it.
    private func connect() {
        let (document, controller, library) = (document, controller, library)
        controller.receiveFiles = { urls, at in
            let images = urls.filter { Library.imageExtensions.contains(LibraryPath.split($0.lastPathComponent).ext.dropFirst().lowercased()) }
            let others = urls.filter { !images.contains($0) }
            Task {
                if !images.isEmpty { controller.insertEmbeds(await library.saveImages(images, nextTo: document), at: at) }
                if !others.isEmpty { await library.importFiles(others, into: LibraryPath.parent(of: document)) }
            }
        }
        controller.dropFailed = { name, error in
            library.problem = String(localized: "Couldn’t import “\(name)”: \(error?.localizedDescription ?? String(localized: "it couldn’t be read"))")
        }
        controller.receiveImage = { data in
            Task {
                if let name = await library.saveImage(data, nextTo: document) { controller.insertEmbeds([name]) }
            }
        }
    }
}

#if os(iOS)
/// Insert Photo…: a picture from the photo library, saved beside the document as JPEG (HEIC
/// photos included) and inserted at the caret.
struct PhotoInsertButton: View {
    @Environment(LibraryModel.self) private var library
    let document: String
    let controller: EditorController
    @State private var item: PhotosPickerItem?

    var body: some View {
        PhotosPicker(selection: $item, matching: .images, preferredItemEncoding: .compatible) {
            Label("Insert Photo…", systemImage: "photo.on.rectangle")
        }
        .onChange(of: item) { _, picked in
            guard let picked else { return }
            item = nil
            Task {
                guard let data = try? await picked.loadTransferable(type: Data.self),
                      let jpeg = UIImage(data: data)?.jpegData(compressionQuality: 0.85) else {
                    library.problem = String(localized: "Couldn’t insert “\(String(localized: "Photo"))”")
                    return
                }
                do {
                    let name = try library.library.saveImage(jpeg, named: "Photo.jpg", nextTo: document)
                    await library.reload()
                    controller.insertEmbeds([name])
                } catch {
                    library.problem = error.localizedDescription
                }
            }
        }
    }
}
#endif

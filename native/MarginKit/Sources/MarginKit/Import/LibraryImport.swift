import Foundation

/// File ▸ Import…, and files dropped on the library: the Tauri app's rules
/// (src/features/palette/importFiles.ts, importDocument.ts).
/// - Images are copied in as they are (to show as `/name.ext` content blocks).
/// - Text files (Markdown, plain text, CSV) are copied in as they are.
/// - Word, RTF, Word 97 and OpenDocument become Markdown documents named after the file; a
///   Word file's images are saved beside it as "<Name>-1.png"…, names free across the whole
///   library, because content blocks find a file by its name.
/// Nothing is ever overwritten: a taken name gets a number ("report 2.md").
extension Library {
    public static let imageExtensions: Set<String> = ["png", "jpg", "jpeg", "gif", "webp"]
    public static let plainExtensions: Set<String> = ["md", "markdown", "txt", "text", "csv", "tsv"]
    /// Larger files are refused (the Tauri app's limit).
    public static let maxImportSize = 50 * 1024 * 1024

    /// Whether File ▸ Import… takes this file.
    public static func canImport(_ name: String) -> Bool {
        let ext = LibraryPath.split(name).ext.dropFirst().lowercased()
        return imageExtensions.contains(ext) || plainExtensions.contains(ext) || ext == "docx" || OfficeImport.extensions.contains(ext)
    }

    /// Brings `url` into `folder`; returns the library path of what was added.
    @discardableResult
    public func importFile(_ url: URL, into folder: String) throws -> String {
        let name = url.lastPathComponent
        let (stem, dotExt) = LibraryPath.split(name)
        let ext = dotExt.dropFirst().lowercased()
        guard Self.canImport(name) else { throw ImportError.unsupported(ext) }
        let dir = try existingFolder(folder)
        let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        guard size <= Self.maxImportSize else { throw ImportError.tooLarge(name) }
        let data = try Data(contentsOf: url)
        guard data.count <= Self.maxImportSize else { throw ImportError.tooLarge(name) }

        if Self.imageExtensions.contains(ext) || Self.plainExtensions.contains(ext) {
            try LibraryPath.validate(name: name)
            let free = LibraryPath.unique(name, in: dir)
            let rel = LibraryPath.join(folder, free)
            try writeAtomic(dir.appendingPathComponent(free), data)
            return rel
        }
        let markdown: String
        if ext == "docx" {
            var taken = allNames()
            markdown = try DocxImport.markdown(from: data) { bytes, imageExt in
                var n = 1
                while taken.contains("\(stem)-\(n).\(imageExt)".lowercased()) { n += 1 }
                let imageName = "\(stem)-\(n).\(imageExt)"
                taken.insert(imageName.lowercased())
                try writeAtomic(dir.appendingPathComponent(imageName), bytes)
                return imageName
            }
        } else {
            markdown = try OfficeImport.markdown(from: data, ext: ext)
        }
        return try createFile(in: folder, named: stem + ".md", text: markdown).id
    }

    /// Every file and folder name in the library (lowercased), `.margin` left out.
    func allNames() -> Set<String> {
        var names = Set<String>()
        guard let walk = fm.enumerator(at: root, includingPropertiesForKeys: nil) else { return names }
        for case let url as URL in walk {
            if url.lastPathComponent == LibraryPath.marginFolder { walk.skipDescendants(); continue }
            names.insert(url.lastPathComponent.lowercased())
        }
        return names
    }
}

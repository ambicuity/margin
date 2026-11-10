import Foundation

/// What a content block ("/margin.png" on its own line) brings into an export.
public enum EmbedContent: Equatable, Sendable {
    case image(Data, mimeType: String)
    case table(header: [String], rows: [[String]])
    case document([MarkdownBlock])
    case missing
}

extension Library {
    /// Where a content block's file is: next to the document, at the library's top, else
    /// anywhere in the library by name — and never outside it (no `..`, no link leading out).
    /// The preview and every export look here.
    public func locateEmbed(_ name: String, from documentRel: String) -> URL? {
        let candidates = [LibraryPath.join(LibraryPath.parent(of: documentRel), name), name]
        if let found = candidates.compactMap({ try? LibraryPath.resolve($0, in: root) }).first(where: { fm.fileExists(atPath: $0.path) }) { return found }
        let wanted = LibraryPath.name(of: name)
        guard !wanted.isEmpty, wanted != "..", wanted != "." else { return nil }
        let walk = fm.enumerator(at: root, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles])
        while let next = walk?.nextObject() as? URL {
            if next.lastPathComponent == wanted, !LibraryPath.escapesRoot(root, next) { return next }
        }
        return nil
    }

    /// Finds a content block: next to the document, at the library's top, else anywhere by name.
    public func embed(_ name: String, from documentRel: String, depth: Int = 0) -> EmbedContent {
        let url = locateEmbed(name, from: documentRel)
        guard let url, let data = try? Data(contentsOf: url) else { return .missing }
        switch url.pathExtension.lowercased() {
        case "png": return .image(data, mimeType: "image/png")
        case "jpg", "jpeg": return .image(data, mimeType: "image/jpeg")
        case "gif": return .image(data, mimeType: "image/gif")
        case "webp": return .image(data, mimeType: "image/webp")
        case "heic": return .image(data, mimeType: "image/heic")
        case "csv":
            let rows = CSV.rows(String(decoding: data, as: UTF8.self))
            guard let header = rows.first else { return .missing }
            return .table(header: header, rows: Array(rows.dropFirst()))
        case "md", "markdown", "txt":
            // A document can embed documents, two levels deep at most (no loops).
            return depth < 2 ? .document(MarkdownParser.blocks(String(decoding: data, as: UTF8.self))) : .missing
        default:
            return .missing
        }
    }
}

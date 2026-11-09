import Foundation

/// What a content block ("/margin.png" on its own line) brings into an export.
public enum EmbedContent: Equatable, Sendable {
    case image(Data, mimeType: String)
    case table(header: [String], rows: [[String]])
    case document([MarkdownBlock])
    case missing
}

extension Library {
    /// Finds a content block: next to the document, at the library's top, else anywhere by name.
    public func embed(_ name: String, from documentRel: String, depth: Int = 0) -> EmbedContent {
        let candidates = [LibraryPath.join(LibraryPath.parent(of: documentRel), name), name]
        var url = candidates.compactMap { try? LibraryPath.resolve($0, in: root) }.first { fm.fileExists(atPath: $0.path) }
        if url == nil {
            let wanted = LibraryPath.name(of: name)
            let walk = fm.enumerator(at: root, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles])
            while let next = walk?.nextObject() as? URL {
                // Only a file of the library itself: never through a link that leads out of it.
                if next.lastPathComponent == wanted, !LibraryPath.escapesRoot(root, next) { url = next; break }
            }
        }
        guard let url, let data = try? Data(contentsOf: url) else { return .missing }
        switch url.pathExtension.lowercased() {
        case "png": return .image(data, mimeType: "image/png")
        case "jpg", "jpeg": return .image(data, mimeType: "image/jpeg")
        case "gif": return .image(data, mimeType: "image/gif")
        case "webp": return .image(data, mimeType: "image/webp")
        case "heic": return .image(data, mimeType: "image/heic")
        case "csv":
            let rows = String(decoding: data, as: UTF8.self).split(whereSeparator: \.isNewline)
                .map { $0.split(separator: ",", omittingEmptySubsequences: false).map { $0.trimmingCharacters(in: .whitespaces) } }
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

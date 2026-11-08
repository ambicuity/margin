import MarginKit
import SwiftUI

/// What the document list shows: a folder of the library, a smart folder, or a hashtag.
enum Place: Hashable, Codable {
    case folder(String)
    case recents
    case trash
    case tag(String)
    /// A saved search (meta.json's smart_folders, shared with the Tauri app).
    case smart(String)

    static let library = Place.folder("")

    var folder: String? {
        if case .folder(let rel) = self { return rel }
        return nil
    }

    var symbol: String {
        switch self {
        case .folder(""): "books.vertical"
        case .folder: "folder"
        case .recents: "clock"
        case .trash: "trash"
        case .tag: "number"
        case .smart: "gearshape.2"
        }
    }

    func title(libraryName: String) -> String {
        switch self {
        case .folder(""): libraryName
        case .folder(let rel): LibraryPath.name(of: rel)
        case .recents: String(localized: "Recents")
        case .trash: String(localized: "Trash")
        case .tag(let tag): "#\(tag)"
        case .smart(let name): name
        }
    }
}

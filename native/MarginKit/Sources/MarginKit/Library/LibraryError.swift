import Foundation

/// What can go wrong with the library, in words a writer can act on.
public enum LibraryError: Error, Equatable, LocalizedError, Sendable {
    case invalidPath(String)
    case outsideLibrary(String)
    case invalidName(String)
    case missing(String)
    case notInTrash
    case io(String)

    public var errorDescription: String? {
        switch self {
        case .invalidPath(let path): "Invalid path “\(path)”"
        case .outsideLibrary(let path): "“\(path)” points outside the library"
        case .invalidName(let name): name.trimmingCharacters(in: .whitespaces).isEmpty ? "Name can’t be empty" : "“\(name)” isn’t a valid name"
        case .missing(let path): "“\(path)” doesn’t exist"
        case .notInTrash: "That item is no longer in the trash"
        case .io(let message): message
        }
    }
}

import Foundation

/// What can go wrong with the library, in words a writer can act on.
public enum LibraryError: Error, Equatable, LocalizedError, Sendable {
    case invalidPath(String)
    case outsideLibrary(String)
    case invalidName(String)
    case missing(String)
    case notInTrash
    case notUTF8(String)
    case io(String)

    public var errorDescription: String? {
        switch self {
        case .invalidPath(let path): .kit("Invalid path “\(path)”")
        case .outsideLibrary(let path): .kit("“\(path)” points outside the library")
        case .invalidName(let name): name.trimmingCharacters(in: .whitespaces).isEmpty ? .kit("Name can’t be empty") : .kit("“\(name)” isn’t a valid name")
        case .missing(let path): .kit("“\(path)” doesn’t exist")
        case .notUTF8(let name): .kit("“\(name)” isn’t UTF-8 text, so Margin won’t open it (to avoid damaging it)")
        case .notInTrash: .kit("That item is no longer in the trash")
        case .io(let message): message
        }
    }
}

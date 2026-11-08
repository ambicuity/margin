import Foundation

/// Why a file couldn't come into the library (the Tauri app's messages and translations).
public enum ImportError: Error, Equatable, LocalizedError {
    /// The file isn't what its name says (a .docx that isn't a zip of Word XML, an .rtf without `{\rtf`…).
    case notValid(String)
    /// Margin doesn't import this kind of file.
    case unsupported(String)
    /// .doc and .odt are read by the Mac's text system only.
    case needsMac(String)
    /// Past 50 MB (the Tauri app's limit).
    case tooLarge(String)

    public static let notWord = ImportError.notValid("docx")

    public var errorDescription: String? {
        switch self {
        case .notValid(let ext): .kit("This file isn’t a valid .\(ext) document, or it is damaged")
        case .unsupported(let ext): .kit("Margin can’t convert .\(ext) files")
        case .needsMac(let ext): .kit("Importing .\(ext) files needs the desktop app")
        case .tooLarge(let name): .kit("“\(name)” is too large to import (the limit is 50 MB)")
        }
    }
}

import Foundation
import MarginKit

/// Where the library is. Default: `~/Documents/Margin` on the Mac (the Tauri app's library too),
/// the app's own `Documents/Margin` on iPhone and iPad (visible in the Files app). The launch
/// argument `-MarginLibraryPath <folder>` points the app at another folder (tests, demos).
enum LibraryLocation {
    static let argument = "MarginLibraryPath"

    static func root(arguments: [String] = ProcessInfo.processInfo.arguments) -> URL {
        if let i = arguments.firstIndex(of: "-\(argument)"), i + 1 < arguments.count {
            return URL(fileURLWithPath: arguments[i + 1], isDirectory: true)
        }
        let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        return documents.appendingPathComponent("Margin", isDirectory: true)
    }

    /// `-MarginOpen <path>`: a document to open at launch (tests, demos).
    static func documentToOpen(arguments: [String] = ProcessInfo.processInfo.arguments) -> String? {
        guard let i = arguments.firstIndex(of: "-MarginOpen"), i + 1 < arguments.count else { return nil }
        return arguments[i + 1]
    }

    /// `-MarginLink <url>`: a margin:// link to carry out at launch, through the same router as a
    /// link from another app (tests, demos).
    static func linkAtLaunch(arguments: [String] = ProcessInfo.processInfo.arguments) -> URL? {
        guard let i = arguments.firstIndex(of: "-MarginLink"), i + 1 < arguments.count else { return nil }
        return URL(string: arguments[i + 1])
    }

    /// Creates the folder, and gives an empty one a Welcome document.
    static func prepare(_ root: URL) {
        let fm = FileManager.default
        try? fm.createDirectory(at: root, withIntermediateDirectories: true)
        let visible = (try? fm.contentsOfDirectory(atPath: root.path).filter { !$0.hasPrefix(".") }) ?? []
        guard visible.isEmpty else { return }
        try? Library(root: root).write("Welcome.md", Welcome.text)
    }
}

/// The first document in a new library: Margin in a few lines, for this device.
enum Welcome {
    static var text: String {
        #if os(macOS)
        let organize = "Places, Recents, Trash and #tags are in the sidebar. ⌘N starts a document; ⌘R shows the preview; ⌘B, ⌘I and ⌘K make bold, italic and links."
        #else
        let organize = "Places, Recents, Trash and #tags are on the first screen. The compose button starts a document; ▶ shows the preview; the bar above the keyboard does headings, bold, italic, lists and links."
        #endif
        return """
        # Welcome to Margin

        Margin is a quiet place to write. Plain text in, beautiful pages out. Every document is an ordinary file in your library folder.

        ## Write
        \(organize)

        - [x] Write plain text
        - [ ] See it typeset in the preview

        > Select a word and press the bold or italic button.

        #guide
        """
    }
}

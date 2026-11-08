import Foundation
import MarginKit

/// Where the library is. Default: `~/Documents/Margin` on the Mac (the Tauri app's library too),
/// the app's own `Documents/Margin` on iPhone and iPad (visible in the Files app). The launch
/// argument `-MarginLibraryPath <folder>` points the app at another folder (tests, demos).
enum LibraryLocation {
    static let argument = "MarginLibraryPath"

    static let bookmarkKey = "libraryBookmark"

    /// The library: the launch argument's folder, else the one chosen in Settings ▸ Library
    /// (a bookmark, so it's found again after a move or a rename — and, on iOS, opened again
    /// for Margin, as a folder in Files or iCloud Drive must be), else the default.
    static func root(arguments: [String] = ProcessInfo.processInfo.arguments) -> URL {
        if let i = arguments.firstIndex(of: "-\(argument)"), i + 1 < arguments.count {
            return URL(fileURLWithPath: arguments[i + 1], isDirectory: true)
        }
        return chosen() ?? defaultRoot
    }

    static var defaultRoot: URL {
        let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        return documents.appendingPathComponent("Margin", isDirectory: true)
    }

    /// Whether a launch argument sets the library (then Settings can't change it).
    static var isFixedByArgument: Bool { ProcessInfo.processInfo.arguments.contains("-\(argument)") }

    /// The folder chosen in Settings, opened for Margin; nil when there's none or it's gone.
    private static func chosen() -> URL? {
        guard let data = UserDefaults.standard.data(forKey: bookmarkKey) else { return nil }
        var stale = false
        guard let url = try? URL(resolvingBookmarkData: data, options: [], relativeTo: nil, bookmarkDataIsStale: &stale) else { return nil }
        _ = url.startAccessingSecurityScopedResource()
        if stale, let fresh = try? url.bookmarkData() { UserDefaults.standard.set(fresh, forKey: bookmarkKey) }
        return url
    }

    /// Makes `url` the library from now on (a folder the writer picked; on iOS still open for
    /// Margin from the picker).
    static func choose(_ url: URL) throws -> URL {
        _ = url.startAccessingSecurityScopedResource()
        let bookmark = try url.bookmarkData()
        UserDefaults.standard.set(bookmark, forKey: bookmarkKey)
        return url
    }

    /// Back to the default library.
    static func useDefault() -> URL {
        UserDefaults.standard.removeObject(forKey: bookmarkKey)
        return defaultRoot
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

    /// Creates the folder, and gives an empty one the sample library (as the Tauri app does).
    static func prepare(_ root: URL) {
        let fm = FileManager.default
        try? fm.createDirectory(at: root, withIntermediateDirectories: true)
        let visible = (try? fm.contentsOfDirectory(atPath: root.path).filter { !$0.hasPrefix(".") }) ?? []
        guard visible.isEmpty else { return }
        do {
            try Samples.seed(Library(root: root), welcome: Welcome.text)
        } catch {
            // The samples are a welcome, not the library: a new library without them still works.
            NSLog("Margin couldn’t write the sample documents: \(error.localizedDescription)")
        }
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

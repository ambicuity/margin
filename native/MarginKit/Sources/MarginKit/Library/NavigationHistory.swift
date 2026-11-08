import Foundation

/// Back and Forward (⌘[ ⌘]) through the documents opened, the Tauri app's
/// (src/stores/editorNav.ts): opening a document from another keeps the other to go back to (fifty
/// at most); Back and Forward move between them; opening something new forgets what was ahead.
public struct NavigationHistory: Equatable, Sendable {
    public static let limit = 50
    public private(set) var backList: [String] = []
    public private(set) var forwardList: [String] = []

    public init() {}

    public var canGoBack: Bool { !backList.isEmpty }
    public var canGoForward: Bool { !forwardList.isEmpty }

    public mutating func opened(_ id: String, from previous: String?) {
        guard let previous, previous != id else { return }
        backList = Array((backList + [previous]).suffix(Self.limit))
        forwardList = []
    }

    public mutating func back(from current: String?) -> String? {
        guard let target = backList.popLast() else { return nil }
        if let current { forwardList.insert(current, at: 0) }
        return target
    }

    public mutating func forward(from current: String?) -> String? {
        guard !forwardList.isEmpty else { return nil }
        let target = forwardList.removeFirst()
        if let current { backList = Array((backList + [current]).suffix(Self.limit)) }
        return target
    }

    /// Drops documents that are gone (trashed, or renamed away).
    public mutating func forget(where gone: (String) -> Bool) {
        backList.removeAll(where: gone)
        forwardList.removeAll(where: gone)
    }
}

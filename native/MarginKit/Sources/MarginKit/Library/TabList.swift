import Foundation

/// The open tabs, by the Tauri app's rules (src/stores/editorNav.ts): opening a document takes
/// the active tab's place; New Tab adds one beside it; closing the active tab activates its
/// neighbour, and the last tab never closes.
public struct TabList: Equatable, Sendable {
    public private(set) var ids: [String] = []

    public init() {}

    /// A document opened from `previous`: it replaces that tab, or is added when there is none.
    public mutating func opened(_ id: String, from previous: String?) {
        guard !ids.contains(id) else { return }
        if let previous, let index = ids.firstIndex(of: previous) {
            ids[index] = id
        } else {
            ids.append(id)
        }
    }

    /// Adds a tab for `id` right after the active one (the caller then opens it).
    public mutating func openInTab(_ id: String, after active: String?) {
        guard !ids.contains(id) else { return }
        let index = active.flatMap { ids.firstIndex(of: $0) }.map { $0 + 1 } ?? ids.count
        ids.insert(id, at: index)
    }

    /// Closes a tab; returns the document to open when the closed tab was the active one.
    public mutating func close(_ id: String, active: String?) -> String? {
        guard ids.count > 1, let index = ids.firstIndex(of: id) else { return nil }
        ids.remove(at: index)
        guard id == active else { return nil }
        return ids[min(index, ids.count - 1)]
    }

    /// The next (or previous) tab, wrapping around; nil with fewer than two.
    public func cycled(from active: String?, by delta: Int) -> String? {
        guard ids.count > 1 else { return nil }
        let index = active.flatMap { ids.firstIndex(of: $0) } ?? -1
        return ids[((index + delta) % ids.count + ids.count) % ids.count]
    }

    /// A renamed or moved document keeps its tab, in its place.
    public mutating func renamed(_ old: String, to new: String) {
        guard let index = ids.firstIndex(of: old), !ids.contains(new) else { return }
        ids[index] = new
    }

    /// Drops documents that are gone (trashed, or renamed away).
    public mutating func forget(where gone: (String) -> Bool) {
        ids.removeAll(where: gone)
    }
}

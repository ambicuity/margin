import Foundation

/// Paths in the metadata follow their documents, as in the Tauri app (src/stores/libraryHelpers.ts):
/// a rename or move remaps favorites, file tags and goals (a folder's contents too); the Trash
/// drops them.
extension Meta {
    static func isWithin(_ path: String, _ id: String) -> Bool { path == id || path.hasPrefix(id + "/") }

    static func remap(_ path: String, _ old: String, _ new: String) -> String {
        path == old ? new : path.hasPrefix(old + "/") ? new + path.dropFirst(old.count) : path
    }

    public func remapped(from old: String, to new: String) -> Meta {
        var meta = self
        meta.favorites = favorites.map { Self.remap($0, old, new) }
        meta.tags = Dictionary(tags.map { (Self.remap($0.key, old, new), $0.value) }, uniquingKeysWith: { a, _ in a })
        meta.goals = Dictionary(goals.map { (Self.remap($0.key, old, new), $0.value) }, uniquingKeysWith: { a, _ in a })
        meta.tabs = tabs.map { Self.remap($0, old, new) }
        meta.active = active.map { Self.remap($0, old, new) }
        meta.cwd = cwd.map { Self.remap($0, old, new) }
        return meta
    }

    public func dropping(_ id: String) -> Meta {
        var meta = self
        meta.favorites = favorites.filter { !Self.isWithin($0, id) }
        meta.tags = tags.filter { !Self.isWithin($0.key, id) }
        meta.goals = goals.filter { !Self.isWithin($0.key, id) }
        meta.tabs = tabs.filter { !Self.isWithin($0, id) }
        if let active, Self.isWithin(active, id) { meta.active = nil }
        if let cwd, Self.isWithin(cwd, id) { meta.cwd = LibraryPath.parent(of: id) }
        return meta
    }

    public func togglingFavorite(_ id: String) -> Meta {
        var meta = self
        if favorites.contains(id) { meta.favorites.removeAll { $0 == id } } else { meta.favorites.append(id) }
        return meta
    }

    /// A word goal for a document; 0 removes it.
    /// A document's own tags (the title menu); none removes the entry.
    public func settingTags(_ tags: [String], for id: String) -> Meta {
        var copy = self
        copy.tags[id] = tags.isEmpty ? nil : tags
        return copy
    }

    public func settingGoal(_ words: UInt32, for id: String) -> Meta {
        var meta = self
        meta.goals[id] = words > 0 ? words : nil
        return meta
    }

    public func addingSmartFolder(_ folder: SmartFolder) -> Meta {
        var meta = self
        meta.smartFolders.removeAll { $0.name == folder.name }
        meta.smartFolders.append(folder)
        return meta
    }

    public func removingSmartFolder(named name: String) -> Meta {
        var meta = self
        meta.smartFolders.removeAll { $0.name == name }
        return meta
    }

    /// Tags set on the file itself (beside its #hashtags).
    public func fileTags(_ id: String) -> [String] { tags[id] ?? [] }
}

extension Library {
    /// Reads, changes and writes the metadata in one step.
    public func updateMeta(_ change: (Meta) -> Meta) throws(LibraryError) {
        try writeMeta(change(meta()))
    }
}

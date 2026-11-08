import Foundation

/// A saved search shown under Smart Folders.
public struct SmartFolder: Codable, Hashable, Sendable {
    public var name: String
    public var query: String
    public init(name: String, query: String) { self.name = name; self.query = query }
}

/// Per-library metadata in `.margin/meta.json`, shared with the Tauri app
/// (`src-tauri/src/commands/meta.rs`): every field is kept when rewritten, and
/// missing fields take the same defaults.
public struct Meta: Codable, Equatable, Sendable {
    public var favorites: [String] = []
    public var tags: [String: [String]] = [:]
    public var goals: [String: UInt32] = [:]
    public var tabs: [String] = []
    public var active: String?
    public var cwd: String?
    public var sideW: UInt32 = 220
    public var listW: UInt32 = 300
    public var smartFolders: [SmartFolder] = []

    public init() {}

    enum CodingKeys: String, CodingKey {
        case favorites, tags, goals, tabs, active, cwd
        case sideW = "side_w"
        case listW = "list_w"
        case smartFolders = "smart_folders"
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let defaults = Meta()
        favorites = try c.decodeIfPresent([String].self, forKey: .favorites) ?? defaults.favorites
        tags = try c.decodeIfPresent([String: [String]].self, forKey: .tags) ?? defaults.tags
        goals = try c.decodeIfPresent([String: UInt32].self, forKey: .goals) ?? defaults.goals
        tabs = try c.decodeIfPresent([String].self, forKey: .tabs) ?? defaults.tabs
        active = try c.decodeIfPresent(String.self, forKey: .active)
        cwd = try c.decodeIfPresent(String.self, forKey: .cwd)
        sideW = try c.decodeIfPresent(UInt32.self, forKey: .sideW) ?? defaults.sideW
        listW = try c.decodeIfPresent(UInt32.self, forKey: .listW) ?? defaults.listW
        smartFolders = try c.decodeIfPresent([SmartFolder].self, forKey: .smartFolders) ?? defaults.smartFolders
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(favorites, forKey: .favorites)
        try c.encode(tags, forKey: .tags)
        try c.encode(goals, forKey: .goals)
        try c.encode(tabs, forKey: .tabs)
        try c.encode(active, forKey: .active)
        try c.encode(cwd, forKey: .cwd)
        try c.encode(sideW, forKey: .sideW)
        try c.encode(listW, forKey: .listW)
        try c.encode(smartFolders, forKey: .smartFolders)
    }
}

extension Library {
    var metaFile: URL { marginFolder.appendingPathComponent("meta.json") }

    /// The metadata; defaults when missing, and a damaged file is kept aside (never deleted).
    public func meta() -> Meta {
        guard let data = try? Data(contentsOf: metaFile) else { return Meta() }
        if let meta = try? JSONDecoder().decode(Meta.self, from: data) { return meta }
        try? fm.moveItem(at: metaFile, to: marginFolder.appendingPathComponent("meta.damaged-\(millis()).json"))
        return Meta()
    }

    public func writeMeta(_ meta: Meta) throws(LibraryError) {
        do { try fm.createDirectory(at: marginFolder, withIntermediateDirectories: true) } catch {
            throw .io("Can’t create .margin: \(error.localizedDescription)")
        }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let data = try? encoder.encode(meta) else { throw .io("Can’t write metadata") }
        try writeAtomic(metaFile, data)
    }
}

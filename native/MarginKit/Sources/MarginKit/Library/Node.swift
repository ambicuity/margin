import Foundation

/// A file or a folder in the library. The JSON shape is the Tauri app's
/// (`src-tauri/src/commands/tree.rs`).
public struct Node: Codable, Hashable, Identifiable, Sendable {
    public enum Kind: String, Codable, Sendable { case file, folder }

    /// Library-relative path, e.g. "Research/Earth.md".
    public var id: String
    public var kind: Kind
    public var name: String
    /// The parent folder's id ("" for the library itself).
    public var parent: String
    public var modifiedMs: UInt64
    public var createdMs: UInt64
    public var size: UInt64

    public init(id: String, kind: Kind, name: String, parent: String, modifiedMs: UInt64, createdMs: UInt64, size: UInt64) {
        self.id = id
        self.kind = kind
        self.name = name
        self.parent = parent
        self.modifiedMs = modifiedMs
        self.createdMs = createdMs
        self.size = size
    }

    enum CodingKeys: String, CodingKey {
        case id, kind, name, parent, size
        case modifiedMs = "modified_ms"
        case createdMs = "created_ms"
    }

    public var isFile: Bool { kind == .file }
    /// What a list shows: the name without its text extension.
    public var title: String { kind == .file ? LibraryPath.title(of: name) : name }
    public var modified: Date { Date(timeIntervalSince1970: Double(modifiedMs) / 1000) }
    public var created: Date { Date(timeIntervalSince1970: Double(createdMs) / 1000) }
}

/// Milliseconds since 1970, as the Tauri app stores times.
public func millis(_ date: Date = Date()) -> UInt64 {
    UInt64(max(0, date.timeIntervalSince1970 * 1000))
}

import Foundation

/// An item in Margin's Trash: `.margin/trash/<tid>/<name>`, listed in `.margin/trash/index.json`.
/// The JSON shape and the trash ids are the Tauri app's (`src-tauri/src/commands/trash.rs`), so
/// both apps share one Trash.
public struct TrashEntry: Codable, Hashable, Identifiable, Sendable {
    public var tid: String
    public var name: String
    public var kind: Node.Kind
    /// The folder it was in ("" for the library itself).
    public var parent: String
    public var originalRel: String
    public var deletedMs: UInt64

    public var id: String { tid }
    public var deleted: Date { Date(timeIntervalSince1970: Double(deletedMs) / 1000) }

    enum CodingKeys: String, CodingKey {
        case tid, name, kind, parent
        case originalRel = "original_rel"
        case deletedMs = "deleted_ms"
    }
}

/// Trash ids: base36 milliseconds plus three random base36 characters.
enum TrashID {
    static let alphabet = Array("0123456789abcdefghijklmnopqrstuvwxyz")

    static func make(at ms: UInt64) -> String {
        String(ms, radix: 36) + String((0..<3).map { _ in alphabet.randomElement()! })
    }

    static func deletedMs(_ tid: String) -> UInt64? {
        guard tid.count > 3 else { return nil }
        return UInt64(tid.dropLast(3), radix: 36)
    }

    /// One plain folder name directly inside the trash.
    static func isValid(_ tid: String) -> Bool {
        !tid.isEmpty && !tid.hasPrefix(".") && !tid.contains("/") && !tid.contains("\\") && !tid.contains("\0") && tid != "index.json"
    }
}

extension Library {
    var trashFolder: URL { marginFolder.appendingPathComponent("trash", isDirectory: true) }
    var trashIndex: URL { trashFolder.appendingPathComponent("index.json") }

    /// Newest deletions first.
    public func trash() throws(LibraryError) -> [TrashEntry] {
        try readTrashIndex().sorted { $0.deletedMs > $1.deletedMs }
    }

    /// Moves a file or folder into the Trash.
    @discardableResult
    public func moveToTrash(_ rel: String) throws(LibraryError) -> TrashEntry {
        let node = try node(rel)
        let src = try LibraryPath.resolve(rel, in: root)
        // Read the index first: if it can't be read, nothing moves.
        let existing = try readTrashIndex()
        let ms = millis()
        let tid = TrashID.make(at: ms)
        let folder = trashFolder.appendingPathComponent(tid, isDirectory: true)
        do { try fm.createDirectory(at: folder, withIntermediateDirectories: true) } catch {
            throw .io("Can’t create trash: \(error.localizedDescription)")
        }
        try move(src, to: folder.appendingPathComponent(node.name))
        let entry = TrashEntry(tid: tid, name: node.name, kind: node.kind, parent: LibraryPath.parent(of: rel), originalRel: rel, deletedMs: ms)
        try writeTrashIndex(existing + [entry])
        try? updateMeta { $0.dropping(rel) }
        return entry
    }

    /// Puts an item back where it was (its folder is recreated; a taken name gets a number).
    @discardableResult
    public func restore(_ tid: String) throws(LibraryError) -> Node {
        let (entry, rest) = try takeTrashEntry(tid)
        try LibraryPath.validate(name: entry.name)
        let dest = try LibraryPath.resolve(entry.parent, in: root)
        do { try fm.createDirectory(at: dest, withIntermediateDirectories: true) } catch {
            throw .io("Can’t recreate folder \(entry.parent): \(error.localizedDescription)")
        }
        let free = LibraryPath.unique(entry.name, in: dest)
        let folder = trashFolder.appendingPathComponent(tid, isDirectory: true)
        try move(folder.appendingPathComponent(entry.name), to: dest.appendingPathComponent(free))
        try? fm.removeItem(at: folder)
        try writeTrashIndex(rest)
        return try node(LibraryPath.join(entry.parent, free))
    }

    /// Deletes one item for good.
    public func purge(_ tid: String) throws(LibraryError) {
        let (_, rest) = try takeTrashEntry(tid)
        let folder = trashFolder.appendingPathComponent(tid, isDirectory: true)
        if fm.fileExists(atPath: folder.path) {
            do { try fm.removeItem(at: folder) } catch { throw .io("Can’t delete: \(error.localizedDescription)") }
        }
        try writeTrashIndex(rest)
    }

    /// Deletes everything in the Trash for good.
    public func emptyTrash() throws(LibraryError) {
        if fm.fileExists(atPath: trashFolder.path) {
            do { try fm.removeItem(at: trashFolder) } catch { throw .io("Can’t empty trash: \(error.localizedDescription)") }
        }
        try writeTrashIndex([])
    }

    private func takeTrashEntry(_ tid: String) throws(LibraryError) -> (TrashEntry, [TrashEntry]) {
        guard TrashID.isValid(tid) else { throw .notInTrash }
        let all = try readTrashIndex()
        guard let entry = all.first(where: { $0.tid == tid }) else { throw .notInTrash }
        if LibraryPath.isSymlink(trashFolder.appendingPathComponent(tid)) { throw .notInTrash }
        return (entry, all.filter { $0.tid != tid })
    }

    /// The index; rebuilt from the trash folders when it is missing or damaged (a damaged
    /// one is kept aside, never deleted), as the Tauri app does.
    func readTrashIndex() throws(LibraryError) -> [TrashEntry] {
        guard let data = try? Data(contentsOf: trashIndex) else {
            let rebuilt = scanTrash()
            if !rebuilt.isEmpty { try writeTrashIndex(rebuilt) }
            return rebuilt
        }
        if let entries = try? JSONDecoder().decode([TrashEntry].self, from: data) { return entries }
        let aside = trashFolder.appendingPathComponent("index.damaged-\(millis()).json")
        try? fm.moveItem(at: trashIndex, to: aside)
        let rebuilt = scanTrash()
        try writeTrashIndex(rebuilt)
        return rebuilt
    }

    func writeTrashIndex(_ entries: [TrashEntry]) throws(LibraryError) {
        do { try fm.createDirectory(at: trashFolder, withIntermediateDirectories: true) } catch {
            throw .io("Can’t create trash: \(error.localizedDescription)")
        }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted]
        guard let data = try? encoder.encode(entries) else { throw .io("Can’t write trash index") }
        try writeAtomic(trashIndex, data)
    }

    /// One entry per `<tid>/` folder holding exactly one item; the original folder isn't
    /// recorded on disk, so it comes back to the library's top level.
    func scanTrash() -> [TrashEntry] {
        guard let tids = try? fm.contentsOfDirectory(atPath: trashFolder.path) else { return [] }
        return tids.compactMap { tid -> TrashEntry? in
            let folder = trashFolder.appendingPathComponent(tid)
            var isDir: ObjCBool = false
            guard TrashID.isValid(tid), fm.fileExists(atPath: folder.path, isDirectory: &isDir), isDir.boolValue,
                  let items = try? fm.contentsOfDirectory(atPath: folder.path).filter({ $0 != ".DS_Store" }),
                  items.count == 1, let name = items.first else { return nil }
            var itemIsDir: ObjCBool = false
            fm.fileExists(atPath: folder.appendingPathComponent(name).path, isDirectory: &itemIsDir)
            return TrashEntry(tid: tid, name: name, kind: itemIsDir.boolValue ? .folder : .file, parent: "", originalRel: name,
                              deletedMs: TrashID.deletedMs(tid) ?? 0)
        }.sorted { $0.deletedMs < $1.deletedMs }
    }
}

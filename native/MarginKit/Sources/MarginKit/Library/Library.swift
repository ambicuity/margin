import Foundation

/// A library: a folder of plain text files, plus Margin's private `.margin` folder.
/// Every operation takes library-relative paths and checks them (LibraryPath.resolve).
/// Not an actor: the app calls it from one place at a time (LibraryModel, on the main actor).
public struct Library: Sendable {
    public let root: URL

    public init(root: URL) {
        self.root = root.standardizedFileURL
    }

    var fm: FileManager { .default }

    // MARK: Reading

    /// Every visible file and folder, depth first, siblings by name (hidden entries skipped).
    public func tree() throws(LibraryError) -> [Node] {
        var nodes: [Node] = []
        try walk("", into: &nodes)
        return nodes
    }

    private func walk(_ rel: String, into nodes: inout [Node]) throws(LibraryError) {
        let folder = try LibraryPath.resolve(rel, in: root)
        let names: [String]
        do {
            names = try fm.contentsOfDirectory(atPath: folder.path).filter { !$0.hasPrefix(".") }.sorted()
        } catch {
            throw .io("Can’t read library: \(error.localizedDescription)")
        }
        for name in names {
            let child = LibraryPath.join(rel, name)
            guard let node = try? node(child) else { continue }
            nodes.append(node)
            if node.kind == .folder { try walk(child, into: &nodes) }
        }
    }

    /// Describes the node at `rel`.
    public func node(_ rel: String) throws(LibraryError) -> Node {
        let url = try LibraryPath.resolve(rel, in: root)
        let attrs: [FileAttributeKey: Any]
        do { attrs = try fm.attributesOfItem(atPath: url.path) } catch { throw .missing(rel) }
        let isDir = (attrs[.type] as? FileAttributeType) == .typeDirectory
        let modified = (attrs[.modificationDate] as? Date) ?? .distantPast
        let created = (attrs[.creationDate] as? Date) ?? modified
        return Node(
            id: rel, kind: isDir ? .folder : .file, name: LibraryPath.name(of: rel), parent: LibraryPath.parent(of: rel),
            modifiedMs: millis(modified), createdMs: millis(created), size: (attrs[.size] as? NSNumber)?.uint64Value ?? 0)
    }

    public func read(_ rel: String) throws(LibraryError) -> String {
        let url = try LibraryPath.resolve(rel, in: root)
        do {
            let data = try Data(contentsOf: url)
            return String(decoding: data, as: UTF8.self)
        } catch {
            throw .missing(rel)
        }
    }

    /// Reads a document to edit it: as UTF-8, or not at all. Other encodings are refused rather
    /// than decoded lossily (saving a lossy decode would destroy the original), and a file that
    /// can't be read is an error, never an empty document. The Tauri app's `read_file`.
    public func readForEditing(_ rel: String) throws(LibraryError) -> String {
        let url = try LibraryPath.resolve(rel, in: root)
        guard fm.fileExists(atPath: url.path) else { throw .missing(rel) }
        let data: Data
        do { data = try Data(contentsOf: url) } catch {
            throw .io(.kit("Can’t read \(rel): \(error.localizedDescription)"))
        }
        guard let text = String(data: data, encoding: .utf8) else { throw .notUTF8(LibraryPath.name(of: rel)) }
        return text
    }

    public func exists(_ rel: String) -> Bool {
        guard let url = try? LibraryPath.resolve(rel, in: root) else { return false }
        return fm.fileExists(atPath: url.path)
    }

    // MARK: Writing

    /// Saves `text` crash-safely (a sibling temp file renamed over the original), keeping
    /// the file's creation date so "Date Created" sorting survives saves.
    public func write(_ rel: String, _ text: String) throws(LibraryError) {
        let url = try LibraryPath.resolve(rel, in: root)
        try writeAtomic(url, Data(text.utf8))
    }

    func writeAtomic(_ url: URL, _ data: Data) throws(LibraryError) {
        let created = (try? fm.attributesOfItem(atPath: url.path))?[.creationDate] as? Date
        let temp = temporaryURL(for: url)
        do {
            try data.write(to: temp)
            if let created { try? fm.setAttributes([.creationDate: created], ofItemAtPath: temp.path) }
            if fm.fileExists(atPath: url.path) {
                _ = try fm.replaceItemAt(url, withItemAt: temp)
            } else {
                try fm.moveItem(at: temp, to: url)
            }
        } catch {
            try? fm.removeItem(at: temp)
            throw .io("Can’t save \(url.lastPathComponent): \(error.localizedDescription)")
        }
    }

    /// A hidden sibling to write into, its own for every save (two saves never share one).
    func temporaryURL(for url: URL) -> URL {
        url.deletingLastPathComponent().appendingPathComponent(".\(url.lastPathComponent).\(UUID().uuidString.prefix(8)).margin-saving")
    }

    /// Removes saves a crash left unfinished (`.name.….margin-saving`, older than a minute: one
    /// being written now is younger). Run when a library opens.
    public func sweepUnfinishedSaves() {
        let keys: [URLResourceKey] = [.contentModificationDateKey]
        guard let walk = fm.enumerator(at: root, includingPropertiesForKeys: keys, options: []) else { return }
        let cutoff = Date().addingTimeInterval(-60)
        while let url = walk.nextObject() as? URL {
            if url.lastPathComponent == LibraryPath.marginFolder { walk.skipDescendants(); continue }
            guard url.lastPathComponent.hasPrefix("."), url.lastPathComponent.hasSuffix(".margin-saving"),
                  let modified = try? url.resourceValues(forKeys: Set(keys)).contentModificationDate, modified < cutoff else { continue }
            try? fm.removeItem(at: url)
        }
    }

    /// A new document in `folder` with a free name based on `name`; returns its node.
    @discardableResult
    public func createFile(in folder: String, named name: String = "Untitled.md", text: String = "") throws(LibraryError) -> Node {
        try LibraryPath.validate(name: name)
        let dir = try existingFolder(folder)
        let free = LibraryPath.unique(name, in: dir)
        let rel = LibraryPath.join(folder, free)
        try write(rel, text)
        return try node(rel)
    }

    @discardableResult
    public func createFolder(in folder: String, named name: String = "New Folder") throws(LibraryError) -> Node {
        try LibraryPath.validate(name: name)
        let dir = try existingFolder(folder)
        let free = LibraryPath.unique(name, in: dir)
        do { try fm.createDirectory(at: dir.appendingPathComponent(free), withIntermediateDirectories: false) } catch {
            throw .io("Can’t create \(free): \(error.localizedDescription)")
        }
        return try node(LibraryPath.join(folder, free))
    }

    /// Renames in place; a taken name gets a number ("Notes 2.md"). Returns the new node.
    @discardableResult
    public func rename(_ rel: String, to newName: String) throws(LibraryError) -> Node {
        try LibraryPath.validate(name: newName)
        let src = try LibraryPath.resolve(rel, in: root)
        guard fm.fileExists(atPath: src.path) else { throw .missing(rel) }
        if LibraryPath.name(of: rel) == newName { return try node(rel) }
        let parent = LibraryPath.parent(of: rel)
        let dir = try existingFolder(parent)
        let free = LibraryPath.unique(newName, in: dir)
        try move(src, to: dir.appendingPathComponent(free))
        let new = LibraryPath.join(parent, free)
        followMove(from: rel, to: new)
        return try node(new)
    }

    /// Moves into another folder ("" for the library itself); a taken name gets a number.
    @discardableResult
    public func move(_ rel: String, toFolder folder: String) throws(LibraryError) -> Node {
        let src = try LibraryPath.resolve(rel, in: root)
        guard fm.fileExists(atPath: src.path) else { throw .missing(rel) }
        if folder == rel || folder.hasPrefix(rel + "/") { throw .invalidPath(folder) }
        let dir = try existingFolder(folder)
        let free = LibraryPath.unique(LibraryPath.name(of: rel), in: dir)
        if LibraryPath.parent(of: rel) == folder { return try node(rel) }
        try move(src, to: dir.appendingPathComponent(free))
        let new = LibraryPath.join(folder, free)
        followMove(from: rel, to: new)
        return try node(new)
    }

    /// History and metadata follow a renamed or moved document (or folder).
    func followMove(from old: String, to new: String) {
        moveHistory(from: old, to: new)
        moveAuthors(from: old, to: new)
        try? updateMeta { $0.remapped(from: old, to: new) }
    }

    func move(_ src: URL, to dest: URL) throws(LibraryError) {
        do { try fm.moveItem(at: src, to: dest) } catch {
            throw .io("Can’t move \(src.lastPathComponent): \(error.localizedDescription)")
        }
    }

    func existingFolder(_ rel: String) throws(LibraryError) -> URL {
        let dir = try LibraryPath.resolve(rel, in: root)
        var isDir: ObjCBool = false
        guard fm.fileExists(atPath: dir.path, isDirectory: &isDir), isDir.boolValue else { throw .missing(rel) }
        return dir
    }

    var marginFolder: URL { root.appendingPathComponent(LibraryPath.marginFolder, isDirectory: true) }
}

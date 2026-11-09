import Foundation

/// Library archives: the whole library — documents, images, Margin's own data (tags,
/// favorites, version history) — in one .zip, for a backup or a move to another device; the
/// Tauri app's format and rules (src-tauri/src/commands/archive.rs), so either app restores the
/// other's. Restoring never overwrites: the archive's documents arrive in a new folder,
/// "Restored <archive>", and nothing in it can climb out.
extension Library {
    /// Restoring stops past these: a hand-made or damaged archive can't fill the device.
    public static let maxRestoreBytes = 2 * 1024 * 1024 * 1024
    public static let maxRestoreEntries = 50_000

    /// Writes every file of the library (symlinks are never followed) to `url`; returns how many.
    @discardableResult
    public func writeArchive(to url: URL) throws(LibraryError) -> Int {
        func failed(_ reason: String) -> LibraryError { .io(.kit("Couldn’t make the library archive: \(reason)")) }
        let target = url.standardizedFileURL.resolvingSymlinksInPath().path
        let base = root.standardizedFileURL.resolvingSymlinksInPath()
        var files: [(String, URL)] = []
        let keys: [URLResourceKey] = [.isRegularFileKey, .isSymbolicLinkKey]
        if let walk = fm.enumerator(at: base, includingPropertiesForKeys: keys) {
            for case let file as URL in walk {
                let values = try? file.resourceValues(forKeys: Set(keys))
                guard values?.isSymbolicLink != true, values?.isRegularFile == true else { continue }
                // Not the archive being written, and not a save in progress.
                if file.standardizedFileURL.path == target || file.lastPathComponent.hasSuffix(".margin-saving") { continue }
                let rel = String(file.standardizedFileURL.path.dropFirst(base.path.count + 1))
                files.append((rel, file))
            }
        }
        files.sort { $0.0 < $1.0 }
        do {
            let zip = try ZipWriter(url: url)
            for (rel, file) in files { try zip.add(rel, Data(contentsOf: file)) }
            try zip.finish()
        } catch is ZipWriterError {
            try? fm.removeItem(at: url)
            throw failed(.kit("the library is larger than 4 GB"))
        } catch {
            try? fm.removeItem(at: url)
            throw failed(error.localizedDescription)
        }
        return files.count
    }

    /// Unpacks an archive into a new folder at the top of the library; returns its name.
    public func restoreArchive(_ url: URL) throws(LibraryError) -> String {
        func failed(_ reason: String) -> LibraryError { .io(.kit("Couldn’t restore the archive: \(reason)")) }
        let zip: ZipReader
        do { zip = try ZipReader(contentsOf: url) } catch { throw failed(.kit("it isn’t a zip archive")) }
        guard zip.items.count <= Self.maxRestoreEntries else { throw failed(.kit("it holds more files than a library archive does")) }
        let wanted = zip.items.compactMap { item in Self.restorable(item.path).map { (item, $0) } }
        guard wanted.reduce(0, { $0 + $1.0.size }) <= Self.maxRestoreBytes else { throw failed(.kit("the archive is larger than 2 GB")) }

        let stem = url.deletingPathExtension().lastPathComponent
        let folder = LibraryPath.unique("Restored \(stem.isEmpty ? "Archive" : stem)", in: root)
        let target = root.appendingPathComponent(folder, isDirectory: true)
        do {
            try fm.createDirectory(at: target, withIntermediateDirectories: false)
            for (item, rel) in wanted {
                guard let data = zip.entry(item) else { throw CocoaError(.fileReadCorruptFile) }
                let dest = target.appendingPathComponent(rel)
                try fm.createDirectory(at: dest.deletingLastPathComponent(), withIntermediateDirectories: true)
                // Never write through something that is already there.
                try data.write(to: dest, options: .withoutOverwriting)
            }
        } catch {
            // Nothing half-restored is left behind (the folder was made here, a moment ago).
            try? fm.removeItem(at: target)
            throw failed(error.localizedDescription)
        }
        return folder
    }

    /// A safe library-relative path for an entry: no absolute paths, no `..`, no backslashes, not
    /// Margin's data (it belongs to a library's top), not a folder entry or Finder's leftovers.
    static func restorable(_ path: String) -> String? {
        guard !path.hasPrefix("/"), !path.hasSuffix("/"), !path.contains("\\"), !path.contains("\0") else { return nil }
        let parts = path.split(separator: "/").filter { $0 != "." }
        guard let first = parts.first, !parts.contains(".."), first != Substring(LibraryPath.marginFolder), first != "__MACOSX",
              let last = parts.last, last != ".DS_Store", !last.hasPrefix("._") else { return nil }
        return parts.joined(separator: "/")
    }
}

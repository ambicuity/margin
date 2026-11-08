import Foundation

/// The sample library — Content blocks, Alice in Wonderland, Research with a CSV and an image,
/// Documents, Drafts, Desktop — the Tauri app's samples (src-tauri/src/commands/seed.rs), with
/// each app's own Welcome (they describe different keys). Settings ▸ Library ▸ Restore Sample
/// Documents writes them again; a file that's there already is never touched.
public enum Samples {
    static var folder: URL? { Bundle.module.url(forResource: "Library", withExtension: nil) }

    /// The samples' library paths ("Research/Earth.md"…), Welcome left out.
    public static var paths: [String] {
        guard let folder, let walk = FileManager.default.enumerator(at: folder, includingPropertiesForKeys: [.isRegularFileKey]) else { return [] }
        let base = folder.standardizedFileURL.path
        return walk.compactMap { item -> String? in
            guard let url = item as? URL, (try? url.resourceValues(forKeys: [.isRegularFileKey]))?.isRegularFile == true else { return nil }
            return String(url.standardizedFileURL.path.dropFirst(base.count + 1))
        }.sorted()
    }

    /// Writes the samples and `welcome` (as Welcome.md) that aren't in the library yet; returns
    /// how many were written.
    @discardableResult
    public static func seed(_ library: Library, welcome: String) throws(LibraryError) -> Int {
        guard let folder else { throw .io("The sample documents are missing from Margin") }
        let fm = FileManager.default
        var written = 0
        func put(_ rel: String, _ data: Data) throws(LibraryError) {
            let url = try LibraryPath.resolve(rel, in: library.root)
            guard !fm.fileExists(atPath: url.path) else { return }
            do {
                try fm.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
                try data.write(to: url, options: .withoutOverwriting)
            } catch {
                throw .io("Can’t write \(rel): \(error.localizedDescription)")
            }
            written += 1
        }
        try put("Welcome.md", Data(welcome.utf8))
        for rel in paths {
            guard let data = try? Data(contentsOf: folder.appendingPathComponent(rel)) else { continue }
            try put(rel, data)
        }
        return written
    }
}

import Foundation

/// Library-relative paths ("Research/Earth.md"): `/`-separated, no leading slash,
/// the root is "". The same rules as the Tauri app's (src-tauri/src/commands/mod.rs).
public enum LibraryPath {
    /// The hidden per-library folder holding meta, versions and trash.
    public static let marginFolder = ".margin"
    /// Documents Margin opens as text.
    public static let textExtensions: Set<String> = ["md", "markdown", "txt"]

    public static func join(_ parent: String, _ name: String) -> String {
        parent.isEmpty ? name : "\(parent)/\(name)"
    }

    public static func parent(of rel: String) -> String {
        guard let slash = rel.lastIndex(of: "/") else { return "" }
        return String(rel[..<slash])
    }

    public static func name(of rel: String) -> String {
        guard let slash = rel.lastIndex(of: "/") else { return rel }
        return String(rel[rel.index(after: slash)...])
    }

    /// "Notes.md" → ("Notes", ".md"); a leading dot or no dot has no extension.
    public static func split(_ name: String) -> (stem: String, ext: String) {
        guard let dot = name.lastIndex(of: "."), dot != name.startIndex else { return (name, "") }
        return (String(name[..<dot]), String(name[dot...]))
    }

    /// The name without a text extension (the title a phone shows).
    public static func title(of name: String) -> String {
        let (stem, ext) = split(name)
        return textExtensions.contains(ext.dropFirst().lowercased()) ? stem : name
    }

    public static func isText(_ name: String) -> Bool {
        textExtensions.contains(split(name).ext.dropFirst().lowercased())
    }

    /// A file or folder name: not empty, no separators, not hidden.
    public static func validate(name: String) throws(LibraryError) {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty || trimmed == "." || trimmed == ".." { throw .invalidName(name) }
        if name.contains("/") || name.contains("\\") || name.hasPrefix(".") { throw .invalidName(name) }
    }

    /// The URL for `rel` inside `root`. Rejects `..`, empty segments, the private
    /// `.margin` folder, and symlinks that lead outside the root.
    public static func resolve(_ rel: String, in root: URL) throws(LibraryError) -> URL {
        let trimmed = rel.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        if trimmed.isEmpty { return root }
        let parts = trimmed.split(separator: "/", omittingEmptySubsequences: false).map(String.init)
        if parts.contains(where: { $0.isEmpty || $0 == "." || $0 == ".." }) || parts.first == marginFolder {
            throw .invalidPath(trimmed)
        }
        let url = parts.reduce(root) { $0.appendingPathComponent($1) }
        if escapesRoot(root, url) { throw .outsideLibrary(trimmed) }
        return url
    }

    /// True when the deepest existing ancestor of `url` resolves outside `root` (fails closed).
    static func escapesRoot(_ root: URL, _ url: URL) -> Bool {
        let realRoot = root.resolvingSymlinksInPath().standardizedFileURL.path
        var probe = url
        while !FileManager.default.fileExists(atPath: probe.path) && !isSymlink(probe) {
            let up = probe.deletingLastPathComponent()
            if up.path == probe.path { return true }
            probe = up
        }
        let real = probe.resolvingSymlinksInPath().standardizedFileURL.path
        return !(real == realRoot || real.hasPrefix(realRoot + "/"))
    }

    static func isSymlink(_ url: URL) -> Bool {
        (try? FileManager.default.destinationOfSymbolicLink(atPath: url.path)) != nil
    }

    /// A free name in `folder`: `name`, else "Notes 2.md", "Notes 3.md"… (never overwrites).
    public static func unique(_ name: String, in folder: URL) -> String {
        let taken = { (candidate: String) in
            FileManager.default.fileExists(atPath: folder.appendingPathComponent(candidate).path)
                || isSymlink(folder.appendingPathComponent(candidate))
        }
        if !taken(name) { return name }
        let (stem, ext) = split(name)
        var n = 2
        while taken("\(stem) \(n)\(ext)") { n += 1 }
        return "\(stem) \(n)\(ext)"
    }
}

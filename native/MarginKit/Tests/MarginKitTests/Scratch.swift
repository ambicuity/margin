import Foundation
@testable import MarginKit

/// A throwaway library in the temporary folder, removed when the test ends.
final class Scratch {
    let root: URL
    let library: Library

    init() throws {
        root = FileManager.default.temporaryDirectory.appendingPathComponent("marginkit-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        library = Library(root: root)
    }

    deinit { try? FileManager.default.removeItem(at: root) }

    func file(_ rel: String, _ text: String = "") throws {
        let url = root.appendingPathComponent(rel)
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data(text.utf8).write(to: url)
    }

    func folder(_ rel: String) throws {
        try FileManager.default.createDirectory(at: root.appendingPathComponent(rel), withIntermediateDirectories: true)
    }

    func exists(_ rel: String) -> Bool { FileManager.default.fileExists(atPath: root.appendingPathComponent(rel).path) }
    func text(_ rel: String) -> String? { try? String(contentsOf: root.appendingPathComponent(rel), encoding: .utf8) }
}

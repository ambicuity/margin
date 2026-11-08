import AppKit
import MarginKit

/// AppleScript (`Margin.sdef`, the Tauri app's dictionary): `new document`, `open document` and
/// `search for` become margin:// links and take the same checked path as links from Shortcuts
/// (waiting, like them, while Margin is locked); `front document path` and `front document text`
/// answer from the open document, and refuse while Margin is locked — even the file name is
/// private then. As in the Tauri app (src-tauri/src/scripting.rs).
@MainActor
enum Scripting {
    static var library: LibraryModel?
    static var lock: LockModel?

    /// Cocoa Scripting finds the command classes by their Objective-C names when a script runs.
    static func register(library: LibraryModel, lock: LockModel) {
        self.library = library
        self.lock = lock
        _ = [NewDocumentScript.self, OpenDocumentScript.self, SearchScript.self, FrontPathScript.self, FrontTextScript.self] as [AnyClass]
        #if DEBUG
        runTestScriptIfAsked()
        #endif
    }

    /// The open document's library path, or what to say instead.
    static func frontDocument() -> Result<String, ScriptFailure> {
        if lock?.isLocked ?? false { return .failure(ScriptFailure(String(localized: "Margin is locked."))) }
        guard let library else { return .failure(ScriptFailure(String(localized: "Margin isn’t ready yet."))) }
        guard let id = library.selection else { return .failure(ScriptFailure(String(localized: "No document is open in Margin."))) }
        return .success(id)
    }

    /// The open document's saved text.
    static func frontText() -> Result<String, ScriptFailure> {
        frontDocument().flatMap { id in
            do throws(LibraryError) {
                return .success(try library!.library.read(id))
            } catch {
                return .failure(ScriptFailure(error.localizedDescription))
            }
        }
    }

    /// Hands a command's link to the router, or says why there is nothing to do.
    static func follow(_ command: String, direct: String?, text: String?, title: String?) -> ScriptFailure? {
        guard let link = ScriptLink.link(for: command, direct: direct, text: text, title: title) else {
            return ScriptFailure(String(localized: "Say which document or words, for example: open document \"Welcome.md\"."))
        }
        guard let parsed = MarginLink(string: link) else {
            return ScriptFailure(LibraryError.invalidPath(direct ?? "").localizedDescription)
        }
        LinkRouter.shared.receive(parsed)
        return nil
    }
}

struct ScriptFailure: Error {
    let message: String
    init(_ message: String) { self.message = message }
}

/// The scripting commands' shared plumbing. Cocoa Scripting calls them on the main thread.
nonisolated class MarginScriptCommand: NSScriptCommand {
    /// The Tauri app's error number for a command that couldn't be carried out.
    static let failed = -10000

    func fail(_ failure: ScriptFailure) {
        scriptErrorNumber = Self.failed
        scriptErrorString = failure.message
    }

    func argument(_ key: String) -> String? { evaluatedArguments?[key] as? String }
    var direct: String? { directParameter as? String }

    func follow(_ kind: String) -> Any? {
        let (direct, text, title) = (direct, argument("text"), argument("title"))
        if let failure = MainActor.assumeIsolated({ Scripting.follow(kind, direct: direct, text: text, title: title) }) { fail(failure) }
        return nil
    }

    func answer(_ result: @MainActor () -> Result<String, ScriptFailure>) -> Any? {
        switch MainActor.assumeIsolated(result) {
        case .success(let value): return value
        case .failure(let failure):
            fail(failure)
            return nil
        }
    }
}

@objc(MarginNewDocumentCommand)
nonisolated final class NewDocumentScript: MarginScriptCommand {
    override func performDefaultImplementation() -> Any? { follow("new") }
}

@objc(MarginOpenDocumentCommand)
nonisolated final class OpenDocumentScript: MarginScriptCommand {
    override func performDefaultImplementation() -> Any? { follow("open") }
}

@objc(MarginSearchCommand)
nonisolated final class SearchScript: MarginScriptCommand {
    override func performDefaultImplementation() -> Any? { follow("search") }
}

@objc(MarginFrontPathCommand)
nonisolated final class FrontPathScript: MarginScriptCommand {
    override func performDefaultImplementation() -> Any? { answer { Scripting.frontDocument() } }
}

@objc(MarginFrontTextCommand)
nonisolated final class FrontTextScript: MarginScriptCommand {
    override func performDefaultImplementation() -> Any? { answer { Scripting.frontText() } }
}

#if DEBUG
extension Scripting {
    /// Development: `-MarginScriptTest <file>` runs that AppleScript inside Margin once the library
    /// has loaded and writes the result (or the error) to `<file>.result`. A script talking to
    /// its own app needs no Automation permission, so the dictionary and the commands are checked
    /// end to end without macOS asking the writer anything.
    static func runTestScriptIfAsked() {
        guard let path = UserDefaults.standard.string(forKey: "MarginScriptTest") else { return }
        Task { @MainActor in
            for _ in 0..<100 where !(library?.isLoaded ?? false) { try? await Task.sleep(for: .milliseconds(100)) }
            let out = URL(fileURLWithPath: path + ".result")
            let source = (try? String(contentsOfFile: path, encoding: .utf8)) ?? ""
            var error: NSDictionary?
            let result = NSAppleScript(source: source)?.executeAndReturnError(&error)
            let text = error.map { "error \($0[NSAppleScript.errorNumber] ?? ""): \($0[NSAppleScript.errorMessage] ?? "")" }
                ?? result?.stringValue ?? ""
            do { try Data(text.utf8).write(to: out) } catch { NSLog("Margin script test: \(error)") }
        }
    }
}
#endif

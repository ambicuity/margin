import MarginKit
import Observation
import SwiftUI

extension SettingsKey {
    static let automationToken = "automationToken"
    static let appLock = "appLock"
}

/// Where margin:// links, Shortcuts actions and Home-screen quick actions arrive. The root view
/// carries them out once the library is loaded.
@Observable
final class LinkRouter {
    static let shared = LinkRouter()
    private(set) var pending: [MarginLink] = []
    /// Links that couldn't be read (outside the library, too long, unknown): the writer is told.
    private(set) var refused = 0

    func receive(_ url: URL) {
        guard let link = MarginLink(url) else {
            refused += 1
            return
        }
        receive(link)
    }

    func receive(_ link: MarginLink) {
        pending.append(link)
    }

    /// The links waiting, once, and whether any were refused since the last time.
    func take() -> (links: [MarginLink], refused: Bool) {
        defer { pending.removeAll(); refused = 0 }
        return (pending, refused > 0)
    }
}

extension LibraryModel {
    /// Carries out a link; returns what to tell the writer (nil when the result speaks for itself).
    func handle(_ link: MarginLink, token: String) async -> String? {
        switch link {
        case .open(let path):
            await reload()
            let wanted = path.lowercased()
            let candidates = [wanted, wanted + ".md"]
            guard let node = nodes.first(where: { $0.isFile && candidates.contains($0.id.lowercased()) }) else {
                return String(localized: "“\(path)” isn’t in your library")
            }
            place = .folder(node.parent)
            selection = node.id
            return nil
        case .new(let text, let title):
            // At the top of the library, as in the Tauri app (an existing name gets a number).
            let name = (title ?? String(localized: "Untitled")) + ".md"
            do {
                let node = try library.createFile(in: "", named: name, text: text)
                await reload()
                place = .library
                selection = node.id
                return nil
            } catch {
                return error.localizedDescription
            }
        case .search(let query):
            place = .library
            self.query = query
            selection = nil
            return nil
        case .write(let path, let text, let mode, let given, let open):
            guard MarginLink.sameSecret(given, token) else {
                return String(localized: "To let other apps change documents, use the token in Settings ▸ Automation")
            }
            do {
                // What is being written in the open document goes to its file first.
                _ = editorActions?.save()
                let (id, created) = try library.write(path, text: text, mode: mode)
                await reload()
                if open {
                    place = .folder(LibraryPath.parent(of: id))
                    selection = id
                }
                let name = LibraryPath.name(of: id)
                return created ? String(localized: "Created “\(name)”")
                    : mode == .replace ? String(localized: "Replaced the text of “\(name)”") : String(localized: "Added to “\(name)”")
            } catch LibraryError.missing(let folder) {
                return String(localized: "There’s no folder “\(folder)” in your library")
            } catch {
                return String(localized: "Couldn’t write to “\(LibraryPath.name(of: path))”")
            }
        }
    }
}

/// A short message floating in Liquid Glass (what a link did), gone after a few seconds.
struct Notice: View {
    let text: String

    var body: some View {
        Text(text)
            .font(.callout)
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .glassEffect(.regular, in: .capsule)
            .padding(.top, 12)
            .transition(.move(edge: .top).combined(with: .opacity))
            .accessibilityIdentifier("notice")
    }
}

/// Settings ▸ Automation: the token margin://write links must carry.
struct AutomationSection: View {
    @AppStorage(SettingsKey.automationToken) private var token = ""

    var body: some View {
        Section {
            if token.isEmpty {
                Button("Create Token") { token = MarginLink.newToken() }
            } else {
                LabeledContent("Token") {
                    Text(token).font(.custom(EditorFont.mono.faces.regular, size: 12)).textSelection(.enabled).lineLimit(1).truncationMode(.middle)
                }
                Button("Copy Diary Link") { Clipboard.copy("margin://write?path=Diary.md&token=\(token)&text=") }
                Button("Reset Token", role: .destructive) { token = MarginLink.newToken() }
                Button("Turn Off", role: .destructive) { token = "" }
            }
        } header: {
            Text("Automation")
        } footer: {
            Text(token.isEmpty
                 ? "Off: links can’t change documents. Create a token to let Shortcuts add to a diary or log."
                 : "margin://write links (for Shortcuts) must include this token. Reset it if it was shared by mistake.")
        }
    }
}

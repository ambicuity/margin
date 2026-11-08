import MarginKit
import SwiftUI

/// "Linked from": the documents that link to this one with [[its name]] or embed it with
/// `/name` — the Tauri app's footer. On the Mac a glass capsule beside the word count; on iPhone
/// and iPad a submenu of the document menu.
struct BacklinksMenu: View {
    @Environment(LibraryModel.self) private var library
    let document: String

    static func links(to document: String, in library: LibraryModel) -> [String] {
        guard let node = library.node(document) else { return [] }
        let files = library.nodes.filter(\.isFile).map { (id: $0.id, name: $0.name, text: library.texts[$0.id] ?? "") }
        return Wikilinks.backlinks(to: (node.id, node.name), in: files)
    }

    var body: some View {
        let links = Self.links(to: document, in: library)
        if !links.isEmpty {
            Menu {
                Section("Linked from") {
                    ForEach(links, id: \.self) { id in
                        Button(LibraryPath.title(of: LibraryPath.name(of: id))) { library.open(id) }
                    }
                }
            } label: {
                Label(String(localized: "Linked from") + " \(links.count)", systemImage: "link")
            }
            .accessibilityIdentifier("backlinks")
        }
    }
}

/// The Mac's capsule at the foot of the page.
struct Backlinks: View {
    let document: String

    var body: some View {
        BacklinksMenu(document: document)
            .font(.callout)
            .menuStyle(.button)
            .buttonStyle(.glass)
            .fixedSize()
            .padding(.horizontal, 16)
            .padding(.bottom, 12)
    }
}

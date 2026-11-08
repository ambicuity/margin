import MarginKit
import SwiftUI

/// Places: the library and its top folders, Recents and Trash, and every #tag. The system draws
/// the sidebar as Liquid Glass (Mac, iPad) or as the first screen with a large title (iPhone).
struct SidebarView: View {
    @Environment(LibraryModel.self) private var library
    var onSettings: (() -> Void)?

    var body: some View {
        @Bindable var library = library
        List(selection: Binding<Place?>(get: { library.place }, set: { if let place = $0 { library.place = place; library.query = "" } })) {
            Section("Locations") {
                row(.library, title: library.name)
                ForEach(library.topFolders) { folder in
                    row(.folder(folder.id), title: folder.name)
                }
            }
            let favorites = library.favorites
            if !favorites.isEmpty {
                Section("Favorites") {
                    ForEach(favorites) { node in
                        if node.isFile {
                            // A favorite document opens itself, from wherever its folder is.
                            Button {
                                library.place = .folder(node.parent)
                                library.selection = node.id
                            } label: {
                                Label(node.title, systemImage: "doc.text")
                            }
                            .buttonStyle(.plain)
                            .contextMenu { unfavorite(node) }
                        } else {
                            row(.folder(node.id), title: node.name).contextMenu { unfavorite(node) }
                        }
                    }
                }
            }
            Section("Smart Folders") {
                row(.recents, title: String(localized: "Recents"))
                row(.trash, title: String(localized: "Trash"), badge: library.trash.count)
                ForEach(library.meta.smartFolders, id: \.name) { folder in
                    row(.smart(folder.name), title: folder.name)
                        .help(folder.query)
                        .contextMenu {
                            Button("Delete Smart Folder", systemImage: "trash", role: .destructive) {
                                Task { await library.removeSmartFolder(named: folder.name) }
                            }
                        }
                }
            }
            let tags = library.tags
            if !tags.isEmpty {
                Section("Hashtags") {
                    ForEach(tags, id: \.tag) { tag in
                        row(.tag(tag.tag), title: tag.tag, badge: tag.count)
                    }
                }
            }
        }
        .navigationTitle("Margin")
        #if os(macOS)
        .navigationSplitViewColumnWidth(min: 180, ideal: 220, max: 320)
        #endif
        .toolbar {
            if let onSettings {
                ToolbarItem(placement: .primaryAction) {
                    Button("Settings", systemImage: "gearshape", action: onSettings)
                }
                // The palette: commands, documents and words in them (⇧⌘P on a keyboard).
                ToolbarItem(placement: .primaryAction) {
                    Button("Commands", systemImage: "command") { library.palette = .commands }
                        .keyboardShortcut("p", modifiers: [.command, .shift])
                }
            }
        }
    }

    func unfavorite(_ node: Node) -> some View {
        Button("Remove from Favorites", systemImage: "star.slash") { Task { await library.toggleFavorite(node.id) } }
    }

    func row(_ place: Place, title: String, badge: Int = 0) -> some View {
        Label(title, systemImage: place.symbol)
            .badge(badge)
            .tag(place)
            .accessibilityIdentifier("place-\(title)")
    }
}

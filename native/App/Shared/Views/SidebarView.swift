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
            Section("Smart Folders") {
                row(.recents, title: String(localized: "Recents"))
                row(.trash, title: String(localized: "Trash"), badge: library.trash.count)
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
            }
        }
    }

    func row(_ place: Place, title: String, badge: Int = 0) -> some View {
        Label(title, systemImage: place.symbol)
            .badge(badge)
            .tag(place)
            .accessibilityIdentifier("place-\(title)")
    }
}

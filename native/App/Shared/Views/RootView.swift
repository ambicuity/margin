import MarginKit
import SwiftUI

/// Places → documents → the document, in a three-column split view: columns on the Mac and
/// iPad, a navigation stack on iPhone. Toolbars, sidebar and sheets are the system's Liquid Glass.
struct RootView: View {
    @Environment(LibraryModel.self) private var library
    @State private var columns = NavigationSplitViewVisibility.all
    @State private var showingSettings = false

    var body: some View {
        @Bindable var library = library
        NavigationSplitView(columnVisibility: $columns) {
            #if os(iOS)
            SidebarView(onSettings: { showingSettings = true })
            #else
            SidebarView()
            #endif
        } content: {
            DocumentListView()
        } detail: {
            if let id = library.selection, library.node(id)?.isFile == true {
                EditorScreen(id: id, library: library.library).id(id)
            } else {
                ContentUnavailableView("No Document", systemImage: "doc.text", description: Text("Choose a document, or start a new one."))
            }
        }
        .task {
            await library.reload()
            if let open = LibraryLocation.documentToOpen(), library.node(open) != nil {
                library.place = .folder(LibraryPath.parent(of: open))
                library.selection = open
            }
        }
        .sheet(isPresented: $showingSettings) {
            NavigationStack {
                SettingsForm()
                    .navigationTitle("Settings")
                    #if os(iOS)
                    .navigationBarTitleDisplayMode(.inline)
                    #endif
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Done", systemImage: "checkmark") { showingSettings = false }
                                .buttonStyle(.glassProminent)
                                .tint(.marginAccent)
                        }
                    }
            }
        }
        .alert("Something Went Wrong", isPresented: Binding(get: { library.problem != nil }, set: { if !$0 { library.problem = nil } })) {
            Button("OK", role: .cancel) { library.problem = nil }
        } message: {
            Text(library.problem ?? "")
        }
    }
}

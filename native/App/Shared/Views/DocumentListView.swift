import MarginKit
import SwiftUI

/// The documents of a place: folders first, then documents with their date and a two-line
/// excerpt; search; swipe to the Trash; a context menu for rename, move, share and Trash.
struct DocumentListView: View {
    @Environment(LibraryModel.self) private var library
    @Environment(LockModel.self) private var lock
    @AppStorage(SettingsKey.sort) private var sort = SortOrder.modified
    @State private var renaming: Node?
    @State private var newName = ""
    @State private var confirmEmpty = false
    @State private var savingSearch = false
    @State private var smartName = ""
    /// The list's selection: one document is the open one; several are for the bulk bar.
    @State private var selected: Set<String> = []
    #if os(iOS)
    @State private var editMode = EditMode.inactive
    #endif

    var body: some View {
        selectable
            #if os(iOS)
            // A tap of the Taptic Engine when something goes to the Trash (swipe, menu).
            .sensoryFeedback(trigger: library.trash.count) { old, new in new > old ? .impact(weight: .medium) : nil }
            #endif
            // Files dropped on the list come into the folder shown (images as they are, Word and
            // other documents as Markdown).
            .dropDestination(for: URL.self) { urls, _ in
                let files = urls.filter(\.isFileURL)
                guard !files.isEmpty, library.place != .trash else { return false }
                Task { await library.importFiles(files) }
                return true
            }
            // Prompts are drawn above the lock screen, so locking closes them.
            .onChange(of: lock.isLocked) { _, locked in
                guard locked else { return }
                renaming = nil
                savingSearch = false
                confirmEmpty = false
            }
            .alert("Save as Smart Folder", isPresented: $savingSearch) {
                TextField("Name", text: $smartName)
                Button("Save") { Task { await library.saveSmartFolder(named: smartName, query: library.query) } }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("“\(library.query)” — it keeps finding new matches as you write.")
            }
            .alert("Rename", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
                TextField("Name", text: $newName)
                Button("Rename") {
                    if let node = renaming { Task { await library.rename(node.id, to: newName) } }
                    renaming = nil
                }
                Button("Cancel", role: .cancel) { renaming = nil }
            }
    }

    /// The list, its title, search and toolbar. (Split from `body` so Swift type-checks it in time.)
    var base: some View {
        @Bindable var library = library
        return Group {
            if library.place == .trash {
                TrashListView(confirmEmpty: $confirmEmpty)
            } else {
                documents
            }
        }
        #if os(macOS)
        // The window title is the open document (as in the Tauri app), the place beneath it; the
        // title's menu renames, moves, tags and sets a goal.
        .navigationTitle(lock.isLocked ? "Margin" : library.selection.flatMap { library.node($0)?.title } ?? library.place.title(libraryName: library.name))
        .navigationSubtitle(library.selection == nil || lock.isLocked ? "" : library.place.title(libraryName: library.name))
        .toolbarTitleMenu { if let id = library.selection, !lock.isLocked { TitleMenu(id: id) } }
        #else
        .navigationTitle(library.place.title(libraryName: library.name))
        #endif
        #if os(macOS)
        .navigationSplitViewColumnWidth(min: 240, ideal: 300, max: 440)
        #endif
        .searchable(text: $library.query, prompt: Text("Search"))
        .toolbar { if !lock.isLocked { toolbar } }
    }

    /// One selected document is the open one; several show the bulk bar.
    var selectable: some View {
        base
            .onChange(of: selected) { _, now in
                if now.count == 1, let only = now.first, library.selection != only { library.selection = only }
            }
            .onChange(of: library.selection, initial: true) { _, open in
                if let open, selected != [open] { selected = [open] }
                if open == nil, selected.count == 1 { selected = [] }
            }
            .safeAreaInset(edge: .bottom) {
                if selected.count > 1 { BulkBar(ids: Array(selected)) { selected = [] } }
            }
            #if os(iOS)
            .environment(\.editMode, $editMode)
            #endif
    }

    var documents: some View {
        @Bindable var library = library
        let folders = library.folders(in: library.place)
        let docs = library.documents(in: library.place, sort: sort)
        return list(folders: folders, docs: docs)
        .overlay {
            if library.isLoaded && folders.isEmpty && docs.isEmpty {
                if library.query.isEmpty {
                    ContentUnavailableView {
                        Label("No Documents", systemImage: "doc.text")
                    } description: {
                        Text("Start one with the compose button.")
                    } actions: {
                        Button("New Document") { Task { await library.newDocument() } }
                            .buttonStyle(.glassProminent)
                            .tint(.marginAccent)
                    }
                } else {
                    ContentUnavailableView.search(text: library.query)
                }
            }
        }
        .accessibilityIdentifier("documents")
    }

    /// The list: one selected document is the open one. On iPhone and iPad the list keeps a single
    /// selection — the collapsed split view pushes the document from it (with a set it didn't
    /// reliably) — and takes several only in Select Documents; on the Mac, ⌘-click selects several.
    @ViewBuilder
    func list(folders: [Node], docs: [Node]) -> some View {
        @Bindable var library = library
        #if os(iOS)
        if editMode.isEditing {
            List(selection: $selected) { rows(folders: folders, docs: docs) }
        } else {
            List(selection: $library.selection) { rows(folders: folders, docs: docs) }
        }
        #else
        List(selection: $selected) { rows(folders: folders, docs: docs) }
        #endif
    }

    @ViewBuilder
    func rows(folders: [Node], docs: [Node]) -> some View {
        // While searching: keep this search as a smart folder (it keeps finding new matches).
        if !library.query.isEmpty, library.place != .trash {
            Button {
                smartName = library.query
                savingSearch = true
            } label: {
                Label("Save “\(library.query)” as a Smart Folder", systemImage: "folder.badge.gearshape")
                    .foregroundStyle(Color.marginAccent)
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("save-smart-folder")
        }
        ForEach(folders) { folder in
            Button {
                library.place = .folder(folder.id)
            } label: {
                Label(folder.name, systemImage: "folder")
                    .badge(library.nodes.filter { $0.parent == folder.id }.count)
            }
            .buttonStyle(.plain)
            .contextMenu { menu(for: folder) }
            .swipeActions { trashButton(folder) }
        }
        ForEach(docs) { node in
            DocumentRow(node: node, excerpt: library.excerpt(node))
                .tag(node.id)
                .contextMenu { menu(for: node) }
                .swipeActions { trashButton(node) }
        }
    }

    @ToolbarContentBuilder
    var toolbar: some ToolbarContent {
        if let folder = library.place.folder, !folder.isEmpty {
            ToolbarItem(placement: .navigation) {
                Button("Enclosing Folder", systemImage: "chevron.up") {
                    library.place = .folder(LibraryPath.parent(of: folder))
                }
            }
        }
        if library.place != .trash {
            ToolbarItem(placement: .primaryAction) {
                Menu("More", systemImage: "ellipsis") {
                    if library.place.folder != nil {
                        Button("New Folder", systemImage: "folder.badge.plus") { Task { await library.newFolder() } }
                    }
                    if library.place != .recents {
                        Picker("Sort By", selection: $sort) {
                            ForEach(SortOrder.allCases) { Text($0.label).tag($0) }
                        }
                    }
                    #if os(iOS)
                    Button(editMode.isEditing ? "Done Selecting" : "Select Documents", systemImage: "checkmark.circle") {
                        withAnimation { editMode = editMode.isEditing ? .inactive : .active }
                        if !editMode.isEditing { selected = library.selection.map { [$0] } ?? [] }
                    }
                    // The Mac has these in its File menu.
                    Divider()
                    Button("Import…", systemImage: "square.and.arrow.down") { library.fileRequest = .importFiles }
                    Button("Export Library Archive…", systemImage: "archivebox") { library.fileRequest = .exportArchive }
                    Button("Restore Library Archive…", systemImage: "arrow.down.doc") { library.fileRequest = .restoreArchive }
                    #endif
                }
            }
            #if os(iOS)
            ToolbarSpacer(.flexible, placement: .bottomBar)
            DefaultToolbarItem(kind: .search, placement: .bottomBar)
            ToolbarSpacer(.fixed, placement: .bottomBar)
            ToolbarItem(placement: .bottomBar) {
                Button("New Document", systemImage: "square.and.pencil") { Task { await library.newDocument() } }
            }
            #else
            ToolbarItem(placement: .primaryAction) {
                Button("New Document", systemImage: "square.and.pencil") { Task { await library.newDocument() } }
            }
            #endif
        }
    }

    @ViewBuilder
    func menu(for node: Node) -> some View {
        Button("Rename…", systemImage: "pencil") {
            newName = node.isFile ? node.title : node.name
            renaming = node
        }
        Button(library.isFavorite(node.id) ? "Remove from Favorites" : "Add to Favorites",
               systemImage: library.isFavorite(node.id) ? "star.slash" : "star") {
            Task { await library.toggleFavorite(node.id) }
        }
        Menu("Move To", systemImage: "folder") {
            Button(library.name) { Task { await library.move(node.id, toFolder: "") } }
                .disabled(node.parent.isEmpty)
            ForEach(library.nodes.filter { $0.kind == .folder && $0.id != node.id && !$0.id.hasPrefix(node.id + "/") }) { folder in
                Button(folder.id) { Task { await library.move(node.id, toFolder: folder.id) } }
                    .disabled(folder.id == node.parent)
            }
        }
        if node.isFile {
            Button("Open in New Tab", systemImage: "plus.rectangle.on.rectangle") { library.openInTab(node.id) }
            ShareLink(item: library.url(node.id)) { Label("Share…", systemImage: "square.and.arrow.up") }
        }
        #if os(macOS)
        Button("Show in Finder", systemImage: "finder") {
            NSWorkspace.shared.activateFileViewerSelecting([library.url(node.id)])
        }
        #endif
        Divider()
        Button("Move to Trash", systemImage: "trash", role: .destructive) { Task { await library.moveToTrash(node.id) } }
    }

    func trashButton(_ node: Node) -> some View {
        Button("Trash", systemImage: "trash", role: .destructive) { Task { await library.moveToTrash(node.id) } }
    }
}

/// A document in the list: its title, when it changed, and how it begins.
struct DocumentRow: View {
    let node: Node
    let excerpt: String

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack(alignment: .firstTextBaseline) {
                Text(node.title).font(.headline).lineLimit(1)
                Spacer()
                Text(node.modified, format: .relative(presentation: .numeric, unitsStyle: .abbreviated))
                    .font(.caption).foregroundStyle(.secondary)
            }
            Text(excerpt.isEmpty ? String(localized: "Empty Document") : excerpt)
                .font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("doc-\(node.id)")
    }
}

/// The Trash: what was deleted and when; put back or delete for good.
struct TrashListView: View {
    @Environment(LibraryModel.self) private var library
    @Environment(LockModel.self) private var lock
    @Binding var confirmEmpty: Bool
    /// The item waiting for "Delete Immediately?" (it can't be undone, so Margin asks first).
    @State private var purging: TrashEntry?

    var body: some View {
        List {
            ForEach(library.trash) { entry in
                VStack(alignment: .leading, spacing: 3) {
                    Label(LibraryPath.title(of: entry.name), systemImage: entry.kind == .folder ? "folder" : "doc.text")
                        .font(.headline)
                    Text("From \(entry.parent.isEmpty ? library.name : entry.parent), \(entry.deleted.formatted(.relative(presentation: .named)))")
                        .font(.caption).foregroundStyle(.secondary)
                }
                .swipeActions(edge: .leading) {
                    Button("Put Back", systemImage: "arrow.uturn.backward") { Task { await library.restore(entry.tid) } }.tint(.blue)
                }
                .swipeActions {
                    Button("Delete", systemImage: "trash.slash", role: .destructive) { purging = entry }
                }
                .contextMenu {
                    Button("Put Back", systemImage: "arrow.uturn.backward") { Task { await library.restore(entry.tid) } }
                    Button("Delete Immediately", systemImage: "trash.slash", role: .destructive) { purging = entry }
                }
            }
        }
        .overlay {
            if library.trash.isEmpty {
                ContentUnavailableView("The Trash Is Empty", systemImage: "trash", description: Text("Documents you delete wait here until you empty it."))
            }
        }
        .toolbar {
            if !library.trash.isEmpty, !lock.isLocked {
                ToolbarItem(placement: .primaryAction) {
                    Button("Empty Trash", systemImage: "trash.slash", role: .destructive) { confirmEmpty = true }
                }
            }
        }
        .onChange(of: lock.isLocked) { _, locked in if locked { purging = nil } }
        .confirmationDialog("Permanently delete everything in the Trash?", isPresented: $confirmEmpty, titleVisibility: .visible) {
            Button("Empty Trash", role: .destructive) { Task { await library.emptyTrash() } }
        } message: {
            Text("You can’t undo this.")
        }
        .confirmationDialog(Text("Delete “\(LibraryPath.title(of: purging?.name ?? ""))” immediately?"),
                            isPresented: Binding(get: { purging != nil }, set: { if !$0 { purging = nil } }), titleVisibility: .visible,
                            presenting: purging) { entry in
            Button("Delete Immediately", role: .destructive) { Task { await library.purge(entry.tid) } }
        } message: { _ in
            Text("You can’t undo this.")
        }
    }
}

/// Several documents selected: Favorite, Trash, or clear the selection (the Tauri app's bulk bar),
/// floating in glass at the foot of the list.
struct BulkBar: View {
    @Environment(LibraryModel.self) private var library
    let ids: [String]
    let clear: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            Text("\(ids.count) selected").font(.callout.weight(.medium)).monospacedDigit()
            Spacer(minLength: 8)
            Button("Favorite", systemImage: "star") {
                let ids = ids
                clear()
                Task { await library.favoriteAll(ids) }
            }
            Button("Trash", systemImage: "trash", role: .destructive) {
                let ids = ids
                clear()
                Task { await library.trashAll(ids) }
            }
            Button("Clear selection", systemImage: "xmark", action: clear)
                .labelStyle(.iconOnly)
        }
        .buttonStyle(.glass)
        .padding(.horizontal, 14)
        .padding(.vertical, 8)
        .glassEffect(.regular, in: .capsule)
        .padding(.horizontal, 12)
        .padding(.bottom, 8)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("bulk-bar")
    }
}

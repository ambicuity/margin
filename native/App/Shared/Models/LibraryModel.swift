import MarginKit
import Observation
import SwiftUI

/// The library as the app shows it: its files, their text (for excerpts, tags and search),
/// the Trash and the metadata; and every change the writer makes to it. Loading runs off
/// the main actor; everything the views read is updated on it.
@Observable
final class LibraryModel {
    /// The library on disk; replaced when the writer chooses another folder (`switchRoot`).
    private(set) var library: Library
    private(set) var nodes: [Node] = []
    /// Text of every document, for excerpts, hashtags and search.
    private(set) var texts: [String: String] = [:]
    private(set) var trash: [TrashEntry] = []
    private(set) var meta = Meta()
    private(set) var isLoaded = false
    /// The last thing that went wrong, shown to the writer as an alert.
    var problem: String?
    /// A short note on what just happened ("Imported 3 files"), shown for a moment.
    var notice: String?
    /// A file panel a menu asked for (File ▸ Import…, Restore Library Archive…); the window shows it.
    var fileRequest: FileRequest?

    var place: Place = .library
    /// The open document's id. Opening one remembers the last, for Back (⌘[).
    var selection: String? {
        didSet {
            guard selection != oldValue, let selection else { return }
            tabs.opened(selection, from: oldValue)
            if !isNavigatingHistory && !isSwitchingTabs { history.opened(selection, from: oldValue) }
        }
    }
    /// Back and Forward through the documents opened.
    private(set) var history = NavigationHistory()
    @ObservationIgnored private var isNavigatingHistory = false
    @ObservationIgnored private var reloads = 0
    /// The changes run one after another (two never write `meta.json` or the Trash's index at once).
    @ObservationIgnored private var lastChange: Task<Void, Never>?
    /// The open tabs (the strip shows with two or more); see `TabList` for the rules.
    private(set) var tabs = TabList()
    /// Where to put the caret once a document opens (a text hit in the palette, a backlink).
    var pendingReveal: (id: String, range: NSRange)?
    /// The palette asked for (⇧⌘P commands and documents, ⌘O documents only).
    var palette: PaletteMode?
    /// The open document's actions, for the palette. Not observed: the editor rebuilds them on
    /// every render, and observing them made the window re-render itself without end.
    @ObservationIgnored var openEditor: (id: String, actions: () -> EditorActions)?
    /// The editor showing the selected document, if it is on screen.
    var editorActions: EditorActions? {
        guard let openEditor, openEditor.id == selection else { return nil }
        return openEditor.actions()
    }
    /// A prompt the title menu asked for (rename, tags, word goal).
    var titleEdit: TitleEdit?
    /// View ▸ Distraction Free (⇧⌘↩): only the page — the columns hidden, full screen on the Mac.
    var distractionFree = false
    var query = ""
    /// View ▸ Sidebar and Library (⌘1, ⌘2): the window shows or hides that column.
    var columnToggle: ColumnToggle?

    init(root: URL) {
        library = Library(root: root)
        sweep()
    }

    /// Saves a crash left unfinished are cleared away, off the main actor.
    private func sweep() {
        let library = library
        Task.detached(priority: .utility) { library.sweepUnfinishedSaves() }
    }

    // MARK: Tabs (⌘T, ⌘W, ⌃Tab — the Tauri app's)

    @ObservationIgnored private var isSwitchingTabs = false

    /// Opens a document in a tab of its own, beside the active one.
    func openInTab(_ id: String) {
        guard node(id)?.isFile == true else { return }
        tabs.openInTab(id, after: selection)
        open(id)
    }

    /// Shows a tab's document (not a step Back returns from, as in the Tauri app).
    func showTab(_ id: String) {
        guard node(id)?.isFile == true else { return }
        isSwitchingTabs = true
        open(id)
        isSwitchingTabs = false
    }

    func closeTab(_ id: String) {
        if let next = tabs.close(id, active: selection) { showTab(next) }
    }

    func cycleTab(_ delta: Int) {
        if let next = tabs.cycled(from: selection, by: delta) { showTab(next) }
    }

    func goBack() { navigate { $0.back(from: selection) } }
    func goForward() { navigate { $0.forward(from: selection) } }

    private func navigate(_ step: (inout NavigationHistory) -> String?) {
        history.forget { node($0) == nil }
        guard let target = step(&history) else { return }
        isNavigatingHistory = true
        selection = target
        isNavigatingHistory = false
    }

    /// Opens a document from anywhere (the palette, a link, a backlink), showing its folder.
    func open(_ id: String, revealing range: NSRange? = nil) {
        guard node(id)?.isFile == true else { return }
        if let range { pendingReveal = (id, range) }
        if place.folder != nil || place == .trash { place = .folder(LibraryPath.parent(of: id)) }
        selection = id
    }

    /// Opens another folder as the library. The open document is closed first (it saves into the
    /// library it came from); places, search and selection start again.
    func switchRoot(to root: URL) async {
        selection = nil
        tabs = TabList()
        history = NavigationHistory()
        place = .library
        query = ""
        isLoaded = false
        library = Library(root: root)
        sweep()
        await reload()
    }

    var name: String { library.root.lastPathComponent }

    // MARK: Loading

    func reload() async {
        reloads += 1
        let mine = reloads
        let library = self.library
        let loaded = await Task.detached(priority: .userInitiated) { () -> (nodes: [Node], texts: [String: String], trash: [TrashEntry], meta: Meta, error: String?) in
            do {
                let nodes = try library.tree()
                var texts: [String: String] = [:]
                for node in nodes where node.isFile && LibraryPath.isText(node.name) {
                    texts[node.id] = try? library.read(node.id)
                }
                return (nodes, texts, (try? library.trash()) ?? [], library.meta(), nil)
            } catch {
                return ([], [:], [], Meta(), error.localizedDescription)
            }
        }.value
        // A slower, earlier reload never replaces what a later one found.
        guard mine == reloads else { return }
        nodes = loaded.nodes
        texts = loaded.texts
        trash = loaded.trash
        meta = loaded.meta
        problem = loaded.error ?? problem
        isLoaded = true
        if let selection, !nodes.contains(where: { $0.id == selection }) { self.selection = nil }
        tabs.forget { id in !nodes.contains { $0.id == id } }
        if case .folder(let rel) = place, !rel.isEmpty, !nodes.contains(where: { $0.id == rel }) { place = .library }
    }

    // MARK: What a place shows

    /// Top-level folders, shown under the library in the sidebar.
    var topFolders: [Node] { nodes.filter { $0.kind == .folder && $0.parent.isEmpty } }

    /// Every hashtag with how many documents use it, most used first.
    var tags: [(tag: String, count: Int)] {
        var counts: [String: Int] = [:]
        for text in texts.values { for tag in Hashtags.extract(text) { counts[tag, default: 0] += 1 } }
        return counts.map { ($0.key, $0.value) }.sorted { $0.count != $1.count ? $0.count > $1.count : $0.tag < $1.tag }
    }

    func folders(in place: Place) -> [Node] {
        guard let folder = place.folder, query.isEmpty else { return [] }
        return nodes.filter { $0.kind == .folder && $0.parent == folder }.sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }

    func documents(in place: Place, sort: SortOrder) -> [Node] {
        let files = nodes.filter { $0.isFile && LibraryPath.isText($0.name) }
        var shown: [Node]
        switch place {
        case .folder(let folder):
            // Searching a folder searches everything inside it, subfolders too.
            shown = query.isEmpty ? files.filter { $0.parent == folder } : files.filter { folder.isEmpty || $0.id.hasPrefix(folder + "/") }
        case .recents:
            shown = Array(files.sorted { $0.modifiedMs > $1.modifiedMs }.prefix(30))
        case .tag(let tag):
            shown = files.filter { Hashtags.extract(texts[$0.id] ?? "").contains(tag) }
        case .smart(let name):
            let saved = SearchQuery(meta.smartFolders.first { $0.name == name }?.query ?? "")
            shown = saved.isEmpty ? [] : files.filter { saved.matches(searchDocument($0)) }
        case .trash:
            return []
        }
        if !query.isEmpty {
            // The library's search language, as in the Tauri app: "phrases", -words, OR, #tags, [ ]…
            let compiled = SearchQuery(query)
            shown = shown.filter { compiled.matches(searchDocument($0)) }
        }
        if place == .recents { return shown }
        switch sort {
        case .modified: return shown.sorted { $0.modifiedMs > $1.modifiedMs }
        case .created: return shown.sorted { $0.createdMs > $1.createdMs }
        case .name: return shown.sorted { $0.title.localizedStandardCompare($1.title) == .orderedAscending }
        }
    }

    func searchDocument(_ node: Node) -> SearchDocument {
        let text = texts[node.id] ?? ""
        return SearchDocument(name: node.name, text: text, tags: Hashtags.extract(text) + meta.fileTags(node.id))
    }

    // MARK: Favorites, goals, smart folders (meta.json)

    /// Favorites that still exist, in the writer's order.
    var favorites: [Node] { meta.favorites.compactMap { id in nodes.first { $0.id == id } } }

    func isFavorite(_ id: String) -> Bool { meta.favorites.contains(id) }

    func goal(for id: String) -> Int { Int(meta.goals[id] ?? 0) }

    func toggleFavorite(_ id: String) async { await changeMeta { $0.togglingFavorite(id) } }

    /// The bulk bar: every one becomes a favorite (ones that are already stay).
    func favoriteAll(_ ids: [String]) async {
        let adding = ids.filter { !isFavorite($0) }
        await changeMeta { meta in adding.reduce(meta) { $0.togglingFavorite($1) } }
    }

    /// The bulk bar: all to the Trash, in one change.
    func trashAll(_ ids: [String]) async {
        await changeClosing(ids, deselect: true) { lib in
            for id in ids { _ = try lib.moveToTrash(id) }
            return nil
        }
    }

    func setGoal(_ words: Int, for id: String) async { await changeMeta { $0.settingGoal(UInt32(max(0, words)), for: id) } }
    func setTags(_ tags: [String], for id: String) async { await changeMeta { $0.settingTags(tags, for: id) } }

    func saveSmartFolder(named name: String, query: String) async {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, !query.isEmpty else { return }
        await changeMeta { $0.addingSmartFolder(SmartFolder(name: trimmed, query: query)) }
        self.query = ""
        place = .smart(trimmed)
    }

    func removeSmartFolder(named name: String) async {
        if place == .smart(name) { place = .library }
        await changeMeta { $0.removingSmartFolder(named: name) }
    }

    private func changeMeta(_ edit: @escaping @Sendable (Meta) -> Meta) async {
        await change { try $0.updateMeta(edit); return nil }
    }

    func excerpt(_ node: Node) -> String {
        TextStats.excerpt(texts[node.id] ?? "", name: node.name)
    }

    func node(_ id: String?) -> Node? {
        guard let id else { return nil }
        return nodes.first { $0.id == id }
    }

    func url(_ id: String) -> URL { library.root.appendingPathComponent(id) }

    // MARK: Changes (each reloads, and reports what went wrong)

    /// Starts a document in the folder being shown (the library, in a smart folder) and opens it.
    func newDocument() async {
        let folder = place.folder ?? ""
        await change {
            let node = try $0.createFile(in: folder)
            return node.id
        }
    }

    func newFolder() async {
        let folder = place.folder ?? ""
        await change { _ = try $0.createFolder(in: folder); return nil }
    }

    func rename(_ id: String, to name: String) async {
        let isFile = node(id)?.isFile ?? false
        let ext = LibraryPath.split(LibraryPath.name(of: id)).ext
        // A document keeps its extension when the writer types just a title.
        let newName = isFile && !LibraryPath.isText(name) && !ext.isEmpty ? name + ext : name
        let wasOpen = selection == id
        await changeClosing([id]) { lib in
            let node = try lib.rename(id, to: newName)
            return wasOpen ? node.id : nil
        }
    }

    func move(_ id: String, toFolder folder: String) async {
        let wasOpen = selection == id
        await changeClosing([id]) { lib in
            let node = try lib.move(id, toFolder: folder)
            return wasOpen ? node.id : nil
        }
    }

    func moveToTrash(_ id: String) async {
        await changeClosing([id], deselect: true) { _ = try $0.moveToTrash(id); return nil }
    }

    func restore(_ tid: String) async {
        await change { _ = try $0.restore(tid); return nil }
    }

    func purge(_ tid: String) async {
        await change { try $0.purge(tid); return nil }
    }

    func emptyTrash() async {
        await change { try $0.emptyTrash(); return nil }
    }

    /// A change that takes documents away from their paths (rename, move, Trash). If the open
    /// document is one of them (or inside one), what is being written is saved first, and its
    /// editor may not save again under the old path — that would bring the old file back.
    func changeClosing(_ ids: [String], deselect: Bool = false, _ body: @escaping @Sendable (Library) throws -> String?) async {
        let open = selection
        let affected = open.map { open in ids.contains { open == $0 || open.hasPrefix($0 + "/") } } ?? false
        let editor = affected ? editorActions : nil
        // What is being written must be on disk first: if it can't be saved, nothing is renamed,
        // moved or trashed (the editor would be replaced by the file's older text).
        if let editor, !editor.save() {
            problem = String(localized: "Couldn’t Save")
            return
        }
        editor?.retire(true)
        let tabsBefore = tabs
        if affected && deselect { selection = nil }
        await change(body)
        // Still open under its old path: the change failed, and the editor saves as before.
        if let open, selection == open { editor?.retire(false) }
        // Renamed or moved: its tab keeps its place.
        if affected, !deselect, let open, let now = selection, now != open {
            var kept = tabsBefore
            kept.renamed(open, to: now)
            kept.forget { id in !nodes.contains { $0.id == id } }
            tabs = kept
        }
    }

    /// Runs one change off the main actor, then reloads; selects the returned id, if any.
    /// Changes wait their turn.
    func change(_ body: @escaping @Sendable (Library) throws -> String?) async {
        let earlier = lastChange
        let mine = Task { [weak self] in
            await earlier?.value
            await self?.perform(body)
        }
        lastChange = mine
        await mine.value
    }

    private func perform(_ body: @escaping @Sendable (Library) throws -> String?) async {
        let library = self.library
        let result = await Task.detached { () -> Result<String?, Error> in
            Result { try body(library) }
        }.value
        switch result {
        case .success(let select):
            await reload()
            if let select { selection = select }
        case .failure(let error):
            problem = error.localizedDescription
            await reload()
        }
    }

    /// After a save: the document's text (excerpts, tags, search) and its date (sorting).
    func saved(_ id: String, text: String) {
        texts[id] = text
        if let fresh = try? library.node(id), let i = nodes.firstIndex(where: { $0.id == id }) {
            nodes[i] = fresh
        }
    }
}

enum ColumnToggle { case sidebar, library }

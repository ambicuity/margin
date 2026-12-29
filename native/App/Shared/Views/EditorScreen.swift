import MarginKit
import SwiftUI

/// One document: the editor, or the preview (⌘R / ▶). The toolbar is the system's Liquid Glass:
/// View (focus, typewriter), Find, Outline, the document menu (favorite, word goal, version
/// history), Share, and Preview — the one prominent (tinted) action while it is on.
struct EditorScreen: View {
    @Environment(LibraryModel.self) private var library
    @Environment(LockModel.self) private var lock
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage(SettingsKey.editorFont) private var font = EditorFont.mono
    @AppStorage(SettingsKey.fontSize) private var fontSize = TextSize.standard
    @AppStorage(SettingsKey.lineWidth) private var lineWidth = LineWidth.medium
    @AppStorage(SettingsKey.focus) private var focus = FocusMode.off
    @AppStorage(SettingsKey.typewriter) private var typewriter = false
    @AppStorage(SettingsKey.template) private var template = Template.modern
    @AppStorage(SettingsKey.spelling) private var spelling = true
    @AppStorage(SettingsKey.grammar) private var grammar = true
    @AppStorage(SettingsKey.smartQuotes) private var smartQuotes = true
    @AppStorage(SettingsKey.styleCheck) private var styleCheck = false
    @AppStorage(SettingsKey.styleKinds) private var styleKinds = "filler,cliche,redundant,custom"
    @AppStorage(SettingsKey.styleWords) private var styleWords = ""
    @AppStorage(SettingsKey.syntaxOn) private var syntaxOn = false
    @AppStorage(SettingsKey.syntaxKinds) private var syntaxKinds = "adjective,noun,adverb,verb,conjunction"
    @AppStorage(SettingsKey.hiddenAuthors) private var hiddenAuthors = ""
    @AppStorage(SettingsKey.styleLanguage) private var styleLanguage = "auto"
    @AppStorage(SettingsKey.previewPaged) private var previewPaged = false
    @AppStorage(SettingsKey.previewSplit) private var previewSplit = false
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var assistant = AssistantModel()
    @State private var showingAssistant = false
    @State private var inspectorTab = InspectorTab.outline
    @State private var exporting: ExportFormat?
    @State private var exportFile: ExportFile?
    @State private var document: DocumentModel
    @State private var controller = EditorController()
    /// `-MarginPreview YES` opens in the preview (tests, demos; the argument domain isn't saved).
    @State private var isPreviewing = UserDefaults.standard.bool(forKey: "MarginPreview")
    @State private var showingOutline = false
    @State private var showingVersions = false
    @State private var insertingImage = false
    @State private var showingStatistics = false

    init(id: String, library: Library) {
        _document = State(initialValue: DocumentModel(id: id, library: library))
    }

    enum InspectorTab: String, CaseIterable { case outline, assistant, statistics }

    /// What the editor marks, from Settings (re-read whenever one of them changes).
    var marks: EditorMarks {
        _ = (styleCheck, styleKinds, styleWords, syntaxOn, syntaxKinds, hiddenAuthors, styleLanguage)
        return EditorMarks.fromSettings()
    }

    /// What the menus and the palette act on.
    var actions: EditorActions {
        EditorActions(controller: controller, togglePreview: { togglePreview() }, isPreviewing: editorHidden, isShowingPreview: isPreviewing,
                      toggleOutline: { showOutline() }, toggleAssistant: { showAssistant() }, showVersions: { document.save(); showingVersions = true },
                      export: { export($0) }, print: { printDocument() }, save: { document.save() }, isRetired: { document.isRetired }, insertImage: { insertingImage = true },
                      toggleStatistics: { showStatistics() }, copyAs: { copy($0) }, listen: { listen() },
                      markSelection: { markSelection($0) }, retire: { document.isRetired = $0 })
    }

    var countLabel: String { TextStats.label(words: document.words, goal: library.goal(for: document.id)) }

    var body: some View {
        @Bindable var document = document
        // Read here, not in `init`: SwiftUI builds (and throws away) an EditorScreen with every
        // render of the window, and only the one on screen gets a body. Before anything is read
        // from the model, so the first render already has the text.
        let _: Void = document.load()
        Group {
            if let problem = document.loadProblem {
                // Not opened, so nothing can be saved over it (a file that isn't UTF-8 text, or can't be read).
                ContentUnavailableView {
                    Label("Couldn’t open “\(document.title)”", systemImage: "exclamationmark.triangle")
                } description: {
                    Text(problem)
                } actions: {
                    Button("Try Again") { document.retryLoad() }
                }
                .accessibilityIdentifier("load-problem")
            } else if !document.isLoaded {
                Color.clear
            } else if isSplit {
                // Split Preview: write on the left, read on the right; the preview follows the editor.
                HStack(spacing: 0) {
                    editor
                    Divider()
                    // Its own view: only the preview follows the editor's scrolling, not this whole screen.
                    FollowingPreview(controller: controller) { line in preview(following: line) }
                }
            } else if isPreviewing {
                preview(following: nil)
            } else {
                editor
            }
        }
        .onChange(of: isSplit, initial: true) { _, split in controller.reportsScroll = split }
        // Two or more open documents: their tabs, above the page.
        .safeAreaInset(edge: .top, spacing: 0) {
            if library.tabs.ids.count > 1 { TabStrip() }
        }
        #if os(macOS)
        // The Mac's window title shows the place; the count sits in a glass bar at the foot of the
        // page, which reserves its room and takes part in the scroll edge effect.
        .safeAreaBar(edge: .bottom) {
            HStack {
                Backlinks(document: document.id)
                Spacer()
                WordCount(label: countLabel)
            }
        }
        .inspector(isPresented: Binding(get: { showingOutline || showingAssistant || showingStatistics },
                                        set: { if !$0 { showingOutline = false; showingAssistant = false; showingStatistics = false } })) {
            VStack(spacing: 0) {
                Picker("Inspector", selection: $inspectorTab) {
                    Text("Outline").tag(InspectorTab.outline)
                    Text("Assistant").tag(InspectorTab.assistant)
                    Text("Statistics").tag(InspectorTab.statistics)
                }
                .pickerStyle(.segmented)
                .labelsHidden()
                .padding(10)
                switch inspectorTab {
                case .outline: OutlineView(text: document.text, controller: controller, onSelect: { controller.reveal($0.location); showEditor() },
                                           onMove: moveSection)
                case .assistant: AssistantView(model: assistant, controller: controller, onSettings: openSettings)
                case .statistics: StatisticsView(text: document.text, controller: controller)
                }
            }
            .inspectorColumnWidth(min: 220, ideal: 300, max: 420)
        }
        #else
        .sheet(isPresented: $showingOutline) { outlineSheet.coveredWhenLocked() }
        .sheet(isPresented: $showingStatistics) {
            NavigationStack {
                StatisticsView(text: document.text, controller: controller)
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Done", systemImage: "checkmark") { showingStatistics = false }
                        }
                    }
            }
            .coveredWhenLocked()
            .presentationDetents([.medium, .large])
        }
        .sheet(isPresented: $showingAssistant) {
            NavigationStack {
                AssistantView(model: assistant, controller: controller, onSettings: { showingAssistant = false })
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Done", systemImage: "checkmark") { showingAssistant = false }
                        }
                    }
            }
            .coveredWhenLocked()
            .presentationDetents([.medium, .large])
            .presentationBackgroundInteraction(.enabled(upThrough: .medium))
        }
        #endif
        // The window's title and toolbar are outside the lock screen: nothing of the document there.
        .navigationTitle(lock.isLocked ? "Margin" : document.title)
        .onChange(of: lock.isLocked) { _, locked in
            guard locked else { return }
            exportFile = nil
            exporting = nil
            insertingImage = false
        }
        #if os(iOS)
        .toolbarTitleMenu { TitleMenu(id: document.id) }
        #endif
        .navigationSubtitle(lock.isLocked ? "" : countLabel)
        #if os(iOS)
        .navigationBarTitleDisplayMode(.inline)
        #endif
        // A document that couldn't be opened has nothing to preview, export or share.
        .toolbar { if document.isLoaded, !lock.isLocked { toolbar } }
        .sheet(isPresented: $showingVersions) { VersionHistoryView(document: document).coveredWhenLocked() }
        .fileExporter(isPresented: Binding(get: { exportFile != nil }, set: { if !$0 { exportFile = nil; exporting = nil } }),
                      document: exportFile, contentType: exporting?.type ?? .data,
                      defaultFilename: "\(document.title).\(exporting?.fileExtension ?? "")") { result in
            if case .failure(let error) = result { library.problem = error.localizedDescription }
        }
        // A locked Margin has no document for the menus to act on (Export, Print, Copy as…).
        .focusedSceneValue(\.editor, lock.isLocked || !document.isLoaded ? nil : actions)
        // By document: a screen that goes away after the next one has appeared clears only its own.
        .onAppear { library.openEditor = (document.id, { actions }) }
        .onDisappear { if library.openEditor?.id == document.id { library.openEditor = nil } }
        .onChange(of: document.savedText) { _, saved in library.saved(document.id, text: saved) }
        .onChange(of: library.nodes) { _, _ in document.reloadFromDisk() }
        .onChange(of: scenePhase) { _, phase in if phase != .active { document.save() } }
        .onDisappear { document.save() }
        .imageInsertion(isPresented: $insertingImage, document: document.id, controller: controller, library: library)
        .onAppear { connectLinks() }
        #if os(macOS)
        // ⌘Q: the scene doesn't always change phase before the app ends, so a change still in its
        // autosave wait would be lost. (The Tauri app's quit guard.)
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.willTerminateNotification)) { _ in document.save() }
        #endif
        .alert("Couldn’t Save", isPresented: Binding(get: { document.problem != nil }, set: { _ in })) {
            Button("Try Again") { document.save() }
        } message: {
            Text(document.problem ?? "")
        }
    }

    /// Side by side needs room: always on the Mac, on iPad at full width, never on iPhone.
    var isSplit: Bool {
        #if os(macOS)
        isPreviewing && previewSplit
        #else
        isPreviewing && previewSplit && sizeClass == .regular
        #endif
    }

    /// The preview alone is showing: nothing to format, find in or insert into.
    var editorHidden: Bool { isPreviewing && !isSplit }

    /// A jump into the text (the outline, a link, the assistant) shows the editor.
    func showEditor() {
        if !isSplit { isPreviewing = false }
    }

    func togglePreview() {
        if !isPreviewing { document.save() }
        isPreviewing.toggle()
    }

    var editor: some View {
        @Bindable var document = document
        return MarkdownEditorView(text: $document.text, authors: $document.authors, marks: marks, spelling: spelling, grammar: grammar, smartQuotes: smartQuotes,
                                  style: EditorStyle(font: font, size: fontSize), lineWidth: lineWidth.rawValue,
                                  behavior: EditorBehavior(focus: focus, typewriter: typewriter), controller: controller)
            .ignoresSafeArea(.container, edges: .bottom)
    }

    /// The preview: the typeset page, or the PDF's pages (View ▸ Preview as).
    @ViewBuilder
    func preview(following line: Int?) -> some View {
        if previewPaged {
            PDFPreview(text: document.text, template: template,
                       make: Exporter.pdfJob(title: document.title, text: document.text, id: document.id, library: library.library))
        } else {
            PreviewView(text: document.text, template: template, folderURL: library.url(document.id).deletingLastPathComponent(), libraryURL: library.library.root,
                        maxWidth: EditorStyle(font: font, size: fontSize).characterWidth * CGFloat(lineWidth.rawValue), followLine: line) {
                document.toggleTask(onLine: $0)
            }
            .environment(\.openURL, OpenURLAction { url in
                guard let name = WikilinkURL.name(url) else { return .systemAction }
                controller.openWikilink?(name)
                return .handled
            })
        }
    }

    var viewMenu: some View {
        Menu("View", systemImage: "eye") {
            Picker("Focus", selection: $focus) {
                ForEach(FocusMode.allCases) { Text($0.label).tag($0) }
            }
            Toggle("Typewriter", systemImage: "character.cursor.ibeam", isOn: $typewriter)
            Divider()
            // Submenus, so the menu stays short enough for an iPhone's screen.
            Picker("Template", systemImage: "textformat", selection: $template) {
                ForEach(Template.allCases) { Text($0.title).tag($0) }
            }
            .pickerStyle(.menu)
            Picker("Preview", systemImage: "doc.richtext", selection: $previewPaged) {
                Text("Web").tag(false)
                Text("PDF").tag(true)
            }
            .pickerStyle(.menu)
            #if os(macOS)
            Toggle("Split Preview", systemImage: "rectangle.split.2x1", isOn: $previewSplit)
            #else
            if sizeClass == .regular { Toggle("Split Preview", systemImage: "rectangle.split.2x1", isOn: $previewSplit) }
            #endif
            Divider()
            Button("Outline", systemImage: "list.bullet.indent") { showOutline() }
            Menu("Sections", systemImage: "rectangle.compress.vertical") {
                ForEach(FoldCommand.allCases) { command in
                    Button(command.title, systemImage: command.symbol) { controller.perform(command) }
                }
            }
            .disabled(editorHidden)
            Divider()
            Menu("Style Check", systemImage: "text.badge.checkmark") {
                Toggle("Style Check", isOn: $styleCheck)
                ForEach(StyleKind.offered, id: \.self) { kind in
                    Toggle(kind.label, isOn: setBinding($styleKinds, kind)).disabled(!styleCheck)
                }
            }
            Menu("Syntax Highlight", systemImage: "paintpalette") {
                Toggle("Syntax Highlight", isOn: $syntaxOn)
                ForEach(PartOfSpeech.allCases, id: \.self) { kind in
                    Toggle(kind.label, isOn: setBinding($syntaxKinds, kind)).disabled(!syntaxOn)
                }
            }
            Menu("Hide Authors", systemImage: "person.2.slash") {
                ForEach(Author.allCases, id: \.self) { author in
                    Toggle(author.label, isOn: setBinding($hiddenAuthors, author))
                }
            }
        }
    }

    /// A toggle for one member of a set kept in a string setting.
    func setBinding<E: RawRepresentable & Hashable & CaseIterable>(_ raw: Binding<String>, _ element: E) -> Binding<Bool> where E.RawValue == String {
        Binding(get: { StoredSet<E>.decode(raw.wrappedValue).contains(element) },
                set: { on in
                    var set = StoredSet<E>.decode(raw.wrappedValue)
                    if on { set.insert(element) } else { set.remove(element) }
                    raw.wrappedValue = StoredSet<E>.encode(set)
                })
    }

    func showOutline() {
        #if os(macOS)
        if showingOutline || showingAssistant || showingStatistics, inspectorTab == .outline { showingOutline = false; showingAssistant = false; showingStatistics = false; return }
        inspectorTab = .outline
        showingOutline = true
        #else
        showingOutline.toggle()
        #endif
    }

    /// [[Wikilinks]] clicked in the text open their document; a palette or backlink asked for a place in this one.
    func connectLinks() {
        let library = library
        controller.openWikilink = { name in
            let files = library.nodes.filter(\.isFile).map { (id: $0.id, name: $0.name) }
            if let id = Wikilinks.resolve(name, in: files) {
                library.open(id)
            } else {
                library.notice = String(localized: "No document named “\(name)”")
            }
        }
        controller.markSelection = { markSelection($0) }
        controller.runAssistant = { action in
            showEditor()
            #if os(macOS)
            inspectorTab = .assistant
            #endif
            showingAssistant = true
            assistant.run(action, controller: controller)
        }
        let id = document.id
        controller.wikilinkNames = { query in
            let files = library.nodes.filter { $0.isFile && LibraryPath.isText($0.name) }.map { (id: $0.id, name: $0.name) }
            return Wikilinks.suggestions(query, in: files, excluding: id).map { LibraryPath.title(of: $0.name) }
        }
        // `-MarginFoldAll YES` (development, screenshots): opens with every section folded.
        if UserDefaults.standard.bool(forKey: "MarginFoldAll") {
            DispatchQueue.main.async { controller.perform(.foldAll) }
        }
        if let reveal = library.pendingReveal, reveal.id == document.id {
            library.pendingReveal = nil
            showEditor()
            DispatchQueue.main.async { controller.select(reveal.range) }
        }
    }

    #if os(iOS)
    var outlineSheet: some View {
        NavigationStack {
            OutlineView(text: document.text, controller: controller, onSelect: { item in
                showEditor()
                showingOutline = false
                DispatchQueue.main.async { controller.reveal(item.location) }
            }, onMove: moveSection)
        }
        .presentationDetents([.medium, .large])
    }
    #endif

    /// A section moved in the outline: through the editor (one Undo puts it back), or straight into
    /// the text while the preview is showing.
    func moveSection(_ moved: Sections.Moved) {
        if !editorHidden, controller.textView != nil {
            let length = ((controller.textAndSelection?.0 ?? document.text) as NSString).length
            controller.apply(TextEdit(range: NSRange(location: 0, length: length), replacement: moved.text,
                                      selection: NSRange(location: moved.offset, length: 0)))
            controller.reveal(moved.offset)
        } else {
            document.text = moved.text
        }
    }

    func showStatistics() {
        #if os(macOS)
        if showingStatistics || showingOutline || showingAssistant, inspectorTab == .statistics {
            showingOutline = false; showingAssistant = false; showingStatistics = false; return
        }
        inspectorTab = .statistics
        showingStatistics = true
        #else
        showingStatistics.toggle()
        #endif
    }

    /// Edit ▸ Copy as HTML / Rich Text: the selection, or the whole document.
    func copy(_ kind: CopyAs.Kind) {
        let selection = editorHidden ? nil : controller.selectedText
        let lib = library.library, id = document.id
        library.notice = CopyAs.copy(kind, markdown: selection ?? document.text, isSelection: selection != nil) { lib.embed($0, from: id) }
    }

    /// Edit ▸ Listen: the selection, or the whole document, aloud; again to stop.
    func listen() {
        let selection = editorHidden ? nil : controller.selectedText
        Listener.shared.toggle(selection ?? document.text)
    }

    func showAssistant() {
        showEditor()
        #if os(macOS)
        if showingOutline || showingAssistant || showingStatistics, inspectorTab == .assistant { showingOutline = false; showingAssistant = false; showingStatistics = false; return }
        inspectorTab = .assistant
        showingAssistant = true
        #else
        showingAssistant = true
        #endif
    }

    func openSettings() {
        #if os(macOS)
        NSApp.sendAction(Selector(("showSettingsWindow:")), to: nil, from: nil)
        #endif
    }

    /// Marks the selection as written by `author` (Human clears the mark).
    func markSelection(_ author: Author) {
        guard let target = controller.target() else { return }
        document.authors = Authorship.mark(document.authors, from: target.range.location, to: NSMaxRange(target.range), author: author,
                                           length: ((controller.fullText ?? "") as NSString).length)
    }

    var documentMenu: some View {
        Menu("Document", systemImage: "ellipsis") {
            Button(library.isFavorite(document.id) ? "Remove from Favorites" : "Add to Favorites",
                   systemImage: library.isFavorite(document.id) ? "star.slash" : "star") {
                Task { await library.toggleFavorite(document.id) }
            }
            Button("Word Goal…", systemImage: "target") { library.titleEdit = .goal(document.id) }
            Button("Version History…", systemImage: "clock.arrow.circlepath") {
                document.save()
                showingVersions = true
            }
            Button("Insert Image…", systemImage: "photo.badge.plus") { insertingImage = true }
                .disabled(editorHidden)
            #if os(iOS)
            PhotoInsertButton(document: document.id, controller: controller)
                .disabled(editorHidden)
            #endif
            Button("Statistics", systemImage: "chart.bar.xaxis") { showStatistics() }
            Button("Copy as HTML", systemImage: "chevron.left.forwardslash.chevron.right") { copy(.html) }
            Button("Copy as Rich Text", systemImage: "doc.richtext") { copy(.rich) }
            Button("Listen", systemImage: "speaker.wave.2") { listen() }
            #if os(iOS)
            BacklinksMenu(document: document.id)
            #endif
            Menu("Mark Selection As", systemImage: "person.text.rectangle") {
                ForEach(Author.allCases, id: \.self) { author in
                    Button(author.label) { markSelection(author) }
                }
            }
            .disabled(editorHidden)
            Divider()
            Menu("Export", systemImage: "square.and.arrow.up.on.square") {
                ForEach(ExportFormat.allCases) { format in
                    Button(format.title, systemImage: format.symbol) { export(format) }
                }
            }
            Button("Print…", systemImage: "printer") { printDocument() }
        }
    }

    /// Builds the export and hands it to the system's Save dialog.
    func export(_ format: ExportFormat) {
        document.save()
        exportFile = ExportFile(data: Exporter.data(format, title: document.title, text: document.text, id: document.id, library: library.library))
        exporting = format
    }

    func printDocument() {
        document.save()
        Printing.print(pdf: Exporter.data(.pdf, title: document.title, text: document.text, id: document.id, library: library.library), title: document.title)
    }

    var previewToggle: some View {
        Group {
            if isPreviewing {
                Button("Edit", systemImage: "pencil") { isPreviewing = false }
                    .buttonStyle(.glassProminent)
                    .tint(.marginAccent)
            } else {
                Button("Preview", systemImage: "play.fill") { togglePreview() }
            }
        }
        .accessibilityIdentifier("preview-toggle")
    }

    @ToolbarContentBuilder
    var toolbar: some ToolbarContent {
        #if os(macOS)
        ToolbarItemGroup(placement: .primaryAction) {
            viewMenu
            Button("Find", systemImage: "magnifyingglass") { controller.find(replacing: false) }
                .disabled(editorHidden)
            Button("Assistant", systemImage: "sparkles") { showAssistant() }
            documentMenu
        }
        ToolbarItem(placement: .primaryAction) {
            ShareLink(item: library.url(document.id)) { Label("Share", systemImage: "square.and.arrow.up") }
        }
        ToolbarItem(placement: .primaryAction) { previewToggle }
        #else
        ToolbarItem(placement: .primaryAction) {
            ShareLink(item: library.url(document.id)) { Label("Share", systemImage: "square.and.arrow.up") }
        }
        ToolbarSpacer(.fixed, placement: .primaryAction)
        ToolbarItem(placement: .primaryAction) { previewToggle }
        // The bottom bar: one glass group for how the page looks and what to find in it.
        ToolbarItemGroup(placement: .bottomBar) {
            viewMenu
            Button("Find", systemImage: "magnifyingglass") { controller.find(replacing: true) }
                .disabled(editorHidden)
            Button("Assistant", systemImage: "sparkles") { showAssistant() }
        }
        ToolbarSpacer(.flexible, placement: .bottomBar)
        ToolbarItem(placement: .bottomBar) { documentMenu }
        #endif
    }
}

/// The word count and reading time (or progress towards a goal) in a Liquid Glass capsule.
struct WordCount: View {
    let label: String

    var body: some View {
        Text(label)
            .font(.callout)
            .monospacedDigit()
            .foregroundStyle(.secondary)
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .glassEffect(.regular, in: .capsule)
            .padding(.horizontal, 16)
            .padding(.bottom, 12)
            .accessibilityIdentifier("word-count")
    }
}

/// What the Mac's menus (and a hardware keyboard on iPad) act on: the focused document.
struct EditorActions {
    let controller: EditorController
    let togglePreview: () -> Void
    /// The preview is showing instead of the editor (Split Preview keeps the editor).
    let isPreviewing: Bool
    /// The preview is showing, alone or beside the editor.
    var isShowingPreview = false
    var toggleOutline: () -> Void = {}
    var toggleAssistant: () -> Void = {}
    var showVersions: () -> Void = {}
    var export: (ExportFormat) -> Void = { _ in }
    var print: () -> Void = {}
    /// Saves now; false when something is still unsaved (the write failed).
    var save: () -> Bool = { true }
    var isRetired: () -> Bool = { false }
    var insertImage: () -> Void = {}
    var toggleStatistics: () -> Void = {}
    var copyAs: (CopyAs.Kind) -> Void = { _ in }
    var listen: () -> Void = {}
    var markSelection: (Author) -> Void = { _ in }
    /// The library is renaming, moving or trashing this document (or has finished, without success).
    var retire: (Bool) -> Void = { _ in }
}

extension FocusedValues {
    @Entry var editor: EditorActions?
}

/// The preview beside the editor: the one view that reads the editor's top line.
struct FollowingPreview<Content: View>: View {
    let controller: EditorController
    @ViewBuilder let content: (Int) -> Content

    var body: some View { content(controller.topLine) }
}

import MarginKit
import SwiftUI

/// One document: the editor, or the preview (⌘R / ▶). The toolbar is the system's Liquid Glass:
/// View (focus, typewriter), Find, Outline, the document menu (favorite, word goal, version
/// history), Share, and Preview — the one prominent (tinted) action while it is on.
struct EditorScreen: View {
    @Environment(LibraryModel.self) private var library
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage(SettingsKey.editorFont) private var font = EditorFont.mono
    @AppStorage(SettingsKey.fontSize) private var fontSize = TextSize.standard
    @AppStorage(SettingsKey.lineWidth) private var lineWidth = LineWidth.medium
    @AppStorage(SettingsKey.focus) private var focus = FocusMode.off
    @AppStorage(SettingsKey.typewriter) private var typewriter = false
    @AppStorage(SettingsKey.template) private var template = Template.modern
    @State private var exporting: ExportFormat?
    @State private var exportFile: ExportFile?
    @State private var document: DocumentModel
    @State private var controller = EditorController()
    /// `-MarginPreview YES` opens in the preview (tests, demos; the argument domain isn't saved).
    @State private var isPreviewing = UserDefaults.standard.bool(forKey: "MarginPreview")
    @State private var showingOutline = false
    @State private var showingVersions = false
    @State private var editingGoal = false
    @State private var goalText = ""

    init(id: String, library: Library) {
        _document = State(initialValue: DocumentModel(id: id, library: library))
    }

    var countLabel: String { TextStats.label(words: document.words, goal: library.goal(for: document.id)) }

    var body: some View {
        @Bindable var document = document
        Group {
            if isPreviewing {
                PreviewView(text: document.text, template: template, folderURL: library.url(document.id).deletingLastPathComponent(), libraryURL: library.library.root,
                            maxWidth: EditorStyle(font: font, size: fontSize).characterWidth * CGFloat(lineWidth.rawValue)) {
                    document.toggleTask(onLine: $0)
                }
            } else {
                MarkdownEditorView(text: $document.text, style: EditorStyle(font: font, size: fontSize), lineWidth: lineWidth.rawValue,
                                   behavior: EditorBehavior(focus: focus, typewriter: typewriter), controller: controller)
                    .ignoresSafeArea(.container, edges: .bottom)
            }
        }
        #if os(macOS)
        // The Mac's window title shows the place; the count sits in a glass bar at the foot of the
        // page, which reserves its room and takes part in the scroll edge effect.
        .safeAreaBar(edge: .bottom, alignment: .trailing) { WordCount(label: countLabel) }
        .inspector(isPresented: $showingOutline) {
            OutlineView(text: document.text) { controller.reveal($0.location); isPreviewing = false }
                .inspectorColumnWidth(min: 180, ideal: 240, max: 360)
        }
        #else
        .sheet(isPresented: $showingOutline) {
            NavigationStack {
                OutlineView(text: document.text) { item in
                    isPreviewing = false
                    showingOutline = false
                    DispatchQueue.main.async { controller.reveal(item.location) }
                }
            }
            .presentationDetents([.medium, .large])
        }
        #endif
        .navigationTitle(document.title)
        .navigationSubtitle(countLabel)
        #if os(iOS)
        .navigationBarTitleDisplayMode(.inline)
        #endif
        .toolbar { toolbar }
        .sheet(isPresented: $showingVersions) { VersionHistoryView(document: document) }
        .fileExporter(isPresented: Binding(get: { exportFile != nil }, set: { if !$0 { exportFile = nil; exporting = nil } }),
                      document: exportFile, contentType: exporting?.type ?? .data,
                      defaultFilename: "\(document.title).\(exporting?.fileExtension ?? "")") { result in
            if case .failure(let error) = result { library.problem = error.localizedDescription }
        }
        .alert("Word Goal", isPresented: $editingGoal) {
            TextField("Words", text: $goalText)
            #if os(iOS)
                .keyboardType(.numberPad)
            #endif
            Button("Set") { Task { await library.setGoal(Int(goalText) ?? 0, for: document.id) } }
            Button("Remove Goal", role: .destructive) { Task { await library.setGoal(0, for: document.id) } }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("The word count shows how far along you are.")
        }
        .focusedSceneValue(\.editor, EditorActions(controller: controller, togglePreview: { isPreviewing.toggle() }, isPreviewing: isPreviewing,
                                                    toggleOutline: { showingOutline.toggle() }, showVersions: { document.save(); showingVersions = true },
                                                    export: { export($0) }, print: { printDocument() }))
        .onChange(of: document.savedText) { _, saved in library.saved(document.id, text: saved) }
        .onChange(of: library.nodes) { _, _ in document.reloadFromDisk() }
        .onChange(of: scenePhase) { _, phase in if phase != .active { document.save() } }
        .onDisappear { document.save() }
        .alert("Couldn’t Save", isPresented: Binding(get: { document.problem != nil }, set: { _ in })) {
            Button("Try Again") { document.save() }
        } message: {
            Text(document.problem ?? "")
        }
    }

    var viewMenu: some View {
        Menu("View", systemImage: "eye") {
            Picker("Focus", selection: $focus) {
                ForEach(FocusMode.allCases) { Text($0.label).tag($0) }
            }
            Toggle("Typewriter", systemImage: "character.cursor.ibeam", isOn: $typewriter)
            Divider()
            Picker("Template", selection: $template) {
                ForEach(Template.allCases) { Text($0.title).tag($0) }
            }
            Divider()
            Button("Outline", systemImage: "list.bullet.indent") { showingOutline.toggle() }
        }
    }

    var documentMenu: some View {
        Menu("Document", systemImage: "ellipsis") {
            Button(library.isFavorite(document.id) ? "Remove from Favorites" : "Add to Favorites",
                   systemImage: library.isFavorite(document.id) ? "star.slash" : "star") {
                Task { await library.toggleFavorite(document.id) }
            }
            Button("Word Goal…", systemImage: "target") {
                let goal = library.goal(for: document.id)
                goalText = goal > 0 ? String(goal) : ""
                editingGoal = true
            }
            Button("Version History…", systemImage: "clock.arrow.circlepath") {
                document.save()
                showingVersions = true
            }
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
                Button("Preview", systemImage: "play.fill") { document.save(); isPreviewing = true }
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
                .disabled(isPreviewing)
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
                .disabled(isPreviewing)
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
    let isPreviewing: Bool
    var toggleOutline: () -> Void = {}
    var showVersions: () -> Void = {}
    var export: (ExportFormat) -> Void = { _ in }
    var print: () -> Void = {}
}

extension FocusedValues {
    @Entry var editor: EditorActions?
}

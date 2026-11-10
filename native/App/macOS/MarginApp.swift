import MarginKit
import SwiftUI

@main
struct MarginApp: App {
    @State private var library: LibraryModel
    @State private var lock: LockModel
    @AppStorage(SettingsKey.appearance) private var appearance = Appearance.system
    @State private var watcher: WatcherHolder
    /// Margin's accent, read again when the system accent colour changes.
    @State private var accent = Color.marginAccent

    init() {
        Fonts.register()
        // Margin has its own tabs (documents in one window); the system's window tabs would be a second kind.
        NSWindow.allowsAutomaticWindowTabbing = false
        // Once: the writer's choices in the Tauri app, where they haven't chosen here yet.
        SettingsCarryOver.runOnce()
        WritingLanguage.applyToSpelling()
        let root = LibraryLocation.root()
        LibraryLocation.prepare(root)
        let model = LibraryModel(root: root)
        _library = State(initialValue: model)
        let lock = LockModel()
        _lock = State(initialValue: lock)
        Scripting.register(library: model, lock: lock)
        // Changes made outside Margin show up as they happen (and follow a change of library).
        let holder = WatcherHolder()
        holder.watch(model)
        _watcher = State(initialValue: holder)
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(library)
                .environment(lock)
                .tint(accent)
                .onReceive(DistributedNotificationCenter.default().publisher(for: SystemAccent.changed)) { _ in
                    Color.refreshMarginAccent()
                    accent = .marginAccent
                }
                .preferredColorScheme(appearance.colorScheme)
                .frame(minWidth: 760, minHeight: 480)
                .onChange(of: library.library.root) { _, _ in watcher.watch(library) }
        }
        .commands {
            TextEditingCommands()
            MarginCommands(library: library, lock: lock)
            MoreCommands(library: library)
        }

        Settings {
            SettingsForm()
                .environment(library)
                .environment(lock)
                .frame(width: 460)
                .preferredColorScheme(appearance.colorScheme)
        }
    }
}

/// The menu bar: File ▸ New, Format ▸ Bold…, View ▸ Preview — each acting on the focused document.
/// Edit ▸ Copy as…, Listen, Smart Quotes, and the Go menu (a second set: one `Commands` holds
/// ten groups at most).
struct MoreCommands: Commands {
    let library: LibraryModel
    @FocusedValue(\.editor) private var editor
    @AppStorage(SettingsKey.smartQuotes) private var smartQuotes = true

    var body: some Commands {
        CommandGroup(after: .pasteboard) {
            Divider()
            // ⌥⌘C is Code Block here, so Copy as HTML has no key yet (it's ⌥⌘C in the Tauri app).
            Button("Copy as HTML") { editor?.copyAs(.html) }
                .disabled(editor == nil)
            Button("Copy as Rich Text") { editor?.copyAs(.rich) }
                .keyboardShortcut("c", modifiers: [.command, .option, .shift])
                .disabled(editor == nil)
            // ⌥⌘L is Bulleted List here (Listen's key in the Tauri app).
            Button("Listen") { editor?.listen() }
                .disabled(editor == nil)
            Toggle("Smart Quotes", isOn: $smartQuotes)
            Menu("Mark Selection As") {
                ForEach(Author.allCases, id: \.self) { author in
                    Button(author.label) { editor?.markSelection(author) }
                }
            }
            .disabled(editor == nil || editor?.isPreviewing == true)
        }
        CommandMenu("Go") {
            Button("Back") { library.goBack() }
                .keyboardShortcut("[")
                .disabled(!library.history.canGoBack)
            Button("Forward") { library.goForward() }
                .keyboardShortcut("]")
                .disabled(!library.history.canGoForward)
            Divider()
            // Never disabled: with one tab they do nothing, and a key can't be lost to a stale menu.
            Button("Next Tab") { library.cycleTab(1) }
                .keyboardShortcut(.tab, modifiers: .control)
            Button("Previous Tab") { library.cycleTab(-1) }
                .keyboardShortcut(.tab, modifiers: [.control, .shift])
            Divider()
            Button(library.name) { library.place = .library }
            Button("Recents") { library.place = .recents }
            Button("Trash") { library.place = .trash }
        }
    }
}

/// The library's file watcher, replaced when the writer opens another library.
@MainActor
final class WatcherHolder {
    private var watcher: LibraryWatcher?

    func watch(_ library: LibraryModel) {
        watcher = LibraryWatcher(root: library.library.root) { Task { await library.reload() } }
    }
}

struct MarginCommands: Commands {
    let library: LibraryModel
    let lock: LockModel
    @FocusedValue(\.editor) private var editor
    @AppStorage(SettingsKey.focus) private var focus = FocusMode.off
    @AppStorage(SettingsKey.typewriter) private var typewriter = false
    @AppStorage(SettingsKey.fontSize) private var fontSize = TextSize.standard
    @AppStorage(SettingsKey.previewSplit) private var previewSplit = false
    @AppStorage(SettingsKey.previewPaged) private var previewPaged = false

    var body: some Commands {
        CommandGroup(replacing: .newItem) {
            Button("New Document") { Task { await library.newDocument() } }
                .keyboardShortcut("n")
            Button("New Folder") { Task { await library.newFolder() } }
                .keyboardShortcut("n", modifiers: [.command, .shift])
            Divider()
            Button("New Tab") { library.palette = .tab }
                .keyboardShortcut("t")
            Button("Open Quickly…") { library.palette = .documents }
                .keyboardShortcut("o")
            Button("Command Palette") { library.palette = .commands }
                .keyboardShortcut("p", modifiers: [.command, .shift])
        }
        CommandGroup(after: .importExport) {
            Button("Import…") { library.fileRequest = .importFiles }
            Button("Export Library Archive…") { library.fileRequest = .exportArchive }
            Button("Restore Library Archive…") { library.fileRequest = .restoreArchive }
        }
        CommandMenu("Format") {
            command(.bold, "b")
            command(.italic, "i")
            command(.strikethrough, "x", [.command, .shift])
            command(.code, "`")
            command(.link, "k")
            Divider()
            command(.heading, "h", [.command, .option])
            command(.bulletList, "l", [.command, .option])
            command(.numberedList, "o", [.command, .option])
            command(.taskList, "t", [.command, .option])
            command(.quote, "'")
            command(.codeBlock, "c", [.command, .option])
            Divider()
            Button("Insert Image…") { editor?.insertImage() }
                .disabled(editor == nil || editor?.isPreviewing == true)
            Divider()
            Button("Insert Table") { editor?.controller.insertBlock(TableEditing.newTable) }
                .disabled(editor == nil || editor?.isPreviewing == true)
            // ⌥⌘T is Task List here (Format Table's key in the Tauri app).
            Button("Format Table") { editor?.controller.formatTable() }
                .disabled(editor == nil || editor?.isPreviewing == true)
            Button("Divider") { editor?.controller.insertBlock("---") }
                .disabled(editor == nil || editor?.isPreviewing == true)
        }
        CommandGroup(after: .toolbar) {
            Button(editor?.isShowingPreview == true ? "Hide Preview" : "Show Preview") { editor?.togglePreview() }
                .keyboardShortcut("r")
                .disabled(editor == nil)
            Toggle("Split Preview", isOn: $previewSplit)
            Picker("Preview", selection: $previewPaged) {
                Text("Web").tag(false)
                Text("PDF").tag(true)
            }
            // The Tauri app's key; the authors hidden are chosen in the toolbar's View menu.
            Button("Hide Authors") { HideAuthors.toggle() }
                .keyboardShortcut("a", modifiers: [.command, .shift])
            Picker("Focus", selection: $focus) {
                Text("Off").tag(FocusMode.off).keyboardShortcut("d", modifiers: [.command, .option])
                Text("Sentence").tag(FocusMode.sentence).keyboardShortcut("d")
                Text("Paragraph").tag(FocusMode.paragraph).keyboardShortcut("d", modifiers: [.command, .shift])
            }
            Toggle("Typewriter", isOn: $typewriter)
                .keyboardShortcut("t", modifiers: [.command, .control])
            Button("Outline") { editor?.toggleOutline() }
                .keyboardShortcut("o", modifiers: [.command, .control])
                .disabled(editor == nil)
            Button("Assistant") { editor?.toggleAssistant() }
                .keyboardShortcut("j", modifiers: [.command, .control])
                .disabled(editor == nil)
            Divider()
        }
        CommandGroup(replacing: .saveItem) {
            // ⌘W closes the tab while there are several (the Tauri app's), the window otherwise.
            Button(library.tabs.ids.count > 1 ? "Close Tab" : "Close") {
                if library.tabs.ids.count > 1, let id = library.selection { library.closeTab(id) } else { NSApp.keyWindow?.performClose(nil) }
            }
            .keyboardShortcut("w")
            // Margin saves as you write; ⌘S saves now (the Tauri app's File ▸ Save).
            Button("Save") { _ = editor?.save() }
                .keyboardShortcut("s")
                .disabled(editor == nil)
        }
        CommandGroup(after: .saveItem) {
            Button("Version History…") { editor?.showVersions() }
                .disabled(editor == nil)
            Menu("Export") {
                ForEach(ExportFormat.allCases) { format in
                    Button(format.title) { editor?.export(format) }
                }
            }
            .disabled(editor == nil)
        }
        CommandGroup(after: .toolbar) {
            // Text size, as in the Tauri app's View menu (the Settings stepper's range).
            Button("Bigger") { fontSize = min(fontSize + 1, TextSize.range.upperBound) }
                .keyboardShortcut("=")
                .disabled(fontSize >= TextSize.range.upperBound)
            Button("Smaller") { fontSize = max(fontSize - 1, TextSize.range.lowerBound) }
                .keyboardShortcut("-")
                .disabled(fontSize <= TextSize.range.lowerBound)
            Button("Actual Size") { fontSize = TextSize.standard }
                .keyboardShortcut("0")
                .disabled(fontSize == TextSize.standard)
            Divider()
            Button("Statistics") { editor?.toggleStatistics() }
                .keyboardShortcut("4")
                .disabled(editor == nil)
            Button("Distraction Free") { library.distractionFree.toggle() }
                .keyboardShortcut(.return, modifiers: [.command, .shift])
            Divider()
            // Folding, with the Tauri app's keys.
            fold(.fold, .leftArrow, [.command, .option])
            fold(.unfold, .rightArrow, [.command, .option])
            fold(.foldAll, .leftArrow, [.command, .option, .shift])
            fold(.unfoldAll, .rightArrow, [.command, .option, .shift])
            Divider()
        }
        CommandGroup(after: .appSettings) {
            Button("Lock Margin") { lock.lockNow() }
                .keyboardShortcut("l", modifiers: [.command, .control])
                .disabled(lock.setting == .off)
        }
        CommandGroup(replacing: .printItem) {
            Button("Print…") { editor?.print() }
                .keyboardShortcut("p")
                .disabled(editor == nil)
        }
    }

    func fold(_ command: FoldCommand, _ key: KeyEquivalent, _ modifiers: EventModifiers) -> some View {
        Button(command.title) { editor?.controller.perform(command) }
            .keyboardShortcut(key, modifiers: modifiers)
            .disabled(editor == nil || editor?.isPreviewing == true)
    }

    func command(_ command: MarkdownCommand, _ key: KeyEquivalent, _ modifiers: EventModifiers = .command) -> some View {
        Button(command.title) { editor?.controller.perform(command) }
            .keyboardShortcut(key, modifiers: modifiers)
            .disabled(editor == nil || editor?.isPreviewing == true)
    }
}

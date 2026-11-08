import MarginKit
import SwiftUI

@main
struct MarginApp: App {
    @State private var library: LibraryModel
    @State private var lock: LockModel
    @AppStorage(SettingsKey.appearance) private var appearance = Appearance.system
    @State private var watcher: WatcherHolder

    init() {
        Fonts.register()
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
                .tint(.marginAccent)
                .preferredColorScheme(appearance.colorScheme)
                .frame(minWidth: 760, minHeight: 480)
                .onChange(of: library.library.root) { _, _ in watcher.watch(library) }
        }
        .commands {
            TextEditingCommands()
            MarginCommands(library: library, lock: lock)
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

    var body: some Commands {
        CommandGroup(replacing: .newItem) {
            Button("New Document") { Task { await library.newDocument() } }
                .keyboardShortcut("n")
            Button("New Folder") { Task { await library.newFolder() } }
                .keyboardShortcut("n", modifiers: [.command, .shift])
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
        }
        CommandGroup(after: .toolbar) {
            Button(editor?.isPreviewing == true ? "Hide Preview" : "Show Preview") { editor?.togglePreview() }
                .keyboardShortcut("r")
                .disabled(editor == nil)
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
            // Margin saves as you write; ⌘S saves now (the Tauri app's File ▸ Save).
            Button("Save") { editor?.save() }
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

    func command(_ command: MarkdownCommand, _ key: KeyEquivalent, _ modifiers: EventModifiers = .command) -> some View {
        Button(command.title) { editor?.controller.perform(command) }
            .keyboardShortcut(key, modifiers: modifiers)
            .disabled(editor == nil || editor?.isPreviewing == true)
    }
}

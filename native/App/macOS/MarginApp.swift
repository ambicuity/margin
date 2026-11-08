import MarginKit
import SwiftUI

@main
struct MarginApp: App {
    @State private var library: LibraryModel
    @AppStorage(SettingsKey.appearance) private var appearance = Appearance.system

    init() {
        Fonts.register()
        let root = LibraryLocation.root()
        LibraryLocation.prepare(root)
        _library = State(initialValue: LibraryModel(root: root))
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(library)
                .tint(.marginAccent)
                .preferredColorScheme(appearance.colorScheme)
                .frame(minWidth: 760, minHeight: 480)
        }
        .commands { MarginCommands(library: library) }

        Settings {
            SettingsForm()
                .environment(library)
                .frame(width: 460)
                .preferredColorScheme(appearance.colorScheme)
        }
    }
}

/// The menu bar: File ▸ New, Format ▸ Bold…, View ▸ Preview — each acting on the focused document.
struct MarginCommands: Commands {
    let library: LibraryModel
    @FocusedValue(\.editor) private var editor

    var body: some Commands {
        CommandGroup(replacing: .newItem) {
            Button("New Document") { Task { await library.newDocument() } }
                .keyboardShortcut("n")
            Button("New Folder") { Task { await library.newFolder() } }
                .keyboardShortcut("n", modifiers: [.command, .shift])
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
        }
        CommandGroup(after: .toolbar) {
            Button(editor?.isPreviewing == true ? "Hide Preview" : "Show Preview") { editor?.togglePreview() }
                .keyboardShortcut("r")
                .disabled(editor == nil)
        }
    }

    func command(_ command: MarkdownCommand, _ key: KeyEquivalent, _ modifiers: EventModifiers = .command) -> some View {
        Button(command.title) { editor?.controller.perform(command) }
            .keyboardShortcut(key, modifiers: modifiers)
            .disabled(editor == nil || editor?.isPreviewing == true)
    }
}

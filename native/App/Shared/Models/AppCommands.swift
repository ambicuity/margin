import MarginKit
import SwiftUI

/// One thing the palette can do: a menu command, findable by name (⇧⌘P).
struct AppCommand: Identifiable {
    let id: String
    let title: String
    let group: String
    var shortcut = ""
    let run: @MainActor () -> Void
}

/// Every command the palette offers — the menus' commands, for the window in front: the
/// library's always, the document's when one is open. The Tauri app's palette commands.
@MainActor
enum AppCommands {
    static func all(library: LibraryModel, editor: EditorActions?, lock: LockModel) -> [AppCommand] {
        let file = String(localized: "File"), edit = String(localized: "Edit"), format = String(localized: "Format")
        let view = String(localized: "View"), go = String(localized: "Go")
        let defaults = UserDefaults.standard
        var list: [AppCommand] = [
            AppCommand(id: "newDocument", title: String(localized: "New Document"), group: file, shortcut: "⌘N") { Task { await library.newDocument() } },
            AppCommand(id: "newFolder", title: String(localized: "New Folder"), group: file, shortcut: "⇧⌘N") { Task { await library.newFolder() } },
            AppCommand(id: "newTab", title: String(localized: "New Tab"), group: file, shortcut: "⌘T") { library.palette = .tab },
            AppCommand(id: "import", title: String(localized: "Import…"), group: file) { library.fileRequest = .importFiles },
            AppCommand(id: "exportArchive", title: String(localized: "Export Library Archive…"), group: file) { library.fileRequest = .exportArchive },
            AppCommand(id: "restoreArchive", title: String(localized: "Restore Library Archive…"), group: file) { library.fileRequest = .restoreArchive },
            AppCommand(id: "smartQuotes", title: String(localized: "Smart Quotes"), group: edit) {
                defaults.set(!(defaults.object(forKey: SettingsKey.smartQuotes) as? Bool ?? true), forKey: SettingsKey.smartQuotes)
            },
            AppCommand(id: "back", title: String(localized: "Back"), group: go, shortcut: "⌘[") { library.goBack() },
            AppCommand(id: "forward", title: String(localized: "Forward"), group: go, shortcut: "⌘]") { library.goForward() },
            AppCommand(id: "goLibrary", title: library.name, group: go) { library.place = .library },
            AppCommand(id: "goRecents", title: String(localized: "Recents"), group: go) { library.place = .recents },
            AppCommand(id: "goTrash", title: String(localized: "Trash"), group: go) { library.place = .trash },
        ]
        if library.tabs.ids.count > 1 {
            list += [
                AppCommand(id: "closeTab", title: String(localized: "Close Tab"), group: file, shortcut: "⌘W") { if let id = library.selection { library.closeTab(id) } },
                AppCommand(id: "nextTab", title: String(localized: "Next Tab"), group: go, shortcut: "⌃⇥") { library.cycleTab(1) },
                AppCommand(id: "previousTab", title: String(localized: "Previous Tab"), group: go, shortcut: "⌃⇧⇥") { library.cycleTab(-1) },
            ]
        }
        if lock.setting != .off {
            list.append(AppCommand(id: "lock", title: String(localized: "Lock Margin"), group: file, shortcut: "⌃⌘L") { lock.lockNow() })
        }
        guard let editor else { return list }
        let id = library.selection
        list += [
            AppCommand(id: "save", title: String(localized: "Save"), group: file, shortcut: "⌘S") { _ = editor.save() },
            AppCommand(id: "versionHistory", title: String(localized: "Version History…"), group: file) { editor.showVersions() },
            AppCommand(id: "print", title: String(localized: "Print…"), group: file, shortcut: "⌘P") { editor.print() },
        ]
        list += ExportFormat.allCases.map { format in
            AppCommand(id: "export-\(format.rawValue)", title: String(localized: "Export as \(format.name)"), group: file) { editor.export(format) }
        }
        if let id {
            list.append(AppCommand(id: "favorite", title: library.isFavorite(id) ? String(localized: "Remove from Favorites") : String(localized: "Add to Favorites"),
                                   group: file) { Task { await library.toggleFavorite(id) } })
            list.append(AppCommand(id: "moveToTrash", title: String(localized: "Move to Trash"), group: file) { Task { await library.moveToTrash(id) } })
        }
        list += [
            AppCommand(id: "find", title: String(localized: "Find…"), group: edit, shortcut: "⌘F") { editor.controller.find(replacing: false) },
            AppCommand(id: "findReplace", title: String(localized: "Find and Replace…"), group: edit, shortcut: "⌥⌘F") { editor.controller.find(replacing: true) },
            AppCommand(id: "copyAsHtml", title: String(localized: "Copy as HTML"), group: edit, shortcut: "⌥⌘C") { editor.copyAs(.html) },
            AppCommand(id: "copyAsRichText", title: String(localized: "Copy as Rich Text"), group: edit, shortcut: "⌥⇧⌘C") { editor.copyAs(.rich) },
            AppCommand(id: "listen", title: String(localized: "Listen"), group: edit, shortcut: "⌥⌘L") { editor.listen() },
            AppCommand(id: "preview", title: editor.isShowingPreview ? String(localized: "Hide Preview") : String(localized: "Show Preview"), group: view, shortcut: "⌘R") { editor.togglePreview() },
            AppCommand(id: "splitPreview", title: String(localized: "Split Preview"), group: view) {
                defaults.set(!defaults.bool(forKey: SettingsKey.previewSplit), forKey: SettingsKey.previewSplit)
            },
            AppCommand(id: "hideAuthors", title: String(localized: "Hide Authors"), group: view, shortcut: "⇧⌘A") { HideAuthors.toggle() },
            AppCommand(id: "outline", title: String(localized: "Outline"), group: view, shortcut: "⌘3") { editor.toggleOutline() },
            AppCommand(id: "assistant", title: String(localized: "Assistant"), group: view, shortcut: "⌃⌘J") { editor.toggleAssistant() },
            AppCommand(id: "statistics", title: String(localized: "Statistics"), group: view, shortcut: "⌘4") { editor.toggleStatistics() },
            AppCommand(id: "typewriter", title: String(localized: "Typewriter"), group: view, shortcut: "⇧⌘T") {
                defaults.set(!defaults.bool(forKey: SettingsKey.typewriter), forKey: SettingsKey.typewriter)
            },
        ]
        list += FocusMode.allCases.map { mode in
            AppCommand(id: "focus-\(mode.rawValue)", title: String(localized: "Focus: \(mode.name)"), group: view) {
                defaults.set(mode.rawValue, forKey: SettingsKey.focus)
            }
        }
        if !editor.isPreviewing {
            let keys: [MarkdownCommand: String] = [.bold: "⌘B", .italic: "⌘I", .strikethrough: "⇧⌘X", .code: "⇧⌘C", .link: "⌘K",
                                                   .bulletList: "⇧⌘8", .numberedList: "⇧⌘7", .taskList: "⇧⌘9", .quote: "⌘'"]
            list += MarkdownCommand.allCases.map { command in
                AppCommand(id: "format-\(command)", title: command.title, group: format, shortcut: keys[command] ?? "") { editor.controller.perform(command) }
            }
            list += (1...3).map { level in
                AppCommand(id: "heading-\(level)", title: String(localized: "Heading \(level)"), group: format, shortcut: "⌥⌘\(level)") { editor.controller.heading(level) }
            }
            list.append(AppCommand(id: "insertImage", title: String(localized: "Insert Image…"), group: format) { editor.insertImage() })
            list += [
                AppCommand(id: "insertTable", title: String(localized: "Insert Table"), group: format) { editor.controller.insertBlock(TableEditing.newTable) },
                AppCommand(id: "formatTable", title: String(localized: "Format Table"), group: format, shortcut: "⌥⌘T") { editor.controller.formatTable() },
                AppCommand(id: "divider", title: String(localized: "Divider"), group: format) { editor.controller.insertBlock("---") },
            ]
            let shortcuts: [FoldCommand: String] = [.fold: "⌥⌘←", .unfold: "⌥⌘→", .foldAll: "⌥⇧⌘←", .unfoldAll: "⌥⇧⌘→"]
            list += FoldCommand.allCases.map { command in
                AppCommand(id: "fold-\(command.rawValue)", title: command.title, group: view, shortcut: shortcuts[command] ?? "") { editor.controller.perform(command) }
            }
            // The writer's snippets (Settings ▸ Snippets), by abbreviation and first line.
            let snippetsGroup = String(localized: "Snippets")
            list += SnippetStore.load().map { snippet in
                let first = snippet.text.split(separator: "\n").first.map { String($0.prefix(40)) } ?? ""
                return AppCommand(id: "snippet-\(snippet.abbr)", title: "\(snippet.abbr) — \(first)", group: snippetsGroup, shortcut: "⇥") {
                    editor.controller.insert(snippet)
                }
            }
        }
        return list
    }
}

extension ExportFormat {
    /// The format's own name (the same in every language).
    var name: String {
        switch self {
        case .pdf: "PDF"
        case .word: "Word"
        case .html: "HTML"
        case .markdown: "Markdown"
        }
    }
}

extension FocusMode {
    var name: String {
        switch self {
        case .off: String(localized: "Off")
        case .sentence: String(localized: "Sentence")
        case .paragraph: String(localized: "Paragraph")
        }
    }
}

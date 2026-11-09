import MarginKit
import SwiftUI

extension SettingsKey {
    /// The writer's snippets, as JSON (the Tauri app's shape: `[{abbr, text}]`).
    static let snippets = "snippets"
}

/// Settings ▸ Snippets, read and written as JSON in UserDefaults.
enum SnippetStore {
    static func load() -> [Snippet] {
        let stored = UserDefaults.standard.object(forKey: SettingsKey.snippets)
        // Saved as a JSON string; a launch argument's `[…]` arrives already parsed into an array.
        let data: Data? = switch stored {
        case let text as String: text.data(using: .utf8)
        case let array as [Any]: try? JSONSerialization.data(withJSONObject: array)
        default: nil
        }
        guard let data else { return [] }
        do {
            return Snippet.clean(try JSONDecoder().decode([Snippet].self, from: data))
        } catch {
            NSLog("Margin couldn’t read the snippets: \(error.localizedDescription)")
            return []
        }
    }

    static func save(_ list: [Snippet]) {
        let clean = Snippet.clean(list)
        guard let data = try? JSONEncoder().encode(clean) else { return }
        UserDefaults.standard.set(String(decoding: data, as: UTF8.self), forKey: SettingsKey.snippets)
    }
}

/// Tab, Shift-Tab and Return in the editor, before the text view's own handling: a snippet
/// (Tab after its abbreviation), then tables (Tab between cells, Return adds a row), then lists
/// and quotes (Return continues them). False lets the key do its usual job.
enum EditorKey { case tab, backtab, newline }

extension EditorController {
    func handle(_ key: EditorKey) -> Bool {
        guard let textView else { return false }
        #if os(macOS)
        let (text, selection) = (textView.string, textView.selectedRange())
        #else
        let (text, selection) = (textView.text ?? "", textView.selectedRange)
        #endif
        let edit: TextEdit?
        switch key {
        case .tab:
            edit = (selection.length == 0 ? Snippet.expansion(in: text, caret: selection.location, snippets: SnippetStore.load(), now: .now, locale: .current) : nil)
                ?? TableEditing.tab(text, selection: selection, forward: true)
        case .backtab:
            edit = TableEditing.tab(text, selection: selection, forward: false)
        case .newline:
            edit = TableEditing.enter(text, selection: selection) ?? ListContinuation.newline(text, selection: selection)
        }
        guard let edit else { return false }
        apply(edit)
        return true
    }

    /// Format ▸ Format Table, Insert Table, Divider.
    func formatTable() {
        guard let (text, selection) = textAndSelection, let edit = TableEditing.format(text, selection: selection) else { return }
        apply(edit)
    }

    func insertBlock(_ block: String) {
        guard let (text, selection) = textAndSelection else { return }
        apply(TableEditing.insertBlock(block, in: text, selection: selection))
    }

    /// A snippet chosen in the palette, at the caret.
    func insert(_ snippet: Snippet) {
        guard let (_, selection) = textAndSelection else { return }
        let filled = Snippet.expand(snippet.text, now: .now, locale: .current)
        apply(TextEdit(range: selection, replacement: filled.text, selection: NSRange(location: selection.location + filled.cursor, length: 0)))
    }

    var textAndSelection: (String, NSRange)? {
        guard let textView else { return nil }
        #if os(macOS)
        return (textView.string, textView.selectedRange())
        #else
        return (textView.text ?? "", textView.selectedRange)
        #endif
    }
}

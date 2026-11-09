import MarginKit
import SwiftUI

/// ⇧⌘P: commands, documents and words in them, in one list; ⌘O (Open Quickly): documents only.
/// Type to narrow, ↑ ↓ to choose, Return to go, Esc to close. The Tauri app's palette, ranked by
/// MarginKit's `PaletteSearch`. ⌘T (New Tab): documents only, and the one chosen opens in a tab of its own.
enum PaletteMode: Identifiable {
    case commands, documents, tab
    var id: Self { self }
}

struct CommandPalette: View {
    @Environment(LibraryModel.self) private var library
    @Environment(\.dismiss) private var dismiss
    let mode: PaletteMode
    let commands: [AppCommand]
    @State private var query = ""
    @State private var selected = 0
    @FocusState private var focused: Bool

    var rows: [PaletteSearch.Row] {
        let files = library.nodes.filter(\.isFile).map {
            PaletteSearch.File(id: $0.id, name: $0.name, folder: $0.parent, modified: Double($0.modifiedMs))
        }
        return PaletteSearch.rows(query: query, files: files, texts: library.texts,
                                  commands: commands.map { .init(id: $0.id, title: $0.title, group: $0.group, shortcut: $0.shortcut) },
                                  documentsOnly: mode != .commands)
    }

    var body: some View {
        let rows = rows
        VStack(spacing: 0) {
            HStack(spacing: 10) {
                Image(systemName: mode == .commands ? "magnifyingglass" : "doc.text.magnifyingglass").foregroundStyle(.secondary)
                TextField(mode == .commands ? String(localized: "Search commands, documents and text…")
                          : mode == .tab ? String(localized: "Open in a new tab…") : String(localized: "Open document…"), text: $query)
                    .textFieldStyle(.plain)
                    .font(.title3)
                    .focused($focused)
                    .autocorrectionDisabled()
                    .onSubmit { if rows.indices.contains(selected) { activate(rows[selected]) } }
                    .accessibilityIdentifier("palette-field")
            }
            .padding(14)
            Divider()
            ScrollViewReader { proxy in
                List {
                    ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
                        Button { activate(row) } label: { PaletteRow(row: row) }
                            .buttonStyle(.plain)
                            .listRowBackground(index == selected ? Color.marginAccent.opacity(0.18) : Color.clear)
                            .id(index)
                    }
                }
                .listStyle(.plain)
                .onChange(of: selected) { _, index in proxy.scrollTo(index) }
                .overlay {
                    if rows.isEmpty { ContentUnavailableView.search(text: query) }
                }
            }
        }
        #if os(macOS)
        .frame(width: 580, height: 420)
        #endif
        .onChange(of: query) { _, _ in selected = 0 }
        .onKeyPress(.downArrow) { selected = min(selected + 1, max(rows.count - 1, 0)); return .handled }
        .onKeyPress(.upArrow) { selected = max(selected - 1, 0); return .handled }
        .onKeyPress(.escape) { dismiss(); return .handled }
        .onAppear { focused = true }
    }

    private func activate(_ row: PaletteSearch.Row) {
        dismiss()
        let (library, commands, mode) = (library, commands, mode)
        // After the sheet has gone, so a command that opens a panel or sheet can.
        DispatchQueue.main.async {
            switch row.kind {
            case .file: if mode == .tab { library.openInTab(row.target) } else { library.open(row.target) }
            case .text: library.open(row.target, revealing: NSRange(location: row.offset ?? 0, length: row.length ?? 0))
            case .command: commands.first { $0.id == row.target }?.run()
            }
        }
    }
}

private struct PaletteRow: View {
    let row: PaletteSearch.Row

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: symbol).foregroundStyle(.secondary).frame(width: 18)
            VStack(alignment: .leading, spacing: 1) {
                Text(row.label).lineLimit(1)
                if !row.detail.isEmpty {
                    Text(row.detail).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                }
            }
            Spacer()
            if !row.shortcut.isEmpty {
                Text(row.shortcut).font(.callout).foregroundStyle(.secondary).monospaced()
            }
        }
        .contentShape(.rect)
        .padding(.vertical, 2)
    }

    var symbol: String {
        switch row.kind {
        case .file: "doc.text"
        case .command: "command"
        case .text: "text.magnifyingglass"
        }
    }
}

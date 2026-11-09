import MarginKit
import SwiftUI

/// The document's headings; choosing one puts the caret there. The section the caret is in is
/// marked; a section moves — with its subsections — by dragging its heading before another, from
/// its context menu, or with ⌥↑ ⌥↓ (the Tauri app's outline). An inspector on the Mac and iPad, a
/// sheet on iPhone.
struct OutlineView: View {
    let text: String
    var controller: EditorController?
    var onSelect: (OutlineItem) -> Void
    /// Puts the moved text in (through the editor, so it can be undone).
    var onMove: (Sections.Moved) -> Void = { _ in }

    var body: some View {
        let items = Outline.items(text)
        // The editor publishes its selection, so the mark follows the caret.
        let current = controller.map { Sections.current(items, caret: $0.selection.location) } ?? -1
        Group {
            List(Array(items.enumerated()), id: \.element.id) { index, item in
                Button {
                    onSelect(item)
                } label: {
                    Text(item.title)
                        .font(item.level == 1 ? .headline : .body)
                        .foregroundStyle(item.level > 2 ? .secondary : .primary)
                        .padding(.leading, CGFloat(item.level - 1) * 14)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .listRowBackground(index == current ? Color.marginAccent.opacity(0.15) : Color.clear)
                .accessibilityAddTraits(index == current ? .isSelected : [])
                .contextMenu {
                    Button("Move Section Up", systemImage: "arrow.up") { step(items, index, down: false) }
                        .disabled(Sections.step(text, items, index, down: false) == nil)
                    Button("Move Section Down", systemImage: "arrow.down") { step(items, index, down: true) }
                        .disabled(Sections.step(text, items, index, down: true) == nil)
                }
                .draggable(String(item.location))
                .dropDestination(for: String.self) { dropped, _ in
                    guard let from = dropped.first.flatMap(Int.init), let source = items.firstIndex(where: { $0.location == from }),
                          let moved = Sections.move(text, items, source, before: item.location) else { return false }
                    onMove(moved)
                    return true
                }
            }
            .onKeyPress(keys: [.upArrow, .downArrow], phases: .down) { press in
                guard press.modifiers.contains(.option), current >= 0 else { return .ignored }
                step(items, current, down: press.key == .downArrow)
                return .handled
            }
        }
        .overlay {
            if items.isEmpty {
                ContentUnavailableView("No Headings", systemImage: "list.bullet.indent", description: Text("Start a line with # to make a heading."))
            }
        }
        .navigationTitle("Outline")
        .accessibilityIdentifier("outline")
    }

    private func step(_ items: [OutlineItem], _ index: Int, down: Bool) {
        if let moved = Sections.step(text, items, index, down: down) { onMove(moved) }
    }
}

/// Earlier versions of the document (kept as it changes, every two minutes at most): see one,
/// and bring it back — what is there now is kept as a version first.
struct VersionHistoryView: View {
    let document: DocumentModel
    @Environment(\.dismiss) private var dismiss
    @State private var chosen: DocumentVersion?

    var body: some View {
        NavigationStack {
            List(document.versions, selection: $chosen) { version in
                VStack(alignment: .leading, spacing: 2) {
                    Text(version.date, format: .dateTime.weekday().day().month().hour().minute())
                        .font(.headline)
                    Text("\(version.words) words").font(.caption).foregroundStyle(.secondary)
                }
                .tag(version)
            }
            .overlay {
                if document.versions.isEmpty {
                    ContentUnavailableView("No Earlier Versions", systemImage: "clock.arrow.circlepath",
                                           description: Text("Margin keeps a version as you write, every two minutes at most."))
                }
            }
            .navigationTitle("Version History")
            .onAppear { document.refreshVersions() }
            #if os(iOS)
            .navigationBarTitleDisplayMode(.inline)
            #endif
            .navigationDestination(item: $chosen) { version in
                ScrollView {
                    Text(document.versionText(version) ?? String(localized: "This version could not be read."))
                        .font(.custom(EditorFont.mono.faces.regular, size: 15))
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding()
                }
                .navigationTitle(Text(version.date, format: .dateTime.day().month().hour().minute()))
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Restore", systemImage: "clock.arrow.circlepath") {
                            document.restore(version)
                            dismiss()
                        }
                        .buttonStyle(.glassProminent)
                        .tint(.marginAccent)
                    }
                }
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close", systemImage: "xmark") { dismiss() }
                }
            }
        }
        #if os(macOS)
        .frame(minWidth: 520, minHeight: 420)
        #endif
    }
}

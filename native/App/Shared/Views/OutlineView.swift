import MarginKit
import SwiftUI

/// The document's headings; choosing one puts the caret there. An inspector on the Mac and
/// iPad, a sheet on iPhone.
struct OutlineView: View {
    let text: String
    var onSelect: (OutlineItem) -> Void

    var body: some View {
        let items = Outline.items(text)
        List(items) { item in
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
        }
        .overlay {
            if items.isEmpty {
                ContentUnavailableView("No Headings", systemImage: "list.bullet.indent", description: Text("Start a line with # to make a heading."))
            }
        }
        .navigationTitle("Outline")
        .accessibilityIdentifier("outline")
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
            #if os(iOS)
            .navigationBarTitleDisplayMode(.inline)
            #endif
            .navigationDestination(item: $chosen) { version in
                ScrollView {
                    Text(document.versionText(version))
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

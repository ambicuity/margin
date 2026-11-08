import MarginKit
import SwiftUI

/// One document: the editor, or the preview (⌘R / ▶). The title shows the word count and
/// reading time beneath it; the toolbar is the system's Liquid Glass, with Preview as the one
/// prominent (tinted) action while it is on.
struct EditorScreen: View {
    @Environment(LibraryModel.self) private var library
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage(SettingsKey.editorFont) private var font = EditorFont.mono
    @AppStorage(SettingsKey.fontSize) private var fontSize = TextSize.standard
    @AppStorage(SettingsKey.lineWidth) private var lineWidth = LineWidth.medium
    @State private var document: DocumentModel
    @State private var controller = EditorController()
    /// `-MarginPreview YES` opens in the preview (tests, demos; the argument domain isn't saved).
    @State private var isPreviewing = UserDefaults.standard.bool(forKey: "MarginPreview")

    init(id: String, library: Library) {
        _document = State(initialValue: DocumentModel(id: id, library: library))
    }

    var body: some View {
        @Bindable var document = document
        Group {
            if isPreviewing {
                PreviewView(text: document.text, folderURL: library.url(document.id).deletingLastPathComponent(), libraryURL: library.library.root,
                            maxWidth: EditorStyle(font: font, size: fontSize).characterWidth * CGFloat(lineWidth.rawValue)) {
                    document.toggleTask(onLine: $0)
                }
            } else {
                MarkdownEditorView(text: $document.text, style: EditorStyle(font: font, size: fontSize), lineWidth: lineWidth.rawValue, controller: controller)
                    .ignoresSafeArea(.container, edges: .bottom)
            }
        }
        #if os(macOS)
        // The Mac's window title shows the place; the count sits in a glass bar at the foot of the
        // page, which reserves its room and takes part in the scroll edge effect.
        .safeAreaBar(edge: .bottom, alignment: .trailing) { WordCount(words: document.words) }
        #endif
        .navigationTitle(document.title)
        .navigationSubtitle(TextStats.label(words: document.words))
        #if os(iOS)
        .navigationBarTitleDisplayMode(.inline)
        #endif
        .toolbar { toolbar }
        .focusedSceneValue(\.editor, EditorActions(controller: controller, togglePreview: { isPreviewing.toggle() }, isPreviewing: isPreviewing))
        .onChange(of: document.savedText) { _, saved in library.saved(document.id, text: saved) }
        .onChange(of: scenePhase) { _, phase in if phase != .active { document.save() } }
        .onDisappear { document.save() }
        .alert("Couldn’t Save", isPresented: Binding(get: { document.problem != nil }, set: { _ in })) {
            Button("Try Again") { document.save() }
        } message: {
            Text(document.problem ?? "")
        }
    }

    @ToolbarContentBuilder
    var toolbar: some ToolbarContent {
        ToolbarItem(placement: .primaryAction) {
            ShareLink(item: library.url(document.id)) { Label("Share", systemImage: "square.and.arrow.up") }
        }
        #if os(iOS)
        ToolbarSpacer(.fixed, placement: .primaryAction)
        #endif
        ToolbarItem(placement: .primaryAction) {
            if isPreviewing {
                Button("Edit", systemImage: "pencil") { isPreviewing = false }
                    .buttonStyle(.glassProminent)
                    .tint(.marginAccent)
                    .accessibilityIdentifier("preview-toggle")
            } else {
                Button("Preview", systemImage: "play.fill") { document.save(); isPreviewing = true }
                    .accessibilityIdentifier("preview-toggle")
            }
        }
    }
}

/// The word count and reading time, floating over the bottom of the page in Liquid Glass.
struct WordCount: View {
    let words: Int

    var body: some View {
        Text(TextStats.label(words: words))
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
}

extension FocusedValues {
    @Entry var editor: EditorActions?
}

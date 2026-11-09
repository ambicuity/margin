import MarginKit
import SwiftUI

/// A change to the open document asked for from its title (the Tauri app's title popover):
/// each opens a prompt, shown by the root view.
enum TitleEdit: Identifiable, Equatable {
    case rename(String), tags(String), goal(String)

    var id: String {
        switch self {
        case .rename(let doc): "rename:" + doc
        case .tags(let doc): "tags:" + doc
        case .goal(let doc): "goal:" + doc
        }
    }
}

/// The document's title menu — rename, where it lives, tags, word goal, favorite — on the title
/// itself: the window title on the Mac, the navigation title on iPhone and iPad.
struct TitleMenu: View {
    @Environment(LibraryModel.self) private var library
    let id: String

    var body: some View {
        if let node = library.node(id) {
            Button("Rename…", systemImage: "pencil") { library.titleEdit = .rename(id) }
            Menu("Move To", systemImage: "folder") {
                Button(library.name) { Task { await library.move(id, toFolder: "") } }
                    .disabled(node.parent.isEmpty)
                ForEach(library.nodes.filter { $0.kind == .folder }) { folder in
                    Button(folder.id) { Task { await library.move(id, toFolder: folder.id) } }
                        .disabled(folder.id == node.parent)
                }
            }
            Button("Tags…", systemImage: "number") { library.titleEdit = .tags(id) }
            Button("Word Goal…", systemImage: "target") { library.titleEdit = .goal(id) }
            Button(library.isFavorite(id) ? "Remove from Favorites" : "Add to Favorites",
                   systemImage: library.isFavorite(id) ? "star.slash" : "star") {
                Task { await library.toggleFavorite(id) }
            }
        }
    }
}

/// The prompts the title menu opens.
struct TitleEditPrompts: ViewModifier {
    @Bindable var library: LibraryModel
    @State private var text = ""

    func body(content: Content) -> some View {
        content
            // Filled when a prompt opens, never cleared on close: SwiftUI dismisses the alert before
            // its button's action runs, and clearing then would save an empty field.
            .onChange(of: library.titleEdit) { _, edit in if let edit { text = initialText(edit) } }
            .alert(title, isPresented: Binding(get: { library.titleEdit != nil }, set: { if !$0 { library.titleEdit = nil } }), presenting: library.titleEdit) { edit in
                TextField(placeholder(edit), text: $text)
                    .autocorrectionDisabled()
                    #if os(iOS)
                    .keyboardType(isGoal(edit) ? .numberPad : .default)
                    .textInputAutocapitalization(isTags(edit) ? .never : .sentences)
                    #endif
                Button(isGoal(edit) ? "Set" : "Save") { commit(edit) }
                if isGoal(edit) {
                    Button("Remove Goal", role: .destructive) { if case .goal(let id) = edit { Task { await library.setGoal(0, for: id) } } }
                }
                Button("Cancel", role: .cancel) {}
            } message: { edit in
                switch edit {
                case .rename: Text("A new name, in the same folder. It never replaces another document.")
                case .tags: Text("Words starting with #, for example #draft #alice.")
                case .goal: Text("The word count shows how far along you are.")
                }
            }
    }

    private var title: LocalizedStringKey {
        switch library.titleEdit {
        case .rename: "Rename"
        case .tags: "Tags"
        default: "Word Goal"
        }
    }

    private func isGoal(_ edit: TitleEdit) -> Bool { if case .goal = edit { true } else { false } }
    private func isTags(_ edit: TitleEdit) -> Bool { if case .tags = edit { true } else { false } }

    private func placeholder(_ edit: TitleEdit) -> LocalizedStringKey {
        switch edit {
        case .rename: "Name"
        case .tags: "#draft #alice"
        case .goal: "Words"
        }
    }

    private func initialText(_ edit: TitleEdit) -> String {
        switch edit {
        case .rename(let id): LibraryPath.title(of: LibraryPath.name(of: id))
        case .tags(let id): library.meta.fileTags(id).map { "#" + $0 }.joined(separator: " ")
        case .goal(let id): library.goal(for: id) > 0 ? String(library.goal(for: id)) : ""
        }
    }

    private func commit(_ edit: TitleEdit) {
        switch edit {
        case .rename(let id): Task { await library.rename(id, to: text) }
        case .tags(let id):
            let tags = FileTags.parse(text)
            Task { await library.setTags(tags, for: id) }
        case .goal(let id): Task { await library.setGoal(Int(text.filter(\.isNumber)) ?? 0, for: id) }
        }
    }
}

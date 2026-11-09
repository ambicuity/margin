import MarginKit
import SwiftUI

/// Settings ▸ Snippets: the writer's abbreviations. Type one in the editor and press Tab (or
/// choose it in the palette) for its text; {date}, {time} and {cursor} are filled in then.
struct SnippetsSection: View {
    @State private var snippets = SnippetStore.load()

    var body: some View {
        Section {
            // By position: an id from the text would change as it's typed, and lose the focus.
            ForEach(snippets.indices, id: \.self) { index in
                let snippet = snippets[index]
                VStack(alignment: .leading, spacing: 6) {
                    TextField("Abbreviation", text: field(index, \.abbr))
                        .font(.body.monospaced())
                        .autocorrectionDisabled()
                        #if os(iOS)
                        .textInputAutocapitalization(.never)
                        #endif
                    TextField("Text", text: field(index, \.text), axis: .vertical)
                        .lineLimit(1...4)
                        .foregroundStyle(.secondary)
                }
                .swipeActions { Button("Delete", role: .destructive) { remove(snippet) } }
                .contextMenu { Button("Delete", systemImage: "trash", role: .destructive) { remove(snippet) } }
            }
            Button("Add Snippet", systemImage: "plus") {
                snippets.append(Snippet(abbr: freeAbbreviation(), text: "{date}"))
            }
            .disabled(snippets.count >= Snippet.maxCount)
        } header: {
            Text("Snippets")
        } footer: {
            #if os(macOS)
            Text("Type an abbreviation and press Tab to put its text in, or find it with ⇧⌘P. In the text, {date} and {time} are filled in and {cursor} is where the caret goes.")
            #else
            Text("Type an abbreviation and press Tab to put its text in, or find it in Commands. In the text, {date} and {time} are filled in and {cursor} is where the caret goes.")
            #endif
        }
        .onChange(of: snippets) { _, list in SnippetStore.save(list) }
    }

    /// A field of row `index`, safe while a row is being removed (SwiftUI can still ask for it).
    private func field(_ index: Int, _ key: WritableKeyPath<Snippet, String>) -> Binding<String> {
        Binding(get: { snippets.indices.contains(index) ? snippets[index][keyPath: key] : "" },
                set: { if snippets.indices.contains(index) { snippets[index][keyPath: key] = $0 } })
    }

    private func remove(_ snippet: Snippet) { snippets.removeAll { $0 == snippet } }

    private func freeAbbreviation() -> String {
        var n = snippets.count + 1
        while snippets.contains(where: { $0.abbr == ";s\(n)" }) { n += 1 }
        return ";s\(n)"
    }
}

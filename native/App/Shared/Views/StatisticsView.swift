import MarginKit
import SwiftUI

/// View ▸ Statistics (⌘4): words, characters, sentences, paragraphs and reading time, for the
/// document and for the selection — the Tauri app's panel (MarginKit's `DocumentStatistics`).
struct StatisticsView: View {
    let text: String
    let controller: EditorController

    var body: some View {
        // The editor publishes its selection, so this follows the caret.
        let range = controller.selection
        let selection = range.length > 0 && NSMaxRange(range) <= (text as NSString).length
            ? DocumentStatistics((text as NSString).substring(with: range)) : nil
        Form {
            Section("Document") { rows(DocumentStatistics(text)) }
            if let selection {
                Section("Selection") { rows(selection) }
            }
        }
        .formStyle(.grouped)
        .navigationTitle("Statistics")
    }

    @ViewBuilder
    func rows(_ s: DocumentStatistics) -> some View {
        LabeledContent("Words", value: s.words, format: .number)
        LabeledContent("Characters", value: s.characters, format: .number)
        LabeledContent("Characters (no spaces)", value: s.charactersNoSpaces, format: .number)
        LabeledContent("Sentences", value: s.sentences, format: .number)
        LabeledContent("Paragraphs", value: s.paragraphs, format: .number)
        LabeledContent("Reading time", value: s.readingMinutes == 0 ? "—" : String(localized: "\(s.readingMinutes) min"))
    }
}

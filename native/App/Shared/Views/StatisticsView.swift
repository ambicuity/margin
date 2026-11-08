import MarginKit
import SwiftUI

/// View ▸ Statistics (⌘4): words, characters, sentences, paragraphs and reading time, for the
/// document and for the selection — the Tauri app's panel (MarginKit's `DocumentStatistics`).
struct StatisticsView: View {
    let text: String
    let controller: EditorController

    var body: some View {
        // The selection isn't observable from the text view, so it's read twice a second.
        TimelineView(.periodic(from: .now, by: 0.5)) { _ in
            let selection = controller.selectedText.map(DocumentStatistics.init)
            Form {
                Section("Document") { rows(DocumentStatistics(text)) }
                if let selection {
                    Section("Selection") { rows(selection) }
                }
            }
            .formStyle(.grouped)
        }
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

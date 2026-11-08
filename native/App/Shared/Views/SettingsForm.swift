import MarginKit
import SwiftUI

/// Settings, as a native form (the Mac's Settings window; a sheet on iPhone and iPad).
struct SettingsForm: View {
    @Environment(LibraryModel.self) private var library
    @AppStorage(SettingsKey.appearance) private var appearance = Appearance.system
    @AppStorage(SettingsKey.editorFont) private var font = EditorFont.mono
    @AppStorage(SettingsKey.fontSize) private var fontSize = TextSize.standard
    @AppStorage(SettingsKey.lineWidth) private var lineWidth = LineWidth.medium
    @AppStorage(SettingsKey.sort) private var sort = SortOrder.modified

    var body: some View {
        Form {
            Section("Appearance") {
                Picker("Appearance", selection: $appearance) {
                    ForEach(Appearance.allCases) { Text($0.label).tag($0) }
                }
                Picker("Editor Font", selection: $font) {
                    ForEach(EditorFont.allCases) { Text($0.label).font(.custom($0.faces.regular, size: 15)).tag($0) }
                }
                Stepper(value: $fontSize, in: TextSize.range, step: 1) {
                    LabeledContent("Text Size", value: "\(Int(fontSize)) pt")
                }
                Picker("Line Width", selection: $lineWidth) {
                    ForEach(LineWidth.allCases) { Text($0.label).tag($0) }
                }
            }
            Section("Library") {
                Picker("Sort Documents By", selection: $sort) {
                    ForEach(SortOrder.allCases) { Text($0.label).tag($0) }
                }
                LabeledContent("Folder") {
                    Text(library.library.root.path(percentEncoded: false))
                        .font(.footnote).foregroundStyle(.secondary).lineLimit(2).truncationMode(.middle)
                        .textSelection(.enabled)
                }
                #if os(macOS)
                Button("Show in Finder") { NSWorkspace.shared.activateFileViewerSelecting([library.library.root]) }
                #endif
            }
            Section {
                LabeledContent("Version", value: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")
            } footer: {
                Text("Your documents are plain text files. Margin keeps its own notes in a hidden .margin folder beside them.")
            }
        }
        .formStyle(.grouped)
    }
}

import MarginKit
import SwiftUI

/// Settings, as a native form (the Mac's Settings window; a sheet on iPhone and iPad).
struct SettingsForm: View {
    @Environment(LibraryModel.self) private var library
    @Environment(LockModel.self) private var lock
    @AppStorage(SettingsKey.appearance) private var appearance = Appearance.system
    @AppStorage(SettingsKey.editorFont) private var font = EditorFont.mono
    @AppStorage(SettingsKey.fontSize) private var fontSize = TextSize.standard
    @AppStorage(SettingsKey.lineWidth) private var lineWidth = LineWidth.medium
    @AppStorage(SettingsKey.sort) private var sort = SortOrder.modified
    @State private var folderRequest: FileRequest?
    @AppStorage(SettingsKey.template) private var template = Template.modern
    @AppStorage(SettingsKey.pdfTitlePage) private var titlePage = false
    @AppStorage(SettingsKey.pdfHeader) private var header = false
    @AppStorage(SettingsKey.pdfPageNumbers) private var pageNumbers = false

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
                InterfaceLanguageRow()
            }
            WritingChecksSection()
            AISettingsSection()
            Section {
                Picker("Template", selection: $template) {
                    ForEach(Template.allCases) { Text($0.title).tag($0) }
                }
                Toggle("Title Page", isOn: $titlePage)
                Toggle("Header", isOn: $header)
                Toggle("Page Numbers", isOn: $pageNumbers)
            } header: {
                Text("Preview and Export")
            } footer: {
                Text("The template sets the type of the preview and of every export. The PDF and print options add a title page, the title at the top of each page, and “3 of 12” at the foot.")
            }
            SnippetsSection()
            PrivacySection(lock: lock)
            AutomationSection()
            Section {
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
                if !LibraryLocation.isFixedByArgument {
                    // Any folder: on iOS one in Files or iCloud Drive (shared with a Mac), kept by a bookmark.
                    Button("Change…") { folderRequest = .chooseFolder }
                    if library.library.root.standardizedFileURL != LibraryLocation.defaultRoot.standardizedFileURL {
                        Button("Use Default Folder") { Task { await library.useDefaultRoot() } }
                    }
                }
                Button("Restore Sample Documents") { Task { await library.restoreSamples() } }
            } header: {
                Text("Library")
            } footer: {
                Text("Restoring the samples adds the ones that are missing; documents you have are never replaced.")
            }
            Section {
                LabeledContent("Version", value: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")
            } footer: {
                Text("Your documents are plain text files. Margin keeps its own notes in a hidden .margin folder beside them.")
            }
        }
        .formStyle(.grouped)
        .libraryFilePanels($folderRequest, library: library)
    }
}

/// Settings ▸ Appearance ▸ Interface language. Like other Apple apps, Margin speaks the language
/// chosen for it by the system; this row says which, and opens the place to change it.
struct InterfaceLanguageRow: View {
    @Environment(\.openURL) private var openURL

    var language: String {
        let code = Bundle.main.preferredLocalizations.first ?? "en"
        return (Locale(identifier: code).localizedString(forIdentifier: code) ?? code).localizedCapitalized
    }

    var body: some View {
        LabeledContent {
            Button("Change…") { openURL(Self.settingsURL) }
        } label: {
            Text("Interface language")
            #if os(macOS)
            Text("\(language), as set for Margin on this Mac. A change applies when Margin opens again.")
            #else
            Text("\(language), as set for Margin in the Settings app. A change applies when Margin opens again.")
            #endif
        }
    }

    static var settingsURL: URL {
        #if os(macOS)
        URL(string: "x-apple.systempreferences:com.apple.Localization-Settings.extension")!
        #else
        URL(string: UIApplication.openSettingsURLString)!
        #endif
    }
}

#if os(macOS)
/// The writer's settings in the Tauri app, brought over once: each choice they haven't made here
/// yet (a setting already changed in this app is left alone). The Tauri app's file isn't touched.
enum SettingsCarryOver {
    static let doneKey = "tauriSettingsCarriedOver"
    static var file: URL {
        URL.applicationSupportDirectory.appendingPathComponent("engineer.riteshrana.margin/settings.json")
    }

    static func runOnce(defaults: UserDefaults = .standard) {
        guard !defaults.bool(forKey: doneKey) else { return }
        defaults.set(true, forKey: doneKey)
        guard let data = try? Data(contentsOf: file) else { return }
        // Only what is saved for this app counts as chosen (not launch arguments or defaults).
        let chosen = defaults.persistentDomain(forName: Bundle.main.bundleIdentifier ?? "") ?? [:]
        for (key, value) in TauriSettings.native(from: data) where chosen[key] == nil {
            defaults.set(value.propertyList, forKey: key)
        }
    }
}
#endif

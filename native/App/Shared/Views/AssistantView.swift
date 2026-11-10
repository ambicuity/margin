import MarginKit
import SwiftUI

/// The assistant: an action on the selection (or the whole document), the answer as it arrives,
/// and Replace / Insert After to put it in, marked AI. An inspector on the Mac and iPad, a sheet
/// on iPhone. Nothing changes until the writer chooses.
struct AssistantView: View {
    let model: AssistantModel
    let controller: EditorController
    var onSettings: () -> Void = {}
    @AppStorage(SettingsKey.aiProvider) private var provider = Provider.none
    @AppStorage(SettingsKey.aiModel) private var chosenModel = ""

    var body: some View {
        @Bindable var model = model
        Form {
            if provider == .none {
                Section {
                    ContentUnavailableView {
                        Label("No AI Service", systemImage: "sparkles")
                    } description: {
                        Text("Choose a service and add its key in Settings ▸ AI. Your text goes only to the service you choose.")
                    } actions: {
                        Button("Open Settings", action: onSettings).buttonStyle(.glassProminent).tint(.marginAccent)
                    }
                }
            } else {
                // The answer comes first, where the writer is looking (a half-height sheet on iPhone).
                if model.phase != .idle || !model.answer.isEmpty {
                    answerSection
                }
                Section {
                    LabeledContent("Works On", value: scope)
                    LabeledContent("Service", value: modelName)
                }
                Section("Rewrite") {
                    ForEach(AssistantAction.rewrites, id: \.self) { action in
                        Button(action.title) { model.run(action, controller: controller) }
                    }
                    Menu("Change Tone") {
                        ForEach(AssistantAction.Tone.allCases, id: \.self) { tone in
                            Button(tone.title) { model.run(.tone(tone), controller: controller) }
                        }
                    }
                    Menu("Translate") {
                        ForEach(AssistantAction.languages, id: \.self) { language in
                            Button(language) { model.run(.translate(language), controller: controller) }
                        }
                    }
                }
                .disabled(model.isRunning)
                Section("Write") {
                    Button("Continue Writing") { model.run(.continueWriting, controller: controller) }
                    Button("Summarize") { model.run(.summarize, controller: controller) }
                    HStack {
                        TextField("Ask anything about the text…", text: $model.instruction)
                            .onSubmit(ask)
                        Button("Ask", systemImage: "arrow.up.circle.fill", action: ask)
                            .labelStyle(.iconOnly)
                            .disabled(model.instruction.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
                .disabled(model.isRunning)
            }
        }
        .formStyle(.grouped)
        .navigationTitle("Assistant")
        .accessibilityIdentifier("assistant")
    }

    func ask() {
        let instruction = model.instruction.trimmingCharacters(in: .whitespaces)
        guard !instruction.isEmpty else { return }
        model.run(.ask(instruction), controller: controller)
    }

    var scope: String {
        guard let target = controller.target() else { return "—" }
        let words = TextStats.words(target.text)
        let isWhole = target.range.location == 0 && target.range.length == ((controller.fullText ?? "") as NSString).length
        return isWhole ? String(localized: "The whole document (\(words) words)") : String(localized: "The selection (\(words) words)")
    }

    var modelName: String {
        let model = chosenModel.isEmpty ? (provider.defaultModel ?? "") : chosenModel
        return model.isEmpty ? provider.name : "\(provider.name) · \(model)"
    }

    @ViewBuilder
    var answerSection: some View {
        Section {
            switch model.phase {
            case .thinking:
                Label("Thinking…", systemImage: "ellipsis").symbolEffect(.variableColor.iterative)
            case .failed(let message):
                Label(message, systemImage: "exclamationmark.triangle").foregroundStyle(.red)
            case .done(true, _):
                Label("The service declined this request.", systemImage: "hand.raised")
            default:
                EmptyView()
            }
            if !model.answer.isEmpty {
                Text(model.answer)
                    .textSelection(.enabled)
                    .font(.custom(EditorFont.mono.faces.regular, size: 14))
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .accessibilityIdentifier("assistant-answer")
                if case .done(_, true) = model.phase {
                    Text("The answer was cut off.").font(.caption).foregroundStyle(.secondary)
                }
            }
            HStack {
                if model.isRunning {
                    Button("Stop", systemImage: "stop.fill") { model.cancel() }
                } else if !model.answer.isEmpty {
                    let replaces = model.action?.replaces ?? true
                    Button(replaces ? "Replace" : "Insert After", systemImage: replaces ? "arrow.triangle.2.circlepath" : "text.insert") {
                        model.apply(controller: controller, replacing: replaces)
                    }
                    .buttonStyle(.glassProminent)
                    .tint(.marginAccent)
                    if replaces {
                        Button("Insert After", systemImage: "text.insert") { model.apply(controller: controller, replacing: false) }
                    }
                    Button("Copy", systemImage: "doc.on.doc") { Clipboard.copy(model.answer) }
                }
                Spacer()
                Button("Discard", systemImage: "xmark", role: .destructive) { model.discard() }
                    .disabled(model.isRunning)
            }
            .labelStyle(.titleAndIcon)
        } header: {
            Text(model.action?.title ?? "Answer")
        } footer: {
            Text("Put in, the answer is marked AI (View ▸ Hide Authors can fade it).")
        }
    }
}

enum Clipboard {
    static func copy(_ text: String) {
        #if os(macOS)
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text, forType: .string)
        #else
        UIPasteboard.general.string = text
        #endif
    }
}

/// Settings ▸ AI: the service, its address (Other), the model, the key (Keychain) and thinking.
struct AISettingsSection: View {
    @AppStorage(SettingsKey.aiProvider) private var provider = Provider.none
    @AppStorage(SettingsKey.aiBaseURL) private var baseURL = ""
    @AppStorage(SettingsKey.aiModel) private var model = ""
    @AppStorage(SettingsKey.aiThinking) private var thinking = ""
    @State private var key = ""
    @State private var keyStatus: String?
    @State private var models: [String] = []
    @State private var listing = false
    @AppStorage(SettingsKey.aiThinkingChoice) private var thinkingChoice = ""
    @State private var levels: ThinkingLevels?

    var services: [Provider] {
        #if os(macOS)
        Provider.allCases
        #else
        Provider.allCases.filter { !$0.isLocal }
        #endif
    }

    var endpoint: Endpoint? { try? AIRequest.endpoint(provider, baseURL: baseURL) }

    var body: some View {
        Section {
            Picker("Service", selection: $provider) {
                ForEach(services) { Text($0.name).tag($0) }
            }
            if provider == .custom {
                TextField("Address", text: $baseURL, prompt: Text("https://api.example.com/v1"))
                    .textContentType(.URL)
                    #if os(iOS)
                    .keyboardType(.URL).textInputAutocapitalization(.never)
                    #endif
                    .autocorrectionDisabled()
            }
            if provider != .none {
                HStack {
                    TextField("Model", text: $model, prompt: Text(provider.defaultModel ?? "Choose a model"))
                        .autocorrectionDisabled()
                        #if os(iOS)
                        .textInputAutocapitalization(.never)
                        #endif
                    Menu {
                        if models.isEmpty { Text(listing ? "Loading…" : "No models listed") }
                        ForEach(models, id: \.self) { name in Button(name) { model = name } }
                    } label: {
                        Label("Choose", systemImage: "list.bullet")
                    }
                    .labelStyle(.iconOnly)
                    .task(id: "\(provider.rawValue)|\(baseURL)") { await listModels() }
                }
                if endpoint?.keyRequired == true || provider == .custom {
                    HStack {
                        SecureField("API Key", text: $key, prompt: Text(hasKey ? "Saved in the Keychain" : "Paste your key"))
                        Button("Save") { saveKey() }.disabled(key.isEmpty)
                    }
                    if let keyStatus { Text(keyStatus).font(.caption).foregroundStyle(.secondary) }
                }
                // The levels this model offers, where its service says (Anthropic, Ollama); the
                // writer's choice is kept, and each model gets it or the nearest level it has.
                Picker("Thinking", selection: Binding(get: { thinking }, set: { thinking = $0; thinkingChoice = $0 })) {
                    if let levels {
                        ForEach(levels.values, id: \.self) { Text($0.capitalized).tag($0) }
                    } else {
                        Text("Default").tag("")
                        ForEach(AIRequest.levels, id: \.self) { Text($0.capitalized).tag($0) }
                    }
                }
                .task(id: "\(provider.rawValue)|\(baseURL)|\(model)") { await readLevels() }
            }
        } header: {
            Text("AI")
        } footer: {
            Text("The assistant sends only the text you ask it about, and only to this service. Keys are kept in the Keychain, never in files.")
        }
    }

    var hasKey: Bool { endpoint.flatMap { AIKeychain.load(account: $0.keyAccount) }?.isEmpty == false }

    func saveKey() {
        guard let endpoint else { return }
        do {
            try AIKeychain.store(key, account: endpoint.keyAccount)
            key = ""
            keyStatus = String(localized: "Key saved in the Keychain.")
            Task { await listModels() }
        } catch {
            keyStatus = error.localizedDescription
        }
    }

    /// Asks the service what the model can do. No answer (offline, a service that doesn't say)
    /// leaves every level on offer and the setting as it is.
    func readLevels() async {
        levels = nil
        let name = model.isEmpty ? (provider.defaultModel ?? "") : model
        guard provider != .none, !name.isEmpty else { return }
        // A moment for typing a model's name to finish.
        try? await Task.sleep(for: .milliseconds(500))
        guard !Task.isCancelled, let found = try? await AssistantClient(provider: provider, baseURL: baseURL, model: name).thinkingLevels(),
              !Task.isCancelled else { return }
        levels = found
        let picked = found.pick(thinkingChoice.isEmpty ? thinking : thinkingChoice)
        if picked != thinking { thinking = picked }
    }

    func listModels() async {
        guard provider != .none else { models = []; return }
        listing = true
        defer { listing = false }
        let client = AssistantClient(provider: provider, baseURL: baseURL, model: model)
        models = (try? await client.models()) ?? []
    }
}

/// Settings ▸ Writing: the system's spelling (and grammar on the Mac), Style Check and its own words.
struct WritingChecksSection: View {
    @AppStorage(SettingsKey.spelling) private var spelling = true
    @AppStorage(SettingsKey.grammar) private var grammar = true
    @AppStorage(SettingsKey.styleCheck) private var styleCheck = false
    @AppStorage(SettingsKey.styleWords) private var styleWords = ""
    @AppStorage(SettingsKey.syntaxOn) private var syntaxOn = false
    @AppStorage(SettingsKey.styleLanguage) private var language = "auto"

    var body: some View {
        Section {
            // Style Check's rules (and the Mac's spelling): told from each document, or always one.
            Picker("Language", selection: $language) {
                Text("Auto").tag("auto")
                ForEach(WritingLanguage.codes, id: \.self) { Text(WritingLanguage.name($0)).tag($0) }
            }
            #if os(macOS)
            .onChange(of: language) { _, _ in WritingLanguage.applyToSpelling() }
            #endif
            Toggle("Check Spelling", isOn: $spelling)
            #if os(macOS)
            Toggle("Check Grammar", isOn: $grammar)
            #endif
            Toggle("Style Check", isOn: $styleCheck)
            Toggle("Syntax Highlight", isOn: $syntaxOn)
            VStack(alignment: .leading, spacing: 6) {
                Text("Your Own Words")
                TextEditor(text: $styleWords)
                    .font(.custom(EditorFont.mono.faces.regular, size: 13))
                    .frame(minHeight: 60)
                    .scrollContentBackground(.hidden)
            }
        } header: {
            Text("Writing")
        } footer: {
            Text("Style Check marks fillers, clichés, redundancies and your own words — one per line: a word or phrase, a /regular expression/, or -an exception. Syntax Highlight colours the parts of speech chosen in View.")
        }
    }
}

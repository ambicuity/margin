import MarginKit
import Observation
import SwiftUI

extension SettingsKey {
    static let aiProvider = "aiProvider"
    static let aiBaseURL = "aiBaseUrl"
    static let aiModel = "aiModel"
    static let aiThinking = "aiThinking"
    /// The level the writer last chose; each model gets it, or its nearest level (the Tauri app's key).
    static let aiThinkingChoice = "aiThinkingChoice"
}

/// The assistant for one document: runs an action on the selection (or the whole text), shows
/// the answer as it arrives, and puts it in — as one undoable change marked AI — only if the text
/// it was given is still there.
@Observable
final class AssistantModel {
    enum Phase: Equatable { case idle, thinking, writing, done(refused: Bool, truncated: Bool), failed(String) }

    private(set) var phase = Phase.idle
    private(set) var answer = ""
    private(set) var action: AssistantAction?
    /// What was sent, and where it was.
    private(set) var target: (range: NSRange, text: String)?
    var instruction = ""
    private var task: Task<Void, Never>?

    var isRunning: Bool { phase == .thinking || phase == .writing }

    /// The service from Settings, or nil when none is set up.
    static func client(_ defaults: UserDefaults = .standard) -> AssistantClient? {
        let provider = Provider(rawValue: defaults.string(forKey: SettingsKey.aiProvider) ?? "") ?? .none
        guard provider != .none else { return nil }
        let base = defaults.string(forKey: SettingsKey.aiBaseURL) ?? ""
        if provider == .custom && base.isEmpty { return nil }
        let chosen = defaults.string(forKey: SettingsKey.aiModel) ?? ""
        let model = chosen.isEmpty ? (provider.defaultModel ?? "") : chosen
        let thinking = defaults.string(forKey: SettingsKey.aiThinking).flatMap { $0.isEmpty ? nil : $0 }
        return AssistantClient(provider: provider, baseURL: base, model: model, thinking: thinking)
    }

    @ObservationIgnored private var runs = 0

    func run(_ action: AssistantAction, controller: EditorController) {
        guard let client = Self.client(), let target = controller.target(), !target.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            phase = .failed(String(localized: "Select some text, or write something first."))
            return
        }
        cancel()
        self.action = action
        self.target = target
        answer = ""
        phase = .writing
        runs += 1
        let run = runs
        task = Task { [weak self] in
            do {
                for try await event in client.run(action, on: target.text) {
                    // A run that was replaced says nothing more (its last events may still arrive).
                    guard let self, self.runs == run else { return }
                    switch event {
                    case .thinking: if self.answer.isEmpty { self.phase = .thinking }
                    case .text(let piece):
                        self.phase = .writing
                        self.answer += piece
                    case .done(let refused, let truncated): self.phase = .done(refused: refused, truncated: truncated)
                    }
                }
                if let self, self.runs == run, self.isRunning { self.phase = .done(refused: false, truncated: false) }
            } catch {
                if let self, self.runs == run { self.phase = .failed(error.localizedDescription) }
            }
        }
    }

    func cancel() {
        task?.cancel()
        task = nil
        if isRunning { phase = .idle }
    }

    func discard() {
        cancel()
        answer = ""
        action = nil
        target = nil
        phase = .idle
    }

    /// Puts the answer in, marked AI; false when the text it was given has changed since.
    @discardableResult
    func apply(controller: EditorController, replacing: Bool) -> Bool {
        guard let target, !answer.isEmpty, let text = controller.fullText,
              let edit = AnswerPlacement.edit(answer: answer, target: target.range, sentText: target.text, in: text, replace: replacing) else {
            phase = .failed(String(localized: "The text has changed since it was sent. Run it again."))
            return false
        }
        controller.apply(edit, author: .ai)
        discard()
        return true
    }
}

extension EditorController {
    var fullText: String? {
        #if os(macOS)
        textView?.string
        #else
        textView?.text
        #endif
    }
}

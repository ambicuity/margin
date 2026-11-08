import Foundation

/// The AI services Margin can talk to (Settings ▸ AI), as the Tauri app knows them
/// (src-tauri/src/ai/providers.rs): Anthropic uses its Messages API, Ollama (on this device or
/// ollama.com) its native chat API, and the rest the OpenAI-compatible chat completions API.
public enum Provider: String, CaseIterable, Identifiable, Sendable {
    case none, anthropic, openai, gemini, openrouter, ollamacloud, ollama, lmstudio, custom
    public var id: String { rawValue }

    public var name: String {
        switch self {
        case .none: .kit("None")
        case .anthropic: "Anthropic (Claude)"
        case .openai: "OpenAI"
        case .gemini: "Google Gemini"
        case .openrouter: "OpenRouter"
        case .ollamacloud: "Ollama Cloud"
        case .ollama: .kit("Ollama (on this Mac)")
        case .lmstudio: .kit("LM Studio (on this Mac)")
        case .custom: .kit("Other (OpenAI-compatible)")
        }
    }

    /// A first model where the service has an obvious one; others are chosen from their list.
    public var defaultModel: String? { self == .anthropic ? "claude-opus-5-5" : nil }

    /// Services that run on this device: the Mac only (a phone can't run them).
    public var isLocal: Bool { self == .ollama || self == .lmstudio }
}

/// The wire formats.
public enum AIProtocol: Sendable, Equatable { case anthropic, openAI, ollama }

/// A provider resolved to a protocol, an address, and where its key is kept.
public struct Endpoint: Equatable, Sendable {
    public let wire: AIProtocol
    /// Without a trailing slash, e.g. "https://api.openai.com/v1".
    public let base: String
    /// The Keychain account for its key (a custom service's key is tied to its address).
    public let keyAccount: String
    public let keyRequired: Bool
}

public enum AIError: Error, Equatable, LocalizedError, Sendable {
    case invalid(String)
    case service(String)

    public var errorDescription: String? {
        switch self {
        case .invalid(let m), .service(let m): m
        }
    }
}

public enum AIRequest {
    public static let anthropicVersion = "2026-10-21"
    /// Refusal fallback: the API re-runs a declined request on a model it picks.
    public static let fallbackBeta = "server-side-fallback-2026-07-01"
    static let fallbackModels: Set<String> = ["claude-opus-5-5", "claude-fable-5-1", "claude-sonnet-5-5"]
    static let maxOutputTokens = 64_000
    static let maxModelLength = 200
    /// Every thinking level Margin knows, in order: off, on (no levels), then effort.
    public static let levels = ["off", "on", "low", "medium", "high", "xhigh", "max"]
    static let effortPrefixes = ["claude-opus-5", "claude-sonnet-5", "claude-haiku-5", "claude-fable-5", "claude-opus-4-6", "claude-opus-4-7", "claude-opus-4-8"]

    /// Only https, except plain http to this device (Ollama, LM Studio), so a key never travels in the clear.
    public static func checkCustomURL(_ raw: String) throws(AIError) -> String {
        var trimmed = raw.trimmingCharacters(in: .whitespaces)
        while trimmed.hasSuffix("/") { trimmed.removeLast() }
        guard let sep = trimmed.range(of: "://") else { throw .invalid(.kit("Enter a full address, starting with https://")) }
        let scheme = trimmed[..<sep.lowerBound].lowercased()
        let rest = trimmed[sep.upperBound...]
        let host = rest.split(whereSeparator: { "/?#".contains($0) }).first.map(String.init) ?? ""
        let hostOnly = host.hasPrefix("[") ? String(host.dropFirst().prefix { $0 != "]" }) : String(host.prefix { $0 != ":" })
        if hostOnly.isEmpty || rest.contains("@") || trimmed.contains(where: \.isWhitespace) { throw .invalid(.kit("That address isn’t valid")) }
        let local = ["localhost", "127.0.0.1", "::1"].contains(hostOnly)
        switch scheme {
        case "https": return trimmed
        case "http" where local: return trimmed
        case "http": throw .invalid(.kit("Use https:// (plain http is only allowed for this Mac)"))
        default: throw .invalid(.kit("Enter an https:// address"))
        }
    }

    public static func endpoint(_ provider: Provider, baseURL: String = "") throws(AIError) -> Endpoint {
        switch provider {
        case .anthropic: return Endpoint(wire: .anthropic, base: "https://api.anthropic.com/v1", keyAccount: "anthropic", keyRequired: true)
        case .openai: return Endpoint(wire: .openAI, base: "https://api.openai.com/v1", keyAccount: "openai", keyRequired: true)
        case .gemini: return Endpoint(wire: .openAI, base: "https://generativelanguage.googleapis.com/v1beta/openai", keyAccount: "gemini", keyRequired: true)
        case .openrouter: return Endpoint(wire: .openAI, base: "https://openrouter.ai/api/v1", keyAccount: "openrouter", keyRequired: true)
        case .ollama: return Endpoint(wire: .ollama, base: "http://localhost:11434", keyAccount: "ollama", keyRequired: false)
        case .ollamacloud: return Endpoint(wire: .ollama, base: "https://ollama.com", keyAccount: "ollamacloud", keyRequired: true)
        case .lmstudio: return Endpoint(wire: .openAI, base: "http://localhost:1234/v1", keyAccount: "lmstudio", keyRequired: false)
        case .custom:
            let base = try checkCustomURL(baseURL)
            return Endpoint(wire: .openAI, base: base, keyAccount: "custom:\(base)", keyRequired: false)
        case .none: throw .invalid(.kit("Choose an AI service in Settings ▸ AI"))
        }
    }

    public static func checkModel(_ model: String) throws(AIError) -> String {
        let model = model.trimmingCharacters(in: .whitespaces)
        if model.isEmpty { throw .invalid(.kit("Choose a model in Settings ▸ AI")) }
        if model.count > maxModelLength || model.contains(where: { $0.isWhitespace || $0.isNewline || ($0.asciiValue.map { $0 < 32 } ?? false) }) {
            throw .invalid(.kit("That model name isn’t valid"))
        }
        return model
    }

    static func acceptsEffort(_ model: String) -> Bool {
        effortPrefixes.contains { model.hasPrefix($0) } || model == "claude-sonnet-4-6"
    }

    static func maxTokens(_ model: String) -> Int {
        if model.hasPrefix("claude-3-5") { return 8_192 }
        if model.hasPrefix("claude-3-"), !model.hasPrefix("claude-3-7") { return 4_096 }
        return maxOutputTokens
    }

    /// Ollama answers from a small context unless told otherwise, silently cutting long prompts.
    static func ollamaContext(_ chars: Int) -> Int? {
        let needed = chars / 3 + 2_048
        guard needed > 4_096 else { return nil }
        var power = 1
        while power < needed { power <<= 1 }
        return min(power, 131_072)
    }

    /// The JSON body of a streaming request; `thinking` is a level from `levels`, nil for the model's default.
    public static func body(_ wire: AIProtocol, model: String, system: String, prompt: String, thinking: String?) -> [String: Any] {
        let level = thinking.flatMap { levels.contains($0) ? $0 : nil }
        switch wire {
        case .anthropic:
            var body: [String: Any] = ["model": model, "max_tokens": maxTokens(model), "stream": true, "system": system,
                                       "messages": [["role": "user", "content": prompt]]]
            if let level, acceptsEffort(model), level != "off", level != "on" { body["output_config"] = ["effort": level] }
            if fallbackModels.contains(model) { body["fallbacks"] = "default" }
            return body
        case .openAI, .ollama:
            var body: [String: Any] = ["model": model, "stream": true,
                                       "messages": [["role": "system", "content": system], ["role": "user", "content": prompt]]]
            if wire == .ollama {
                if let level { body["think"] = level == "off" ? false : level == "on" ? true : level as Any }
                if let ctx = ollamaContext(system.count + prompt.count) { body["options"] = ["num_ctx": ctx] }
            }
            return body
        }
    }

    public static func path(_ wire: AIProtocol) -> String {
        switch wire {
        case .anthropic: "messages"
        case .openAI: "chat/completions"
        case .ollama: "api/chat"
        }
    }

    /// The headers for a request: the key, and Anthropic's version (and fallback beta).
    public static func headers(_ endpoint: Endpoint, key: String?, model: String?) -> [String: String] {
        var headers = ["Content-Type": "application/json", "User-Agent": "Margin"]
        switch endpoint.wire {
        case .anthropic:
            headers["x-api-key"] = key ?? ""
            headers["anthropic-version"] = anthropicVersion
            if let model, fallbackModels.contains(model) { headers["anthropic-beta"] = fallbackBeta }
        case .openAI, .ollama:
            if let key, !key.isEmpty { headers["Authorization"] = "Bearer \(key)" }
        }
        return headers
    }

    static let notWriters = ["embed", "whisper", "tts", "dall-e", "moderation", "image", "transcribe", "audio", "realtime"]

    /// Model ids from a listing, newest first (alphabetical without dates), only models that write.
    public static func models(_ wire: AIProtocol, listing: Data) -> [String] {
        guard let json = try? JSONSerialization.jsonObject(with: listing) as? [String: Any],
              let items = (wire == .ollama ? json["models"] : json["data"]) as? [[String: Any]] else { return [] }
        var found: [(String, String)] = []
        var seen = Set<String>()
        for m in items.prefix(1_000) {
            if wire == .ollama, let caps = m["capabilities"] as? [String], !caps.contains("completion") { continue }
            let id = (wire == .ollama ? (m["model"] ?? m["name"]) : m["id"]) as? String ?? ""
            guard !id.isEmpty, (try? checkModel(id)) != nil, !notWriters.contains(where: { id.lowercased().contains($0) }), seen.insert(id).inserted else { continue }
            let stamp: String
            if let n = m["created"] as? Int { stamp = String(format: "%020d", n) } else { stamp = (m["created_at"] ?? m["modified_at"]) as? String ?? "" }
            found.append((stamp, id))
        }
        return found.sorted { $0.0 != $1.0 ? $0.0 > $1.0 : $0.1 < $1.1 }.map(\.1)
    }

    public static func modelsPath(_ wire: AIProtocol) -> String { wire == .ollama ? "api/tags" : "models" }
}

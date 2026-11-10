import Foundation

/// How much a model can think, as its service reports it (the Tauri app's
/// src-tauri/src/ai/models.rs): Anthropic's Models API lists the effort levels a model supports;
/// Ollama's /api/show gives a model's thinking values and its default. Other services don't
/// say, so their models think as they do by default.
public struct ThinkingLevels: Equatable, Sendable {
    /// From `AIRequest.levels`, in the order the service lists them.
    public let values: [String]
    public let `default`: String

    public init(values: [String], default: String) {
        self.values = values
        self.default = `default`
    }

    static let efforts = ["low", "medium", "high", "xhigh", "max"]
    /// Anthropic models whose effort default is medium (the rest default to high).
    static let mediumDefault = ["claude-opus-5-5", "claude-haiku-5-5"]

    /// The request that asks: a path under the endpoint's base, and a JSON body (POST) or none (GET).
    public static func question(_ wire: AIProtocol, model: String) -> (path: String, body: [String: String]?)? {
        switch wire {
        case .anthropic: ("models/\(model)", nil)
        case .ollama: ("api/show", ["model": model])
        case .openAI: nil
        }
    }

    public static func read(_ wire: AIProtocol, answer: Data) -> ThinkingLevels? {
        switch wire {
        case .anthropic: anthropic(answer)
        case .ollama: ollama(answer)
        case .openAI: nil
        }
    }

    static func anthropic(_ data: Data) -> ThinkingLevels? {
        guard let model = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let effort = (model["capabilities"] as? [String: Any])?["effort"] as? [String: Any], effort["supported"] as? Bool == true else { return nil }
        let values = efforts.filter { (effort[$0] as? [String: Any])?["supported"] as? Bool == true }
        guard let first = values.first else { return nil }
        let wanted = mediumDefault.contains(model["id"] as? String ?? "") ? "medium" : "high"
        return ThinkingLevels(values: values, default: values.contains(wanted) ? wanted : first)
    }

    static func ollamaValue(_ value: Any?) -> String? {
        // false and true are "off" and "on" (never the numbers 0 and 1).
        if let number = value as? NSNumber, CFGetTypeID(number) == CFBooleanGetTypeID() { return number.boolValue ? "on" : "off" }
        if let level = value as? String, efforts.contains(level) { return level }
        return nil
    }

    static func ollama(_ data: Data) -> ThinkingLevels? {
        guard let show = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        let thinking = show["thinking"] as? [String: Any]
        let values = (thinking?["values"] as? [Any] ?? []).compactMap(ollamaValue)
        if let last = values.last {
            let reported = ollamaValue(thinking?["default"])
            return ThinkingLevels(values: values, default: reported.flatMap { values.contains($0) ? $0 : nil } ?? last)
        }
        // A thinking model without levels can be switched on or off.
        let thinks = (show["capabilities"] as? [Any] ?? []).contains { $0 as? String == "thinking" }
        return thinks ? ThinkingLevels(values: ["off", "on"], default: "on") : nil
    }

    /// The level to use from the writer's choice: the choice itself where the model offers it,
    /// else the nearest effort it offers (the lighter on a tie), else the model's default.
    public func pick(_ choice: String) -> String {
        if values.contains(choice) { return choice }
        let offered = values.filter(Self.efforts.contains)
        guard let wanted = Self.efforts.firstIndex(of: choice), var best = offered.first else { return self.default }
        func distance(_ level: String) -> Int { abs((Self.efforts.firstIndex(of: level) ?? 0) - wanted) }
        for level in offered where distance(level) < distance(best) { best = level }
        return best
    }
}

extension AssistantClient {
    /// The thinking levels of this client's model, or nil when its service doesn't report any.
    public func thinkingLevels() async throws -> ThinkingLevels? {
        let endpoint = try AIRequest.endpoint(provider, baseURL: baseURL)
        let model = try AIRequest.checkModel(model)
        guard let question = ThinkingLevels.question(endpoint.wire, model: model) else { return nil }
        var request = try request(path: question.path, endpoint: endpoint, body: question.body, model: nil)
        request.timeoutInterval = 20
        let (data, response) = try await session.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else { throw AIError.service(StreamDecoder.httpError(status, body: data)) }
        return ThinkingLevels.read(endpoint.wire, answer: data)
    }
}

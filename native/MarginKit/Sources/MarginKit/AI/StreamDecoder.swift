import Foundation

/// What one piece of a streamed answer means.
public enum AIDelta: Equatable, Sendable {
    case text(String)
    /// The model is thinking (its reasoning is never shown as the answer).
    case thinking
    /// The answer ended; `refused` when the model declined, `truncated` when it was cut off.
    case finished(refused: Bool, truncated: Bool)
    case error(String)
}

/// Splits a stream into events: server-sent events (Anthropic, OpenAI-compatible) or JSON lines
/// (Ollama), across chunk boundaries and CRLF; an event that never ends is refused.
public struct StreamBuffer: Sendable {
    static let maxEvent = 1_000_000
    var pending = ""
    let lines: Bool

    public init(lines: Bool) { self.lines = lines }

    /// Adds a chunk; returns the data of every event it completed.
    public mutating func push(_ chunk: String) throws(AIError) -> [String] {
        pending += chunk.replacingOccurrences(of: "\r\n", with: "\n")
        // A CR split from its LF across chunks still ends the line.
        if pending.hasSuffix("\r") == false { pending = pending.replacingOccurrences(of: "\r", with: "\n") }
        var out: [String] = []
        let separator = lines ? "\n" : "\n\n"
        while let range = pending.range(of: separator) {
            let event = String(pending[..<range.lowerBound])
            pending = String(pending[range.upperBound...])
            if let data = data(of: event) { out.append(data) }
        }
        if pending.utf8.count > Self.maxEvent { throw .service(.kit("The AI service sent an answer Margin can’t read.")) }
        return out
    }

    /// What is left when the stream closes.
    public mutating func finish() -> [String] {
        defer { pending = "" }
        return data(of: pending).map { [$0] } ?? []
    }

    func data(of event: String) -> String? {
        if lines {
            let line = event.trimmingCharacters(in: .whitespaces)
            return line.isEmpty ? nil : line
        }
        let data = event.split(separator: "\n", omittingEmptySubsequences: false)
            .filter { $0.hasPrefix("data:") }
            .map { $0.dropFirst(5).drop(while: { $0 == " " }) }
            .joined(separator: "\n")
        return data.isEmpty ? nil : data
    }
}

public enum StreamDecoder {
    /// One event's data for `wire`: text, thinking, the end, or an error, in order.
    public static func decode(_ wire: AIProtocol, _ data: String) -> [AIDelta] {
        if wire == .openAI, data.trimmingCharacters(in: .whitespaces) == "[DONE]" { return [.finished(refused: false, truncated: false)] }
        guard let json = try? JSONSerialization.jsonObject(with: Data(data.utf8)) as? [String: Any] else { return [] }
        switch wire {
        case .anthropic: return anthropic(json)
        case .openAI: return openAI(json)
        case .ollama: return ollama(json)
        }
    }

    static func anthropic(_ v: [String: Any]) -> [AIDelta] {
        let delta = v["delta"] as? [String: Any]
        switch v["type"] as? String {
        case "content_block_delta" where delta?["type"] as? String == "thinking_delta": return [.thinking]
        case "content_block_start" where (v["content_block"] as? [String: Any])?["type"] as? String == "thinking": return [.thinking]
        case "content_block_delta" where delta?["type"] as? String == "text_delta": return [.text(delta?["text"] as? String ?? "")]
        case "message_delta":
            switch delta?["stop_reason"] as? String {
            case "refusal": return [.finished(refused: true, truncated: false)]
            case "max_tokens": return [.finished(refused: false, truncated: true)]
            default: return []
            }
        case "message_stop": return [.finished(refused: false, truncated: false)]
        case "error": return [.error(errorMessage(v))]
        default: return []
        }
    }

    static func openAI(_ v: [String: Any]) -> [AIDelta] {
        if v["error"] != nil { return [.error(errorMessage(v))] }
        guard let choice = (v["choices"] as? [[String: Any]])?.first else { return [] }
        var out: [AIDelta] = []
        if let text = (choice["delta"] as? [String: Any])?["content"] as? String, !text.isEmpty { out.append(.text(text)) }
        switch choice["finish_reason"] as? String {
        case "content_filter": out.append(.finished(refused: true, truncated: false))
        case "length": out.append(.finished(refused: false, truncated: true))
        case "stop": out.append(.finished(refused: false, truncated: false))
        default: break
        }
        return out
    }

    static func ollama(_ v: [String: Any]) -> [AIDelta] {
        if let error = v["error"] as? String { return [.error(scrub(error))] }
        var out: [AIDelta] = []
        let message = v["message"] as? [String: Any]
        if let thinking = message?["thinking"] as? String, !thinking.isEmpty { out.append(.thinking) }
        if let text = message?["content"] as? String, !text.isEmpty { out.append(.text(text)) }
        if v["done"] as? Bool == true { out.append(.finished(refused: false, truncated: v["done_reason"] as? String == "length")) }
        return out
    }

    static func errorMessage(_ v: [String: Any]) -> String {
        let message = ((v["error"] as? [String: Any])?["message"] as? String) ?? (v["error"] as? String) ?? (v["message"] as? String)
        return message.map(scrub) ?? .kit("The AI service reported an error")
    }

    /// Service text kept short, with anything key-like removed.
    public static func scrub(_ message: String) -> String {
        let words = message.split(separator: " ", omittingEmptySubsequences: false).map { word -> String in
            let secretish = word.filter { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-" || $0 == "_") }.count >= 24
            return secretish ? "[hidden]" : String(word)
        }
        let joined = words.joined(separator: " ")
        return joined.count <= 300 ? joined : String(joined.prefix(300)) + "…"
    }

    /// A short, safe message for an HTTP error (never echoes the request or the key).
    public static func httpError(_ status: Int, body: Data) -> String {
        let detail = (try? JSONSerialization.jsonObject(with: body) as? [String: Any]).map(errorMessage)
        let base: String
        switch status {
        case 401, 403: base = .kit("The API key wasn’t accepted. Check it in Settings ▸ AI.")
        case 404: base = .kit("The service doesn’t know that model. Choose another in Settings ▸ AI.")
        case 402, 429: base = .kit("The service is rate-limiting this key or it has run out of credit. Try again shortly.")
        case 500...599: base = .kit("The AI service is busy or unavailable. Try again in a moment.")
        default: base = .kit("The AI service returned an error (\(status)).")
        }
        if let detail, !detail.isEmpty, status != 401, status != 403 { return "\(base) \(detail)" }
        return base
    }
}

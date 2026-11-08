import Foundation

/// What the writer sees of an answer as it arrives.
public enum AIEvent: Equatable, Sendable {
    case text(String)
    /// Sent once, when the model starts thinking (its reasoning stays hidden).
    case thinking
    case done(refused: Bool, truncated: Bool)
}

/// The assistant's connection to a service: one streamed answer at a time, cancelled by
/// cancelling its task. No redirects (one could re-send the writer's text and key elsewhere),
/// 15 s to connect, 5 minutes idle, 10 minutes and 4 MB at most — as in the Tauri app.
public struct AssistantClient: Sendable {
    public let provider: Provider
    public let baseURL: String
    public let model: String
    public let thinking: String?
    let session: URLSession
    let key: @Sendable (Endpoint) -> String?

    static let idle: TimeInterval = 300
    static let deadline: TimeInterval = 600
    static let maxAnswerBytes = 4_000_000

    public init(provider: Provider, baseURL: String = "", model: String, thinking: String? = nil, session: URLSession? = nil,
                key: @escaping @Sendable (Endpoint) -> String? = { AIKeychain.load(account: $0.keyAccount) }) {
        self.provider = provider
        self.baseURL = baseURL
        self.model = model
        self.thinking = thinking
        self.key = key
        self.session = session ?? URLSession(configuration: Self.configuration, delegate: NoRedirects(), delegateQueue: nil)
    }

    static var configuration: URLSessionConfiguration {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = idle
        c.timeoutIntervalForResource = deadline
        c.waitsForConnectivity = false
        return c
    }

    func request(path: String, endpoint: Endpoint, body: [String: Any]?, model: String?) throws(AIError) -> URLRequest {
        let key = key(endpoint)
        if endpoint.keyRequired, (key ?? "").isEmpty { throw .invalid(.kit("Add your API key in Settings ▸ AI.")) }
        guard let url = URL(string: "\(endpoint.base)/\(path)") else { throw .invalid(.kit("That address isn’t valid")) }
        var request = URLRequest(url: url)
        request.httpMethod = body == nil ? "GET" : "POST"
        for (name, value) in AIRequest.headers(endpoint, key: key, model: model) { request.setValue(value, forHTTPHeaderField: name) }
        if let body { request.httpBody = try? JSONSerialization.data(withJSONObject: body) }
        return request
    }

    /// Streams the answer to `action` on `text`.
    public func run(_ action: AssistantAction, on text: String) -> AsyncThrowingStream<AIEvent, Error> {
        let (system, prompt) = Prompts.request(action, text: text)
        return stream(system: system, prompt: prompt)
    }

    public func stream(system: String, prompt: String) -> AsyncThrowingStream<AIEvent, Error> {
        AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    let endpoint = try AIRequest.endpoint(provider, baseURL: baseURL)
                    let model = try AIRequest.checkModel(model)
                    let body = AIRequest.body(endpoint.wire, model: model, system: system, prompt: prompt, thinking: thinking)
                    let request = try request(path: AIRequest.path(endpoint.wire), endpoint: endpoint, body: body, model: model)
                    let (bytes, response) = try await session.bytes(for: request)
                    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                    guard (200..<300).contains(status) else {
                        var body = Data()
                        for try await byte in bytes.prefix(64_000) { body.append(byte) }
                        throw AIError.service(StreamDecoder.httpError(status, body: body))
                    }
                    var buffer = StreamBuffer(lines: endpoint.wire == .ollama)
                    var answered = 0
                    var toldThinking = false
                    var carry = Data()
                    func take(_ items: [String]) throws -> Bool {
                        for data in items {
                            for delta in StreamDecoder.decode(endpoint.wire, data) {
                                switch delta {
                                case .thinking where !toldThinking:
                                    toldThinking = true
                                    continuation.yield(.thinking)
                                case .thinking: break
                                case .text(let t):
                                    answered += t.utf8.count
                                    if answered > Self.maxAnswerBytes { continuation.yield(.done(refused: false, truncated: true)); return true }
                                    continuation.yield(.text(t))
                                case .finished(let refused, let truncated):
                                    continuation.yield(.done(refused: refused, truncated: truncated))
                                    return true
                                case .error(let message):
                                    throw AIError.service(message)
                                }
                            }
                        }
                        return false
                    }
                    var ended = false
                    for try await byte in bytes {
                        carry.append(byte)
                        // Hand on whole lines only, so a character split across packets stays whole.
                        guard byte == UInt8(ascii: "\n") else { continue }
                        let chunk = String(decoding: carry, as: UTF8.self)
                        carry.removeAll(keepingCapacity: true)
                        if try take(try buffer.push(chunk)) { ended = true; break }
                    }
                    if !ended {
                        if !carry.isEmpty { _ = try take(try buffer.push(String(decoding: carry, as: UTF8.self))) }
                        // A stream that closes without its ending was cut off.
                        if try !take(buffer.finish()) { continuation.yield(.done(refused: false, truncated: true)) }
                    }
                    continuation.finish()
                } catch is CancellationError {
                    continuation.finish()
                } catch let error as URLError where error.code == .cancelled {
                    continuation.finish()
                } catch let error as URLError {
                    continuation.finish(throwing: AIError.service(Self.connectionMessage(error, provider: provider)))
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    static func connectionMessage(_ error: URLError, provider: Provider) -> String {
        if provider.isLocal, [.cannotConnectToHost, .cannotFindHost].contains(error.code) {
            return .kit("\(provider.name) isn’t running. Start it, then try again.")
        }
        switch error.code {
        case .timedOut: return .kit("The AI service stopped responding.")
        case .notConnectedToInternet, .networkConnectionLost: return .kit("You’re offline. Connect to the internet, then try again.")
        default: return .kit("Couldn’t reach the AI service. Check the connection, then try again.")
        }
    }

    /// The service's models that can write, newest first.
    public func models() async throws -> [String] {
        let endpoint = try AIRequest.endpoint(provider, baseURL: baseURL)
        var request = try request(path: AIRequest.modelsPath(endpoint.wire), endpoint: endpoint, body: nil, model: nil)
        request.timeoutInterval = 20
        let (data, response) = try await session.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else { throw AIError.service(StreamDecoder.httpError(status, body: data)) }
        return AIRequest.models(endpoint.wire, listing: data)
    }
}

/// Refuses every redirect.
final class NoRedirects: NSObject, URLSessionTaskDelegate, Sendable {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest) async -> URLRequest? { nil }
}

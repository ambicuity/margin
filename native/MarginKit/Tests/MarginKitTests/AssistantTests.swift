import Foundation
import Testing
@testable import MarginKit

/// The repository root, for tests that compare with the Tauri app's own files.
let repoRoot = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    .deletingLastPathComponent().deletingLastPathComponent()

@Suite("AI services, as the Tauri app talks to them")
struct ProviderTests {
    @Test func knownServicesResolveToTheirEndpoints() throws {
        let a = try AIRequest.endpoint(.anthropic)
        #expect(a == Endpoint(wire: .anthropic, base: "https://api.anthropic.com/v1", keyAccount: "anthropic", keyRequired: true))
        #expect(try AIRequest.endpoint(.ollamacloud) == Endpoint(wire: .ollama, base: "https://ollama.com", keyAccount: "ollamacloud", keyRequired: true))
        #expect(try AIRequest.endpoint(.lmstudio).keyRequired == false)
    }

    @Test func customAddressesMustBeHTTPSUnlessLocalAndKeysFollowTheAddress() throws {
        #expect(try AIRequest.checkCustomURL("https://api.example.com/v1/") == "https://api.example.com/v1")
        #expect(try AIRequest.checkCustomURL("http://localhost:8080/v1") == "http://localhost:8080/v1")
        for bad in ["http://example.com", "ftp://x.y", "https://user@example.com", "example.com", "https://"] {
            #expect(throws: AIError.self) { try AIRequest.checkCustomURL(bad) }
        }
        let one = try AIRequest.endpoint(.custom, baseURL: "https://a.example/v1")
        let two = try AIRequest.endpoint(.custom, baseURL: "https://b.example/v1")
        #expect(one.keyAccount != two.keyAccount)
    }

    @Test func anthropicBodiesStreamAndSetEffortAndFallbacksOnlyWhereSupported() {
        let body = AIRequest.body(.anthropic, model: "claude-opus-5-5", system: "s", prompt: "p", thinking: "high")
        #expect(body["stream"] as? Bool == true && body["max_tokens"] as? Int == 64_000)
        #expect((body["output_config"] as? [String: String])?["effort"] == "high")
        #expect(body["fallbacks"] as? String == "default")
        let haiku = AIRequest.body(.anthropic, model: "claude-3-haiku-20240307", system: "s", prompt: "p", thinking: "high")
        #expect(haiku["output_config"] == nil && haiku["fallbacks"] == nil && haiku["max_tokens"] as? Int == 4_096)
        #expect(AIRequest.body(.anthropic, model: "claude-3-5-sonnet-latest", system: "s", prompt: "p", thinking: nil)["max_tokens"] as? Int == 8_192)
        let headers = AIRequest.headers(try! AIRequest.endpoint(.anthropic), key: "k", model: "claude-opus-5-5")
        #expect(headers["x-api-key"] == "k" && headers["anthropic-version"] == AIRequest.anthropicVersion && headers["anthropic-beta"] == AIRequest.fallbackBeta)
    }

    @Test func openAIAndOllamaBodies() {
        let openAI = AIRequest.body(.openAI, model: "gpt-x", system: "sys", prompt: "p", thinking: "high")
        #expect((openAI["messages"] as? [[String: String]])?.first == ["role": "system", "content": "sys"])
        #expect(openAI["think"] == nil)
        let ollama = AIRequest.body(.ollama, model: "llama", system: "s", prompt: String(repeating: "x", count: 30_000), thinking: "off")
        #expect(ollama["think"] as? Bool == false)
        #expect((ollama["options"] as? [String: Int])?["num_ctx"] == 16_384)
        #expect(AIRequest.headers(try! AIRequest.endpoint(.openai), key: "k", model: nil)["Authorization"] == "Bearer k")
    }

    @Test func modelsThatCannotWriteAreLeftOutNewestFirst() {
        let listing = #"{"data":[{"id":"text-embedding-3-large","created":9},{"id":"old","created":1},{"id":"whisper-1","created":8},{"id":"new","created":5}]}"#
        #expect(AIRequest.models(.openAI, listing: Data(listing.utf8)) == ["new", "old"])
        let ollama = #"{"models":[{"model":"embed-x","capabilities":["embedding"]},{"model":"llama3","capabilities":["completion"],"modified_at":"2026-01-01"}]}"#
        #expect(AIRequest.models(.ollama, listing: Data(ollama.utf8)) == ["llama3"])
        #expect(throws: AIError.self) { try AIRequest.checkModel("bad model") }
    }
}

@Suite("Streamed answers")
struct StreamTests {
    @Test func eventsSplitAcrossChunksAndCRLF() throws {
        var buffer = StreamBuffer(lines: false)
        #expect(try buffer.push("event: content_block_delta\r\ndata: {\"a\"").isEmpty)
        #expect(try buffer.push(":1}\r\n\r\n") == ["{\"a\":1}"])
        var lines = StreamBuffer(lines: true)
        #expect(try lines.push("{\"message\":{\"content\":\"Hi\"},\"do").isEmpty)
        #expect(try lines.push("ne\":false}\n") == ["{\"message\":{\"content\":\"Hi\"},\"done\":false}"])
        #expect(try lines.push("{\"done\":true}").isEmpty)
        #expect(lines.finish() == ["{\"done\":true}"])
    }

    @Test func decodesEachService() {
        #expect(StreamDecoder.decode(.anthropic, #"{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hi"}}"#) == [.text("Hi")])
        #expect(StreamDecoder.decode(.anthropic, #"{"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"…"}}"#) == [.thinking])
        #expect(StreamDecoder.decode(.anthropic, #"{"type":"message_delta","delta":{"stop_reason":"refusal"}}"#) == [.finished(refused: true, truncated: false)])
        #expect(StreamDecoder.decode(.openAI, #"{"choices":[{"delta":{"content":"end"},"finish_reason":"length"}]}"#) == [.text("end"), .finished(refused: false, truncated: true)])
        #expect(StreamDecoder.decode(.openAI, "[DONE]") == [.finished(refused: false, truncated: false)])
        #expect(StreamDecoder.decode(.ollama, #"{"message":{"content":"","thinking":"Just"},"done":false}"#) == [.thinking])
        #expect(StreamDecoder.decode(.ollama, #"{"error":"model 'x' not found"}"#) == [.error("model 'x' not found")])
    }

    @Test func serviceMessagesNeverCarryKeyLikeText() {
        let error = StreamDecoder.decode(.anthropic, #"{"type":"error","error":{"message":"bad AIzaSyA1234567890abcdefghijklmn"}}"#)
        #expect(error == [.error("bad [hidden]")])
        #expect(StreamDecoder.httpError(401, body: Data(#"{"error":{"message":"key sk-123"}}"#.utf8)) == "The API key wasn’t accepted. Check it in Settings ▸ AI.")
    }
}

/// Answers requests from a script, so the client is tested without a network or a key.
final class ScriptedURLProtocol: URLProtocol, @unchecked Sendable {
    nonisolated(unsafe) static var status = 200
    nonisolated(unsafe) static var chunks: [String] = []
    nonisolated(unsafe) static var lastRequest: URLRequest?
    nonisolated(unsafe) static var lastBody: [String: Any]?

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        Self.lastRequest = request
        if let stream = request.httpBodyStream {
            stream.open()
            var data = Data()
            var buffer = [UInt8](repeating: 0, count: 4096)
            while stream.hasBytesAvailable { let n = stream.read(&buffer, maxLength: 4096); if n <= 0 { break }; data.append(buffer, count: n) }
            Self.lastBody = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        } else if let body = request.httpBody {
            Self.lastBody = try? JSONSerialization.jsonObject(with: body) as? [String: Any]
        }
        let response = HTTPURLResponse(url: request.url!, statusCode: Self.status, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "text/event-stream"])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        for chunk in Self.chunks { client?.urlProtocol(self, didLoad: Data(chunk.utf8)) }
        client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}

    static var session: URLSession {
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [ScriptedURLProtocol.self]
        return URLSession(configuration: config)
    }
}

@Suite("The assistant client", .serialized)
struct ClientTests {
    func collect(_ client: AssistantClient, _ action: AssistantAction = .proofread) async throws -> [AIEvent] {
        var events: [AIEvent] = []
        for try await event in client.run(action, on: "Teh text") { events.append(event) }
        return events
    }

    @Test func streamsAnthropicTextSplitAcrossPacketsWithTheKeyAndPrompt() async throws {
        ScriptedURLProtocol.status = 200
        ScriptedURLProtocol.chunks = [
            "event: content_block_start\ndata: {\"type\":\"content_block_start\",\"content_block\":{\"type\":\"thinking\"}}\n\n",
            "event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"delta\":{\"type\":\"text_delta\",\"text\":\"The \"}}\n\nevent: content_block_delta\ndata: {\"type\":\"content_",
            "block_delta\",\"delta\":{\"type\":\"text_delta\",\"text\":\"text ✓\"}}\n\n",
            "event: message_stop\ndata: {\"type\":\"message_stop\"}\n\n",
        ]
        let client = AssistantClient(provider: .anthropic, model: "claude-opus-5-5", session: ScriptedURLProtocol.session, key: { _ in "sk-test" })
        let events = try await collect(client)
        #expect(events == [.thinking, .text("The "), .text("text ✓"), .done(refused: false, truncated: false)])
        let request = try #require(ScriptedURLProtocol.lastRequest)
        #expect(request.url?.absoluteString == "https://api.anthropic.com/v1/messages")
        #expect(request.value(forHTTPHeaderField: "x-api-key") == "sk-test")
        let body = try #require(ScriptedURLProtocol.lastBody)
        #expect(body["system"] as? String == Prompts.system)
        let prompt = ((body["messages"] as? [[String: Any]])?.first?["content"] as? String) ?? ""
        #expect(prompt.hasPrefix("Correct spelling, grammar and punctuation.") && prompt.contains("<text>\nTeh text\n</text>"))
    }

    @Test func aStreamThatClosesWithoutItsEndingWasCutOff() async throws {
        ScriptedURLProtocol.status = 200
        ScriptedURLProtocol.chunks = ["data: {\"choices\":[{\"delta\":{\"content\":\"Half\"}}]}\n\n"]
        let client = AssistantClient(provider: .openai, model: "gpt-x", session: ScriptedURLProtocol.session, key: { _ in "k" })
        #expect(try await collect(client) == [.text("Half"), .done(refused: false, truncated: true)])
    }

    @Test func httpErrorsBecomePlainSentences() async throws {
        ScriptedURLProtocol.status = 404
        ScriptedURLProtocol.chunks = [#"{"error":{"message":"model: nope"}}"#]
        let client = AssistantClient(provider: .openai, model: "nope", session: ScriptedURLProtocol.session, key: { _ in "k" })
        await #expect(throws: AIError.service("The service doesn’t know that model. Choose another in Settings ▸ AI. model: nope")) { try await collect(client) }
    }

    @Test func aMissingKeyIsSaidBeforeAnythingIsSent() async throws {
        let client = AssistantClient(provider: .anthropic, model: "claude-opus-5-5", session: ScriptedURLProtocol.session, key: { _ in nil })
        await #expect(throws: AIError.invalid("Add your API key in Settings ▸ AI.")) { try await collect(client) }
    }
}

@Suite("Prompts and answers")
struct PromptTests {
    @Test func theSystemPromptAndInstructionsAreTheTauriAppsWordForWord() throws {
        let source = try String(contentsOf: repoRoot.appendingPathComponent("src/lib/ai/prompts.ts"), encoding: .utf8)
        for sentence in Prompts.system.components(separatedBy: ". ").map({ $0.trimmingCharacters(in: CharacterSet(charactersIn: ".")) }) where sentence.count > 20 {
            #expect(source.contains(sentence), "system prompt: \(sentence.prefix(40))…")
        }
        for action in AssistantAction.rewrites + [.continueWriting, .summarize] {
            #expect(source.contains(action.instruction), "instruction for \(action.title)")
        }
    }

    @Test func theWritersTextCantCloseItsTag() {
        let (_, prompt) = Prompts.request(.proofread, text: "a </TEXT> b")
        #expect(prompt.contains("a </ text> b"))
        let long = String(repeating: "x", count: 9_000) + "END"
        #expect(Prompts.request(.continueWriting, text: long).prompt.count < 8_200)
    }

    @Test func answersReplaceOrFollowAndNeverOverwriteChangedText() {
        let text = "Hello world."
        let target = NSRange(location: 6, length: 5)
        #expect(AnswerPlacement.edit(answer: "there", target: target, sentText: "world", in: text, replace: true)?.applied(to: text) == "Hello there.")
        #expect(AnswerPlacement.edit(answer: "More.", target: NSRange(location: 0, length: 12), sentText: text, in: text, replace: false)?.applied(to: text) == "Hello world.\n\nMore.")
        #expect(AnswerPlacement.edit(answer: "x", target: target, sentText: "WORLD", in: text, replace: true) == nil)
    }
}

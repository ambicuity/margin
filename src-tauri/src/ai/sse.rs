//! Server-sent events from a streaming response, decoded into what Margin
//! shows: text as it arrives, how the answer ended, or an error.

use crate::i18n::{tr, trf};
use serde_json::Value;

use super::providers::Protocol;

/// Longest single event accepted; a stream that never ends an event is hostile or broken.
pub const MAX_EVENT_BYTES: usize = 1_000_000;

/// Splits a byte stream into SSE `data:` payloads (one per event).
#[derive(Default)]
pub struct SseBuffer {
    pending: String,
}

impl SseBuffer {
    /// Adds a chunk of newline-delimited JSON (Ollama); returns every complete line.
    pub fn push_lines(&mut self, chunk: &str) -> Result<Vec<String>, String> {
        self.pending.push_str(chunk);
        let mut lines = Vec::new();
        while let Some(end) = self.pending.find('\n') {
            let line: String = self.pending.drain(..=end).collect();
            let line = line.trim();
            if !line.is_empty() {
                lines.push(line.to_string());
            }
        }
        if self.pending.len() > MAX_EVENT_BYTES {
            return Err(tr("The AI service sent a response Margin can’t read."));
        }
        Ok(lines)
    }

    /// What is left when the stream closes: a last line or event that had no
    /// closing newline (`lines` for Ollama's newline-delimited JSON).
    pub fn finish(&mut self, lines: bool) -> Vec<String> {
        let rest = std::mem::take(&mut self.pending);
        let rest = rest.trim();
        if rest.is_empty() {
            return Vec::new();
        }
        if lines {
            return vec![rest.to_string()];
        }
        let data: Vec<&str> = rest.lines().filter_map(|l| l.strip_prefix("data:")).map(|d| d.strip_prefix(' ').unwrap_or(d)).collect();
        if data.is_empty() { Vec::new() } else { vec![data.join("\n")] }
    }

    /// Adds a chunk; returns the data of every event it completed, or an error
    /// when an event grows past `MAX_EVENT_BYTES`.
    pub fn push(&mut self, chunk: &str) -> Result<Vec<String>, String> {
        self.pending.push_str(chunk);
        // After joining: a \r\n can be split across two chunks.
        if self.pending.contains('\r') {
            self.pending = self.pending.replace("\r\n", "\n");
        }
        let mut events = Vec::new();
        while let Some(end) = self.pending.find("\n\n") {
            let block: String = self.pending.drain(..end + 2).collect();
            let data: Vec<&str> = block
                .lines()
                .filter_map(|line| line.strip_prefix("data:"))
                .map(|d| d.strip_prefix(' ').unwrap_or(d))
                .collect();
            if !data.is_empty() {
                events.push(data.join("\n"));
            }
        }
        if self.pending.len() > MAX_EVENT_BYTES {
            return Err(tr("The AI service sent a response Margin can’t read."));
        }
        Ok(events)
    }
}

/// Message text from a service, kept short and with anything key-like removed.
pub fn scrub(message: &str) -> String {
    let words: Vec<String> = message
        .split(' ')
        .map(|w| {
            let secretish = w.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').count() >= 24;
            if secretish { "[hidden]".to_string() } else { w.to_string() }
        })
        .collect();
    truncate(&words.join(" "), 300)
}

/// What one event means for the writer.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Delta {
    Text(String),
    /// The model is thinking (its reasoning is never shown as the answer).
    Thinking,
    /// The answer ended; `refused` when the model declined.
    Finished { refused: bool, truncated: bool },
    Error(String),
    Nothing,
}

fn error_message(v: &Value) -> String {
    // `{"error": {"message": …}}` (Anthropic, OpenAI) or `{"error": "…"}` (Ollama).
    v["error"]["message"].as_str()
        .or_else(|| v["error"].as_str())
        .or_else(|| v["message"].as_str())
        .map(scrub)
        .unwrap_or_else(|| tr("The AI service reported an error"))
}

fn anthropic(v: &Value) -> Delta {
    match v["type"].as_str() {
        Some("content_block_delta") if v["delta"]["type"] == "thinking_delta" => Delta::Thinking,
        Some("content_block_start") if v["content_block"]["type"] == "thinking" => Delta::Thinking,
        Some("content_block_delta") if v["delta"]["type"] == "text_delta" => {
            Delta::Text(v["delta"]["text"].as_str().unwrap_or("").to_string())
        }
        Some("message_delta") => match v["delta"]["stop_reason"].as_str() {
            Some("refusal") => Delta::Finished { refused: true, truncated: false },
            Some("max_tokens") => Delta::Finished { refused: false, truncated: true },
            _ => Delta::Nothing,
        },
        Some("message_stop") => Delta::Finished { refused: false, truncated: false },
        Some("error") => Delta::Error(error_message(v)),
        _ => Delta::Nothing,
    }
}

fn openai(v: &Value) -> Vec<Delta> {
    if v.get("error").is_some() {
        return vec![Delta::Error(error_message(v))];
    }
    let choice = &v["choices"][0];
    let mut out = Vec::new();
    if let Some(text) = choice["delta"]["content"].as_str().filter(|t| !t.is_empty()) {
        out.push(Delta::Text(text.to_string()));
    }
    match choice["finish_reason"].as_str() {
        Some("content_filter") => out.push(Delta::Finished { refused: true, truncated: false }),
        Some("length") => out.push(Delta::Finished { refused: false, truncated: true }),
        Some("stop") => out.push(Delta::Finished { refused: false, truncated: false }),
        _ => {}
    }
    out
}

/// Decodes one event's data for `protocol`: text, thinking, the end, or an error,
/// in order (one piece can carry the last text and the ending together).
pub fn decode(protocol: Protocol, data: &str) -> Vec<Delta> {
    if protocol == Protocol::OpenAi && data.trim() == "[DONE]" {
        return vec![Delta::Finished { refused: false, truncated: false }];
    }
    let found = match serde_json::from_str::<Value>(data) {
        Ok(v) if protocol == Protocol::Anthropic => vec![anthropic(&v)],
        Ok(v) if protocol == Protocol::Ollama => ollama(&v),
        Ok(v) => openai(&v),
        Err(_) => Vec::new(),
    };
    found.into_iter().filter(|d| *d != Delta::Nothing).collect()
}

/// One line of Ollama's /api/chat stream.
fn ollama(v: &Value) -> Vec<Delta> {
    if let Some(error) = v["error"].as_str() {
        return vec![Delta::Error(scrub(error))];
    }
    let mut out = Vec::new();
    if v["message"]["thinking"].as_str().is_some_and(|t| !t.is_empty()) {
        out.push(Delta::Thinking);
    }
    if let Some(text) = v["message"]["content"].as_str().filter(|t| !t.is_empty()) {
        out.push(Delta::Text(text.to_string()));
    }
    if v["done"] == true {
        out.push(Delta::Finished { refused: false, truncated: v["done_reason"] == "length" });
    }
    out
}

/// A short, safe message for an HTTP error (never echoes request headers or the key).
pub fn http_error(status: u16, body: &str) -> String {
    let detail = serde_json::from_str::<Value>(body).ok().map(|v| error_message(&v));
    let base = match status {
        401 | 403 => tr("The API key wasn’t accepted. Check it in Settings ▸ AI."),
        404 => tr("The service doesn’t know that model. Choose another in Settings ▸ AI."),
        402 | 429 => tr("The service is rate-limiting this key or it has run out of credit. Try again shortly."),
        500..=599 => tr("The AI service is busy or unavailable. Try again in a moment."),
        _ => trf("The AI service returned an error ({status}).", &[("status", &status.to_string())]),
    };
    match detail {
        Some(d) if !d.is_empty() && status != 401 && status != 403 => format!("{base} {d}"),
        _ => base,
    }
}

fn truncate(s: &str, max: usize) -> String {
    if s.chars().count() <= max { s.to_string() } else { s.chars().take(max).collect::<String>() + "…" }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn events_are_split_across_chunk_boundaries_and_crlf() {
        let mut buf = SseBuffer::default();
        assert!(buf.push("event: content_block_delta\r\ndata: {\"a\"").unwrap().is_empty());
        assert_eq!(buf.push(":1}\r\n\r\nevent: ping\n\n").unwrap(), vec!["{\"a\":1}"]);
        assert_eq!(buf.push("data: x\ndata: y\n\n").unwrap(), vec!["x\ny"]);
    }

    #[test]
    fn crlf_split_across_chunks_still_ends_the_event() {
        let mut buf = SseBuffer::default();
        assert!(buf.push("data: {\"a\":1}\r").unwrap().is_empty());
        assert_eq!(buf.push("\n\r\ndata: x\r\n\r\n").unwrap(), vec!["{\"a\":1}", "x"]);
    }

    #[test]
    fn what_is_left_when_the_stream_closes_is_still_read() {
        let mut lines = SseBuffer::default();
        assert!(lines.push_lines("{\"message\":{\"content\":\"end\"},\"done\":true}").unwrap().is_empty());
        assert_eq!(lines.finish(true), vec!["{\"message\":{\"content\":\"end\"},\"done\":true}"]);
        let mut events = SseBuffer::default();
        assert!(events.push("data: [DONE]").unwrap().is_empty());
        assert_eq!(events.finish(false), vec!["[DONE]"]);
        assert!(SseBuffer::default().finish(false).is_empty());
    }

    #[test]
    fn a_last_piece_with_text_and_an_ending_keeps_both() {
        let line = r#"{"message":{"content":" there"},"done":true,"done_reason":"length"}"#;
        assert_eq!(decode(Protocol::Ollama, line), vec![Delta::Text(" there".into()), Delta::Finished { refused: false, truncated: true }]);
        let chunk = r#"{"choices":[{"delta":{"content":"end"},"finish_reason":"length"}]}"#;
        assert_eq!(decode(Protocol::OpenAi, chunk), vec![Delta::Text("end".into()), Delta::Finished { refused: false, truncated: true }]);
        let stop = r#"{"choices":[{"delta":{},"finish_reason":"stop"}]}"#;
        assert_eq!(decode(Protocol::OpenAi, stop), vec![Delta::Finished { refused: false, truncated: false }]);
    }

    #[test]
    fn ollama_lines_text_thinking_and_end() {
        let mut buf = SseBuffer::default();
        let lines = buf.push_lines("{\"message\":{\"content\":\"\",\"thinking\":\"Just\"},\"done\":false}\n{\"message\":{\"content\":\"Hi\"},\"do").unwrap();
        assert_eq!(lines.len(), 1);
        assert_eq!(decode(Protocol::Ollama, &lines[0]), vec![Delta::Thinking]);
        let rest = buf.push_lines("ne\":false}\n{\"done\":true,\"done_reason\":\"length\"}\n").unwrap();
        assert_eq!(decode(Protocol::Ollama, &rest[0]), vec![Delta::Text("Hi".into())]);
        assert_eq!(decode(Protocol::Ollama, &rest[1]), vec![Delta::Finished { refused: false, truncated: true }]);
        assert_eq!(decode(Protocol::Ollama, r#"{"error":"model 'x' not found"}"#), vec![Delta::Error("model 'x' not found".into())]);
    }

    #[test]
    fn an_event_that_never_ends_is_refused() {
        let mut buf = SseBuffer::default();
        let chunk = "x".repeat(400_000);
        assert!(buf.push(&chunk).is_ok());
        assert!(buf.push(&chunk).is_ok());
        assert!(buf.push(&chunk).is_err());
    }

    #[test]
    fn service_messages_are_short_and_never_carry_key_like_text() {
        assert_eq!(scrub("Invalid key sk-proj-AbCdEf0123456789XyZ0123 for org"), "Invalid key [hidden] for org");
        assert!(scrub(&"word ".repeat(200)).chars().count() <= 301);
        let err = r#"{"type":"error","error":{"message":"bad AIzaSyA1234567890abcdefghijklmn"}}"#;
        assert_eq!(decode(Protocol::Anthropic, err), vec![Delta::Error("bad [hidden]".into())]);
    }

    #[test]
    fn anthropic_text_end_refusal_and_errors() {
        let text = r#"{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hi"}}"#;
        assert_eq!(decode(Protocol::Anthropic, text), vec![Delta::Text("Hi".into())]);
        let thinking = r#"{"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"…"}}"#;
        assert_eq!(decode(Protocol::Anthropic, thinking), vec![Delta::Thinking]);
        let refusal = r#"{"type":"message_delta","delta":{"stop_reason":"refusal"}}"#;
        assert_eq!(decode(Protocol::Anthropic, refusal), vec![Delta::Finished { refused: true, truncated: false }]);
        assert_eq!(decode(Protocol::Anthropic, r#"{"type":"message_stop"}"#), vec![Delta::Finished { refused: false, truncated: false }]);
        let err = r#"{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}"#;
        assert_eq!(decode(Protocol::Anthropic, err), vec![Delta::Error("Overloaded".into())]);
    }

    #[test]
    fn openai_text_done_and_length() {
        let text = r#"{"choices":[{"delta":{"content":"Yo"},"finish_reason":null}]}"#;
        assert_eq!(decode(Protocol::OpenAi, text), vec![Delta::Text("Yo".into())]);
        assert_eq!(decode(Protocol::OpenAi, "[DONE]"), vec![Delta::Finished { refused: false, truncated: false }]);
        let length = r#"{"choices":[{"delta":{},"finish_reason":"length"}]}"#;
        assert_eq!(decode(Protocol::OpenAi, length), vec![Delta::Finished { refused: false, truncated: true }]);
        assert!(decode(Protocol::OpenAi, "not json").is_empty());
    }

    #[test]
    fn http_errors_are_friendly_and_never_repeat_auth_details() {
        assert!(http_error(401, r#"{"error":{"message":"invalid x-api-key sk-123"}}"#).starts_with("The API key wasn’t accepted"));
        assert!(!http_error(401, r#"{"error":{"message":"invalid x-api-key sk-123"}}"#).contains("sk-123"));
        assert!(http_error(529, "").contains("busy"));
        assert!(http_error(400, r#"{"error":{"message":"prompt is too long"}}"#).contains("prompt is too long"));
        assert!(http_error(404, r#"{"error":"model 'x' not found"}"#).ends_with("model 'x' not found"));
        assert!(http_error(429, r#"{"error":"you have reached your weekly usage limit"}"#).contains("weekly usage limit"));
    }
}

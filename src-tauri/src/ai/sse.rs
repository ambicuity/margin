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

    /// Adds a chunk; returns the data of every event it completed, or an error
    /// when an event grows past `MAX_EVENT_BYTES`.
    pub fn push(&mut self, chunk: &str) -> Result<Vec<String>, String> {
        self.pending.push_str(&chunk.replace("\r\n", "\n"));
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

fn openai(v: &Value) -> Delta {
    if v.get("error").is_some() {
        return Delta::Error(error_message(v));
    }
    let choice = &v["choices"][0];
    if let Some(text) = choice["delta"]["content"].as_str().filter(|t| !t.is_empty()) {
        return Delta::Text(text.to_string());
    }
    match choice["finish_reason"].as_str() {
        Some("content_filter") => Delta::Finished { refused: true, truncated: false },
        Some("length") => Delta::Finished { refused: false, truncated: true },
        _ => Delta::Nothing,
    }
}

/// Decodes one event's data for `protocol`.
pub fn decode(protocol: Protocol, data: &str) -> Delta {
    if protocol == Protocol::OpenAi && data.trim() == "[DONE]" {
        return Delta::Finished { refused: false, truncated: false };
    }
    match serde_json::from_str::<Value>(data) {
        Ok(v) if protocol == Protocol::Anthropic => anthropic(&v),
        Ok(v) if protocol == Protocol::Ollama => ollama(&v),
        Ok(v) => openai(&v),
        Err(_) => Delta::Nothing,
    }
}

/// One line of Ollama's /api/chat stream.
fn ollama(v: &Value) -> Delta {
    if let Some(error) = v["error"].as_str() {
        return Delta::Error(scrub(error));
    }
    if let Some(text) = v["message"]["content"].as_str().filter(|t| !t.is_empty()) {
        return Delta::Text(text.to_string());
    }
    if v["message"]["thinking"].as_str().is_some_and(|t| !t.is_empty()) {
        return Delta::Thinking;
    }
    if v["done"] == true {
        return Delta::Finished { refused: false, truncated: v["done_reason"] == "length" };
    }
    Delta::Nothing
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
    fn ollama_lines_text_thinking_and_end() {
        let mut buf = SseBuffer::default();
        let lines = buf.push_lines("{\"message\":{\"content\":\"\",\"thinking\":\"Just\"},\"done\":false}\n{\"message\":{\"content\":\"Hi\"},\"do").unwrap();
        assert_eq!(lines.len(), 1);
        assert_eq!(decode(Protocol::Ollama, &lines[0]), Delta::Thinking);
        let rest = buf.push_lines("ne\":false}\n{\"done\":true,\"done_reason\":\"length\"}\n").unwrap();
        assert_eq!(decode(Protocol::Ollama, &rest[0]), Delta::Text("Hi".into()));
        assert_eq!(decode(Protocol::Ollama, &rest[1]), Delta::Finished { refused: false, truncated: true });
        assert_eq!(decode(Protocol::Ollama, r#"{"error":"model 'x' not found"}"#), Delta::Error("model 'x' not found".into()));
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
        assert_eq!(decode(Protocol::Anthropic, err), Delta::Error("bad [hidden]".into()));
    }

    #[test]
    fn anthropic_text_end_refusal_and_errors() {
        let text = r#"{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hi"}}"#;
        assert_eq!(decode(Protocol::Anthropic, text), Delta::Text("Hi".into()));
        let thinking = r#"{"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"…"}}"#;
        assert_eq!(decode(Protocol::Anthropic, thinking), Delta::Thinking);
        let refusal = r#"{"type":"message_delta","delta":{"stop_reason":"refusal"}}"#;
        assert_eq!(decode(Protocol::Anthropic, refusal), Delta::Finished { refused: true, truncated: false });
        assert_eq!(decode(Protocol::Anthropic, r#"{"type":"message_stop"}"#), Delta::Finished { refused: false, truncated: false });
        let err = r#"{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}"#;
        assert_eq!(decode(Protocol::Anthropic, err), Delta::Error("Overloaded".into()));
    }

    #[test]
    fn openai_text_done_and_length() {
        let text = r#"{"choices":[{"delta":{"content":"Yo"},"finish_reason":null}]}"#;
        assert_eq!(decode(Protocol::OpenAi, text), Delta::Text("Yo".into()));
        assert_eq!(decode(Protocol::OpenAi, "[DONE]"), Delta::Finished { refused: false, truncated: false });
        let length = r#"{"choices":[{"delta":{},"finish_reason":"length"}]}"#;
        assert_eq!(decode(Protocol::OpenAi, length), Delta::Finished { refused: false, truncated: true });
        assert_eq!(decode(Protocol::OpenAi, "not json"), Delta::Nothing);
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

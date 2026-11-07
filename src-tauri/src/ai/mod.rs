//! Bring-your-own-key writing assistant. The page sends the instruction and
//! text; this side adds the key from the Keychain, calls the service, and
//! streams the answer back over a channel. The page never sees a key.

#[cfg(test)]
mod live_tests;
mod keys;
mod models;
mod providers;
mod sse;

use crate::i18n::tr;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use futures_util::StreamExt;
use serde::Serialize;
use tauri::ipc::Channel;
use tokio::sync::Notify;

use providers::{Endpoint, Protocol, ProviderConfig, ANTHROPIC_VERSION, FALLBACK_BETA};
use sse::{Delta, SseBuffer};

/// Longest text sent in one request (about 300 pages).
const MAX_PROMPT_CHARS: usize = 1_000_000;
const MAX_SYSTEM_CHARS: usize = 20_000;
/// A stream that sends nothing for this long has stalled.
const IDLE: Duration = Duration::from_secs(300);
const CONNECT: Duration = Duration::from_secs(15);
const LIST_TIMEOUT: Duration = Duration::from_secs(20);
/// The longest a whole answer may take.
const DEADLINE: Duration = Duration::from_secs(600);
/// Largest answer kept (about 1,000 pages); a longer one ends as cut short.
const MAX_ANSWER_BYTES: usize = 4_000_000;
/// Largest model list or error body read.
const MAX_BODY_BYTES: usize = 1_000_000;

/// One request's stop signal. `order` says how early it was first seen;
/// `running` marks a request that has started (never evicted).
struct Stop {
    notify: Arc<Notify>,
    order: u64,
    running: bool,
}

#[derive(Default)]
pub struct AiState {
    cancels: Mutex<Cancels>,
}

#[derive(Default)]
struct Cancels {
    stops: HashMap<u32, Stop>,
    next: u64,
}

impl Cancels {
    fn entry(&mut self, request: u32) -> &mut Stop {
        let order = self.next;
        self.next += 1;
        self.stops.entry(request).or_insert_with(|| Stop { notify: Arc::new(Notify::new()), order, running: false })
    }

    /// Makes room by dropping the oldest stop whose run never started.
    fn evict_oldest_pending(&mut self) {
        let oldest = self.stops.iter().filter(|(_, s)| !s.running).min_by_key(|(_, s)| s.order).map(|(id, _)| *id);
        if let Some(id) = oldest {
            self.stops.remove(&id);
        }
    }

    fn pending(&self) -> usize {
        self.stops.values().filter(|s| !s.running).count()
    }
}

/// Stops pressed before their run is known (Stop right after Ask) are kept, but not forever.
const MAX_PENDING_CANCELS: usize = 64;

impl AiState {
    fn cancels(&self) -> std::sync::MutexGuard<'_, Cancels> {
        self.cancels.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Stops a run, or remembers the stop for a run that hasn't started yet.
    /// When too many early stops pile up, the oldest one is dropped first.
    fn cancel(&self, request: u32) -> Arc<Notify> {
        let mut cancels = self.cancels();
        if !cancels.stops.contains_key(&request) && cancels.pending() >= MAX_PENDING_CANCELS {
            cancels.evict_oldest_pending();
        }
        let cancel = cancels.entry(request).notify.clone();
        // notify_one keeps a permit when nothing is waiting yet.
        cancel.notify_one();
        cancel
    }

    /// The run's stop signal (already set if Stop came first).
    fn register(&self, request: u32) -> Arc<Notify> {
        let mut cancels = self.cancels();
        let stop = cancels.entry(request);
        stop.running = true;
        stop.notify.clone()
    }

    fn forget(&self, request: u32) {
        self.cancels().stops.remove(&request);
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum AiEvent {
    Text { text: String },
    /// The model has started thinking (sent once; its reasoning stays hidden).
    Thinking,
    Done { refused: bool, truncated: bool },
    Error { message: String },
    Cancelled,
}

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .connect_timeout(CONNECT)
        .user_agent(concat!("Margin/", env!("CARGO_PKG_VERSION")))
        // A redirect could re-send the writer's text (and a key) somewhere they didn't choose.
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| e.to_string())
}

fn key_for(endpoint: &Endpoint) -> Result<Option<String>, String> {
    let key = keys::load(&endpoint.key_account)?;
    if endpoint.key_required && key.is_none() {
        return Err(tr("Add an API key in Settings ▸ AI first"));
    }
    Ok(key)
}

fn authorize(req: reqwest::RequestBuilder, endpoint: &Endpoint, key: Option<&str>, model: Option<&str>) -> reqwest::RequestBuilder {
    match endpoint.protocol {
        Protocol::Anthropic => {
            let req = req.header("x-api-key", key.unwrap_or_default()).header("anthropic-version", ANTHROPIC_VERSION);
            if model.is_some_and(providers::uses_fallbacks) { req.header("anthropic-beta", FALLBACK_BETA) } else { req }
        }
        Protocol::OpenAi | Protocol::Ollama => match key {
            Some(k) if !k.is_empty() => req.bearer_auth(k),
            _ => req,
        },
    }
}

/// Reads at most `MAX_BODY_BYTES` of a response body.
async fn read_capped(resp: reqwest::Response) -> Result<String, reqwest::Error> {
    let mut body = Vec::new();
    let mut chunks = resp.bytes_stream();
    while let Some(chunk) = chunks.next().await {
        let chunk = chunk?;
        let room = MAX_BODY_BYTES.saturating_sub(body.len());
        body.extend_from_slice(&chunk[..chunk.len().min(room)]);
        if body.len() >= MAX_BODY_BYTES {
            break;
        }
    }
    Ok(String::from_utf8_lossy(&body).into_owned())
}

fn connection_error(e: &reqwest::Error, endpoint: &Endpoint) -> String {
    if e.is_connect() && endpoint.base.starts_with("http://") {
        tr("Couldn’t reach the local AI app. Is it running?")
    } else if e.is_timeout() || e.is_connect() {
        tr("Couldn’t reach the AI service. Check your internet connection.")
    } else {
        tr("The connection to the AI service failed.")
    }
}

#[tauri::command]
pub fn ai_set_key(config: ProviderConfig, key: String) -> Result<(), String> {
    keys::store(&providers::resolve(&config)?.key_account, &key)
}

/// Whether the service accepts the saved key: Ok(true), Ok(false) when no
/// check is needed (a service on this Mac), Err with the service's answer.
#[tauri::command]
pub async fn ai_check_key(config: ProviderConfig) -> Result<bool, String> {
    let endpoint = providers::resolve(&config)?;
    let key = key_for(&endpoint)?;
    check_key(&endpoint, key.as_deref()).await
}

async fn check_key(endpoint: &Endpoint, key: Option<&str>) -> Result<bool, String> {
    let Some((method, url)) = providers::key_check(endpoint) else { return Ok(false) };
    let http = client()?;
    let req = if method == "POST" { http.post(url) } else { http.get(url) };
    let resp = authorize(req.timeout(LIST_TIMEOUT), endpoint, key, None)
        .send().await.map_err(|e| connection_error(&e, endpoint))?;
    let status = resp.status().as_u16();
    if (200..300).contains(&status) {
        return Ok(true);
    }
    // Only the status and error text are read: an account answer is never kept.
    let body = read_capped(resp).await.unwrap_or_default();
    Err(sse::http_error(status, &body))
}

#[tauri::command]
pub fn ai_has_key(config: ProviderConfig) -> Result<bool, String> {
    Ok(keys::load(&providers::resolve(&config)?.key_account)?.is_some())
}

#[tauri::command]
pub async fn ai_models(config: ProviderConfig) -> Result<Vec<String>, String> {
    let endpoint = providers::resolve(&config)?;
    let key = key_for(&endpoint)?;
    list_models(&endpoint, key.as_deref()).await
}

async fn list_models(endpoint: &Endpoint, key: Option<&str>) -> Result<Vec<String>, String> {
    let path = match endpoint.protocol {
        Protocol::Anthropic => "models?limit=1000",
        Protocol::OpenAi => "models",
        Protocol::Ollama => "api/tags",
    };
    let listing = fetch_json(client()?.get(format!("{}/{path}", endpoint.base)), endpoint, key).await?;
    Ok(models::model_list(endpoint.protocol, &listing))
}

/// The thinking levels a model supports and its default, where the service
/// reports them (Anthropic, Ollama); `None` when it doesn't or the model can't think.
#[tauri::command]
pub async fn ai_thinking(config: ProviderConfig) -> Result<Option<models::ThinkingLevels>, String> {
    let endpoint = providers::resolve(&config)?;
    let model = providers::check_model(&config.model)?.to_string();
    let key = key_for(&endpoint)?;
    thinking_levels(&endpoint, key.as_deref(), &model).await
}

async fn thinking_levels(endpoint: &Endpoint, key: Option<&str>, model: &str) -> Result<Option<models::ThinkingLevels>, String> {
    let http = client()?;
    match endpoint.protocol {
        Protocol::OpenAi => Ok(None),
        Protocol::Anthropic => {
            let info = fetch_json(http.get(format!("{}/models/{model}", endpoint.base)), endpoint, key).await?;
            Ok(models::anthropic_levels(&info))
        }
        Protocol::Ollama => {
            let req = http.post(format!("{}/api/show", endpoint.base)).json(&serde_json::json!({ "model": model }));
            Ok(models::ollama_levels(&fetch_json(req, endpoint, key).await?))
        }
    }
}

/// Sends a small request with the key and reads its JSON answer (capped).
async fn fetch_json(req: reqwest::RequestBuilder, endpoint: &Endpoint, key: Option<&str>) -> Result<serde_json::Value, String> {
    let resp = authorize(req.timeout(LIST_TIMEOUT), endpoint, key, None)
        .send().await.map_err(|e| connection_error(&e, endpoint))?;
    let status = resp.status().as_u16();
    let body = read_capped(resp).await.map_err(|e| connection_error(&e, endpoint))?;
    if !(200..300).contains(&status) {
        return Err(sse::http_error(status, &body));
    }
    serde_json::from_str(&body).map_err(|_| tr("The service sent a model list Margin can’t read"))
}

#[tauri::command]
pub fn ai_cancel(state: tauri::State<'_, AiState>, request: u32) {
    state.cancel(request);
}

#[tauri::command]
pub async fn ai_run(
    state: tauri::State<'_, AiState>,
    config: ProviderConfig,
    system: String,
    prompt: String,
    thinking: Option<String>,
    request: u32,
    on_event: Channel<AiEvent>,
) -> Result<(), String> {
    crate::lock::refuse_if_locked()?;
    if prompt.chars().count() > MAX_PROMPT_CHARS || system.chars().count() > MAX_SYSTEM_CHARS {
        return Err(tr("That text is too long to send in one request. Select a part of it."));
    }
    let endpoint = providers::resolve(&config)?;
    let model = providers::check_model(&config.model)?.to_string();
    let key = key_for(&endpoint)?;
    let cancel = state.register(request);
    let forward = |event: AiEvent| on_event.send(event).map_err(|e| e.to_string());
    let ask = Ask { model: &model, system: &system, prompt: &prompt, thinking: thinking.as_deref() };
    let outcome = stream(&endpoint, key.as_deref(), &ask, &cancel, &forward).await;
    state.forget(request);
    let event = match outcome {
        Ok(event) => event,
        Err(message) => AiEvent::Error { message },
    };
    on_event.send(event).map_err(|e| e.to_string())
}

/// One request to the assistant.
struct Ask<'a> {
    model: &'a str,
    system: &'a str,
    prompt: &'a str,
    /// A level from `models::LEVELS`; `None` for the model's default.
    thinking: Option<&'a str>,
}

/// Sends the request and forwards text until the answer ends; returns the final event.
async fn stream(
    endpoint: &Endpoint,
    key: Option<&str>,
    ask: &Ask<'_>,
    cancel: &Notify,
    out: &(dyn Fn(AiEvent) -> Result<(), String> + Sync),
) -> Result<AiEvent, String> {
    let path = match endpoint.protocol {
        Protocol::Anthropic => "messages",
        Protocol::OpenAi => "chat/completions",
        Protocol::Ollama => "api/chat",
    };
    let body = providers::request_body(endpoint.protocol, ask.model, ask.system, ask.prompt, ask.thinking);
    let req = authorize(client()?.post(format!("{}/{path}", endpoint.base)).json(&body), endpoint, key, Some(ask.model));
    let resp = tokio::select! {
        _ = cancel.notified() => return Ok(AiEvent::Cancelled),
        sent = req.send() => sent.map_err(|e| connection_error(&e, endpoint))?,
    };
    let status = resp.status().as_u16();
    if !(200..300).contains(&status) {
        let body = read_capped(resp).await.unwrap_or_default();
        return Err(sse::http_error(status, &body));
    }
    let mut bytes = resp.bytes_stream();
    let mut events = SseBuffer::default();
    let mut carry: Vec<u8> = Vec::new();
    let mut answer = Answer { out, answered: 0, told_thinking: false };
    let lines = endpoint.protocol == Protocol::Ollama;
    let deadline = tokio::time::sleep(DEADLINE);
    tokio::pin!(deadline);
    loop {
        let next = tokio::select! {
            _ = cancel.notified() => return Ok(AiEvent::Cancelled),
            _ = &mut deadline => return Ok(AiEvent::Done { refused: false, truncated: true }),
            next = tokio::time::timeout(IDLE, bytes.next()) => next,
        };
        let chunk = match next {
            Err(_) => return Err(tr("The AI service stopped responding.")),
            Ok(None) => {
                // Read what is left; a stream that closes without its ending was cut off.
                for data in events.finish(lines) {
                    if let Some(end) = answer.take(sse::decode(endpoint.protocol, &data))? {
                        return Ok(end);
                    }
                }
                return Ok(AiEvent::Done { refused: false, truncated: true });
            }
            Ok(Some(Err(e))) => return Err(connection_error(&e, endpoint)),
            Ok(Some(Ok(chunk))) => chunk,
        };
        carry.extend_from_slice(&chunk);
        let text = take_utf8(&mut carry);
        let items = if lines { events.push_lines(&text)? } else { events.push(&text)? };
        for data in items {
            if let Some(end) = answer.take(sse::decode(endpoint.protocol, &data))? {
                return Ok(end);
            }
        }
    }
}

/// Forwards an answer's pieces to the page; returns the final event once it ends.
struct Answer<'a> {
    out: &'a (dyn Fn(AiEvent) -> Result<(), String> + Sync),
    answered: usize,
    told_thinking: bool,
}

impl Answer<'_> {
    fn take(&mut self, deltas: Vec<Delta>) -> Result<Option<AiEvent>, String> {
        for delta in deltas {
            match delta {
                Delta::Thinking if !self.told_thinking => {
                    self.told_thinking = true;
                    (self.out)(AiEvent::Thinking)?;
                }
                Delta::Text(t) => {
                    self.answered += t.len();
                    if self.answered > MAX_ANSWER_BYTES {
                        return Ok(Some(AiEvent::Done { refused: false, truncated: true }));
                    }
                    (self.out)(AiEvent::Text { text: t })?;
                }
                Delta::Finished { refused, truncated } => return Ok(Some(AiEvent::Done { refused, truncated })),
                Delta::Error(message) => return Err(message),
                Delta::Thinking | Delta::Nothing => {}
            }
        }
        Ok(None)
    }
}

/// The complete UTF-8 prefix of `carry` (a character may be split across chunks).
fn take_utf8(carry: &mut Vec<u8>) -> String {
    let valid = match std::str::from_utf8(carry) {
        Ok(_) => carry.len(),
        Err(e) if e.error_len().is_none() => e.valid_up_to(),
        Err(_) => {
            let lossy = String::from_utf8_lossy(carry).into_owned();
            carry.clear();
            return lossy;
        }
    };
    let rest = carry.split_off(valid);
    String::from_utf8(std::mem::replace(carry, rest)).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    /// A one-shot HTTP server on this Mac: answers the first request with `head` then each of `chunks`.
    async fn serve(head: &'static str, chunks: Vec<&'static [u8]>, pause: Duration) -> String {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buf = vec![0u8; 65_536];
            let _ = socket.read(&mut buf).await;
            socket.write_all(head.as_bytes()).await.unwrap();
            for chunk in chunks {
                tokio::time::sleep(pause).await;
                if socket.write_all(chunk).await.is_err() { return; }
            }
        });
        format!("http://{addr}")
    }

    fn local(base: String, protocol: Protocol) -> Endpoint {
        Endpoint { protocol, base, key_account: "test".into(), key_required: false }
    }

    async fn run(endpoint: &Endpoint, cancel: &Notify) -> (Vec<String>, Result<AiEvent, String>) {
        let texts = std::sync::Mutex::new(Vec::new());
        let out = |e: AiEvent| { if let AiEvent::Text { text } = e { texts.lock().unwrap().push(text); } Ok(()) };
        let ask = Ask { model: "claude-opus-5-5", system: "sys", prompt: "hi", thinking: None };
        let result = stream(endpoint, Some("k"), &ask, cancel, &out).await;
        (texts.into_inner().unwrap(), result)
    }

    const SSE_HEAD: &str = "HTTP/1.1 200 OK\r\ncontent-type: text/event-stream\r\nconnection: close\r\n\r\n";

    #[tokio::test]
    async fn streams_anthropic_text_split_across_packets() {
        let base = serve(SSE_HEAD, vec![
            b"event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"Caf\xc3",
            b"\xa9 \"}}\n\nevent: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"ok\"}}\n\n",
            b"event: message_stop\ndata: {\"type\":\"message_stop\"}\n\n",
        ], Duration::from_millis(5)).await;
        let (texts, result) = run(&local(base, Protocol::Anthropic), &Notify::new()).await;
        assert_eq!(texts.concat(), "Café ok");
        assert!(matches!(result, Ok(AiEvent::Done { refused: false, truncated: false })));
    }

    #[tokio::test]
    async fn an_http_error_becomes_a_friendly_message() {
        let base = serve("HTTP/1.1 401 Unauthorized\r\ncontent-type: application/json\r\ncontent-length: 41\r\nconnection: close\r\n\r\n",
            vec![b"{\"error\":{\"message\":\"bad key sk-secret\"}}"], Duration::ZERO).await;
        let (_, result) = run(&local(base, Protocol::OpenAi), &Notify::new()).await;
        let message = result.unwrap_err();
        assert!(message.contains("API key"));
        assert!(!message.contains("sk-secret"));
    }

    #[tokio::test]
    async fn cancelling_stops_a_stream_in_progress() {
        let base = serve(SSE_HEAD, vec![
            b"data: {\"choices\":[{\"delta\":{\"content\":\"one\"}}]}\n\n",
            b"data: {\"choices\":[{\"delta\":{\"content\":\"two\"}}]}\n\n",
        ], Duration::from_millis(300)).await;
        let cancel = Arc::new(Notify::new());
        let trigger = cancel.clone();
        tokio::spawn(async move { tokio::time::sleep(Duration::from_millis(450)).await; trigger.notify_one(); });
        let (texts, result) = run(&local(base, Protocol::OpenAi), &cancel).await;
        assert_eq!(texts, vec!["one"]);
        assert!(matches!(result, Ok(AiEvent::Cancelled)));
    }

    #[tokio::test]
    async fn streams_ollama_lines_and_says_once_that_it_is_thinking() {
        let base = serve("HTTP/1.1 200 OK\r\ncontent-type: application/x-ndjson\r\nconnection: close\r\n\r\n", vec![
            b"{\"message\":{\"content\":\"\",\"thinking\":\"Hmm\"},\"done\":false}\n{\"message\":{\"content\":\"\",\"thinking\":\" ok\"},\"done\":false}\n",
            b"{\"message\":{\"content\":\"Hi\"},\"done\":false}\n{\"message\":{\"content\":\" there\"},\"done\":true,\"done_reason\":\"stop\"}\n",
        ], Duration::from_millis(5)).await;
        let events = std::sync::Mutex::new(Vec::new());
        let out = |e: AiEvent| { events.lock().unwrap().push(format!("{e:?}")); Ok(()) };
        let ask = Ask { model: "gpt-oss:120b", system: "s", prompt: "p", thinking: Some("low") };
        let result = stream(&local(base, Protocol::Ollama), None, &ask, &Notify::new(), &out).await;
        assert!(matches!(result, Ok(AiEvent::Done { refused: false, truncated: false })));
        assert_eq!(events.into_inner().unwrap(), vec!["Thinking", "Text { text: \"Hi\" }", "Text { text: \" there\" }"]);
    }

    #[tokio::test]
    async fn a_connection_that_closes_mid_answer_is_cut_short() {
        let base = serve(SSE_HEAD, vec![
            b"data: {\"choices\":[{\"delta\":{\"content\":\"Half an ans\"}}]}\n\n",
        ], Duration::from_millis(5)).await;
        let (texts, result) = run(&local(base, Protocol::OpenAi), &Notify::new()).await;
        assert_eq!(texts.concat(), "Half an ans");
        assert!(matches!(result, Ok(AiEvent::Done { truncated: true, .. })), "{result:?}");
    }

    #[tokio::test]
    async fn an_ollama_last_line_without_a_newline_is_read() {
        let base = serve("HTTP/1.1 200 OK\r\ncontent-type: application/x-ndjson\r\nconnection: close\r\n\r\n", vec![
            b"{\"message\":{\"content\":\"Hi\"},\"done\":false}\n{\"message\":{\"content\":\" there\"},\"done\":true,\"done_reason\":\"stop\"}",
        ], Duration::from_millis(5)).await;
        let texts = std::sync::Mutex::new(String::new());
        let out = |e: AiEvent| { if let AiEvent::Text { text } = e { texts.lock().unwrap().push_str(&text); } Ok(()) };
        let ask = Ask { model: "m", system: "s", prompt: "p", thinking: None };
        let result = stream(&local(base, Protocol::Ollama), None, &ask, &Notify::new(), &out).await;
        assert_eq!(texts.into_inner().unwrap(), "Hi there");
        assert!(matches!(result, Ok(AiEvent::Done { refused: false, truncated: false })), "{result:?}");
    }

    #[test]
    fn a_stop_before_the_request_starts_is_remembered() {
        let state = AiState::default();
        let early = state.cancel(7);
        let registered = state.register(7);
        assert!(Arc::ptr_eq(&early, &registered), "the run must find the stop that came first");
        state.forget(7);
        assert!(state.cancels.lock().unwrap().stops.is_empty());
    }

    #[test]
    fn a_full_pool_of_early_stops_drops_only_the_oldest() {
        let state = AiState::default();
        let running = state.register(1_000);
        for request in 0..MAX_PENDING_CANCELS as u32 {
            state.cancel(request);
        }
        state.cancel(9_999);
        let cancels = state.cancels.lock().unwrap();
        assert!(!cancels.stops.contains_key(&0), "the oldest early stop makes room");
        assert!((1..MAX_PENDING_CANCELS as u32).all(|r| cancels.stops.contains_key(&r)), "the others are kept");
        assert!(cancels.stops.contains_key(&9_999));
        assert!(Arc::ptr_eq(&cancels.stops[&1_000].notify, &running), "a running request is never dropped");
        assert_eq!(cancels.pending(), MAX_PENDING_CANCELS);
    }

    #[tokio::test]
    async fn redirects_are_not_followed() {
        let base = serve("HTTP/1.1 307 Temporary Redirect\r\nlocation: http://127.0.0.1:9/elsewhere\r\ncontent-length: 0\r\nconnection: close\r\n\r\n",
            vec![], Duration::ZERO).await;
        let (_, result) = run(&local(base, Protocol::OpenAi), &Notify::new()).await;
        assert!(result.unwrap_err().contains("(307)"));
    }

    #[tokio::test]
    async fn an_endless_answer_stops_at_the_cap() {
        static CHUNK: std::sync::OnceLock<Vec<u8>> = std::sync::OnceLock::new();
        let chunk = CHUNK.get_or_init(|| {
            let text = "x".repeat(500_000);
            format!("data: {{\"choices\":[{{\"delta\":{{\"content\":\"{text}\"}}}}]}}\n\n").into_bytes()
        });
        let base = serve(SSE_HEAD, vec![chunk.as_slice(); 20], Duration::ZERO).await;
        let (texts, result) = run(&local(base, Protocol::OpenAi), &Notify::new()).await;
        assert!(matches!(result, Ok(AiEvent::Done { truncated: true, .. })));
        assert!(texts.concat().len() <= MAX_ANSWER_BYTES);
    }

    #[tokio::test]
    async fn a_local_app_that_is_not_running_is_named() {
        let (_, result) = run(&local("http://127.0.0.1:9".into(), Protocol::OpenAi), &Notify::new()).await;
        assert!(result.unwrap_err().contains("local AI app"));
    }

    #[test]
    fn utf8_split_across_chunks_is_held_back() {
        let bytes = "é".as_bytes();
        let mut carry = vec![b'a', bytes[0]];
        assert_eq!(take_utf8(&mut carry), "a");
        carry.push(bytes[1]);
        assert_eq!(take_utf8(&mut carry), "é");
        assert!(carry.is_empty());
    }
}

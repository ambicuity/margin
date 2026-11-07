//! Which AI services Margin can talk to, where they live, and how a request
//! to each is shaped. Anthropic uses its own Messages API, Ollama (on this Mac
//! or ollama.com) its native chat API; the rest speak the OpenAI-compatible
//! chat completions API.

use crate::i18n::{tr, trf};
use serde::Deserialize;
use serde_json::{json, Value};

/// The wire formats.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Protocol {
    Anthropic,
    OpenAi,
    /// Ollama's own API (`/api/tags`, `/api/show`, `/api/chat`): it reports
    /// each model's thinking levels and takes them as `think`.
    Ollama,
}

/// The writer's choice in Settings ▸ AI (sent by the page; validated here).
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderConfig {
    pub provider: String,
    #[serde(default)]
    pub base_url: Option<String>,
    #[serde(default)]
    pub model: String,
}

/// A provider resolved to a protocol, an endpoint and where its key is kept.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Endpoint {
    pub protocol: Protocol,
    /// Base URL without a trailing slash, e.g. `https://api.openai.com/v1`.
    pub base: String,
    /// Keychain account for the key; a custom endpoint's key is tied to its origin.
    pub key_account: String,
    pub key_required: bool,
}

pub const ANTHROPIC_VERSION: &str = "2026-10-21";
/// Refusal fallback: the API re-runs a declined request on a model it picks.
pub const FALLBACK_BETA: &str = "server-side-fallback-2026-07-01";
/// Models that accept `fallbacks: "default"` on the Claude API.
const FALLBACK_MODELS: [&str; 3] = ["claude-opus-5-5", "claude-fable-5-1", "claude-sonnet-5-5"];
/// Room for a long rewrite; streaming keeps a large ceiling safe from timeouts.
const MAX_OUTPUT_TOKENS: u32 = 64_000;

/// Older Claude models cap their output lower and reject a larger `max_tokens`.
fn max_output_tokens(model: &str) -> u32 {
    if model.starts_with("claude-3-5") { 8_192 }
    else if model.starts_with("claude-3-") && !model.starts_with("claude-3-7") { 4_096 }
    else { MAX_OUTPUT_TOKENS }
}

/// Ollama answers from a small context unless told otherwise, silently cutting
/// long prompts: room for the prompt (about 3 characters a token) and an answer.
fn ollama_context(chars: usize) -> Option<u64> {
    const DEFAULT: u64 = 4_096;
    const MAX: u64 = 131_072;
    const ANSWER_ROOM: u64 = 2_048;
    let needed = chars as u64 / 3 + ANSWER_ROOM;
    (needed > DEFAULT).then(|| needed.next_power_of_two().min(MAX))
}
const MAX_MODEL_LEN: usize = 200;

fn known(protocol: Protocol, base: &str, id: &str, key_required: bool) -> Endpoint {
    Endpoint { protocol, base: base.into(), key_account: id.into(), key_required }
}

/// Only https, except plain http to this Mac (Ollama, LM Studio), so a key never travels in the clear.
pub fn check_custom_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim().trim_end_matches('/');
    let (scheme, rest) = trimmed.split_once("://").ok_or_else(|| tr("Enter a full address, starting with https://"))?;
    let host = rest.split(['/', '?', '#']).next().unwrap_or("");
    let host_only = if host.starts_with('[') { host.split(']').next().unwrap_or("").trim_start_matches('[') } else { host.split(':').next().unwrap_or("") };
    if host_only.is_empty() || rest.contains('@') || trimmed.chars().any(char::is_whitespace) {
        return Err(tr("That address isn’t valid"));
    }
    let local = matches!(host_only, "localhost" | "127.0.0.1" | "::1");
    match scheme.to_ascii_lowercase().as_str() {
        "https" => Ok(trimmed.to_string()),
        "http" if local => Ok(trimmed.to_string()),
        "http" => Err(tr("Use https:// (plain http is only allowed for this Mac)")),
        _ => Err(tr("Enter an https:// address")),
    }
}

pub fn resolve(config: &ProviderConfig) -> Result<Endpoint, String> {
    Ok(match config.provider.as_str() {
        "anthropic" => known(Protocol::Anthropic, "https://api.anthropic.com/v1", "anthropic", true),
        "openai" => known(Protocol::OpenAi, "https://api.openai.com/v1", "openai", true),
        "gemini" => known(Protocol::OpenAi, "https://generativelanguage.googleapis.com/v1beta/openai", "gemini", true),
        "openrouter" => known(Protocol::OpenAi, "https://openrouter.ai/api/v1", "openrouter", true),
        "ollama" => known(Protocol::Ollama, "http://localhost:11434", "ollama", false),
        "ollamacloud" => known(Protocol::Ollama, "https://ollama.com", "ollamacloud", true),
        "lmstudio" => known(Protocol::OpenAi, "http://localhost:1234/v1", "lmstudio", false),
        "custom" => {
            let base = check_custom_url(config.base_url.as_deref().unwrap_or(""))?;
            Endpoint { protocol: Protocol::OpenAi, key_account: format!("custom:{base}"), base, key_required: false }
        }
        other => return Err(trf("Unknown AI service “{service}”", &[("service", other)])),
    })
}

/// A cheap request that only succeeds with a valid key (none for services on this Mac).
pub fn key_check(endpoint: &Endpoint) -> Option<(&'static str, String)> {
    if !endpoint.key_required {
        return None;
    }
    Some(match endpoint.protocol {
        Protocol::Ollama => ("POST", format!("{}/api/me", endpoint.base)),
        Protocol::Anthropic => ("GET", format!("{}/models?limit=1", endpoint.base)),
        // OpenRouter lists models without a key; its key endpoint needs one.
        Protocol::OpenAi if endpoint.key_account == "openrouter" => ("GET", format!("{}/key", endpoint.base)),
        Protocol::OpenAi => ("GET", format!("{}/models", endpoint.base)),
    })
}

pub fn check_model(model: &str) -> Result<&str, String> {
    let model = model.trim();
    if model.is_empty() {
        return Err(tr("Choose a model in Settings ▸ AI"));
    }
    if model.len() > MAX_MODEL_LEN || model.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return Err(tr("That model name isn’t valid"));
    }
    Ok(model)
}

/// Model families that take `output_config.effort` (older ones reject it).
const EFFORT_PREFIXES: [&str; 7] = [
    "claude-opus-5", "claude-sonnet-5", "claude-haiku-5", "claude-fable-5",
    "claude-opus-4-6", "claude-opus-4-7", "claude-opus-4-8",
];

fn accepts_effort(model: &str) -> bool {
    EFFORT_PREFIXES.iter().any(|p| model.starts_with(p)) || model == "claude-sonnet-4-6"
}

pub fn uses_fallbacks(model: &str) -> bool {
    FALLBACK_MODELS.contains(&model)
}

/// Ollama's `think`: false, true, or a level name.
fn ollama_think(level: &str) -> Value {
    match level {
        "off" => json!(false),
        "on" => json!(true),
        other => json!(other),
    }
}

/// The JSON body of a streaming request. `thinking` is a level from
/// `models::LEVELS` chosen in Settings; `None` leaves the model's default.
pub fn request_body(protocol: Protocol, model: &str, system: &str, prompt: &str, thinking: Option<&str>) -> Value {
    let thinking = thinking.filter(|l| super::models::is_level(l));
    match protocol {
        Protocol::Anthropic => {
            let mut body = json!({
                "model": model,
                "max_tokens": max_output_tokens(model),
                "stream": true,
                "system": system,
                "messages": [{ "role": "user", "content": prompt }],
            });
            if let Some(effort) = thinking.filter(|l| accepts_effort(model) && *l != "off" && *l != "on") {
                body["output_config"] = json!({ "effort": effort });
            }
            if uses_fallbacks(model) {
                body["fallbacks"] = json!("default");
            }
            body
        }
        Protocol::OpenAi | Protocol::Ollama => {
            let mut body = json!({
                "model": model,
                "stream": true,
                "messages": [
                    { "role": "system", "content": system },
                    { "role": "user", "content": prompt },
                ],
            });
            if let (Protocol::Ollama, Some(level)) = (protocol, thinking) {
                body["think"] = ollama_think(level);
            }
            if let Some(num_ctx) = ollama_context(system.len() + prompt.len()).filter(|_| protocol == Protocol::Ollama) {
                body["options"] = json!({ "num_ctx": num_ctx });
            }
            body
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config(provider: &str, base: Option<&str>) -> ProviderConfig {
        ProviderConfig { provider: provider.into(), base_url: base.map(str::to_string), model: String::new() }
    }

    #[test]
    fn known_providers_resolve_to_their_endpoints() {
        let a = resolve(&config("anthropic", None)).unwrap();
        assert_eq!((a.protocol, a.base.as_str(), a.key_required), (Protocol::Anthropic, "https://api.anthropic.com/v1", true));
        assert!(!resolve(&config("ollama", None)).unwrap().key_required);
        assert!(resolve(&config("evil", None)).is_err());
    }

    #[test]
    fn custom_urls_must_be_https_unless_local_and_keys_follow_the_url() {
        assert_eq!(check_custom_url("https://api.example.com/v1/").unwrap(), "https://api.example.com/v1");
        assert!(check_custom_url("http://localhost:8080/v1").is_ok());
        assert!(check_custom_url("http://127.0.0.1:1234/v1").is_ok());
        assert!(check_custom_url("http://[::1]:1234/v1").is_ok());
        assert!(check_custom_url("http://example.com/v1").is_err());
        assert!(check_custom_url("http://localhost.evil.com/v1").is_err());
        assert!(check_custom_url("https://user@example.com").is_err());
        assert!(check_custom_url("file:///etc/passwd").is_err());
        assert!(check_custom_url("example.com").is_err());
        let one = resolve(&config("custom", Some("https://a.example/v1"))).unwrap();
        let two = resolve(&config("custom", Some("https://b.example/v1"))).unwrap();
        assert_ne!(one.key_account, two.key_account);
    }

    #[test]
    fn anthropic_body_streams_sets_effort_and_fallbacks_only_where_supported() {
        let body = request_body(Protocol::Anthropic, "claude-opus-5-5", "sys", "hi", Some("medium"));
        assert_eq!(body["stream"], true);
        assert_eq!(body["system"], "sys");
        assert_eq!(body["messages"][0]["content"], "hi");
        assert_eq!(body["fallbacks"], "default");
        assert_eq!(body["output_config"]["effort"], "medium");
        assert!(body.get("temperature").is_none());
        let haiku = request_body(Protocol::Anthropic, "claude-haiku-5-5", "sys", "hi", None);
        assert!(haiku.get("fallbacks").is_none());
        assert!(haiku.get("output_config").is_none(), "no level chosen: the model's default");
        let old = request_body(Protocol::Anthropic, "claude-sonnet-4-5", "sys", "hi", Some("high"));
        assert!(old.get("output_config").is_none());
        let max = request_body(Protocol::Anthropic, "claude-opus-5-5", "sys", "hi", Some("max"));
        assert_eq!(max["output_config"]["effort"], "max");
        let junk = request_body(Protocol::Anthropic, "claude-opus-5-5", "sys", "hi", Some("turbo"));
        assert!(junk.get("output_config").is_none());
    }

    #[test]
    fn openai_body_puts_the_system_prompt_first() {
        let body = request_body(Protocol::OpenAi, "m", "sys", "hi", Some("high"));
        assert!(body.get("think").is_none(), "OpenAI-compatible services get no thinking parameter");
        assert_eq!(body["messages"][0]["role"], "system");
        assert_eq!(body["messages"][1]["content"], "hi");
        assert_eq!(body["stream"], true);
    }

    #[test]
    fn ollama_body_carries_think_as_the_service_expects() {
        assert_eq!(request_body(Protocol::Ollama, "kimi-k3", "s", "p", Some("off"))["think"], json!(false));
        assert_eq!(request_body(Protocol::Ollama, "qwen", "s", "p", Some("on"))["think"], json!(true));
        assert_eq!(request_body(Protocol::Ollama, "gpt-oss:120b", "s", "p", Some("low"))["think"], json!("low"));
        assert!(request_body(Protocol::Ollama, "m", "s", "p", None).get("think").is_none());
        let cloud = resolve(&config("ollamacloud", None)).unwrap();
        assert_eq!((cloud.protocol, cloud.base.as_str(), cloud.key_required), (Protocol::Ollama, "https://ollama.com", true));
    }

    #[test]
    fn keys_are_checked_where_the_service_requires_them() {
        let check = |p: &str| key_check(&resolve(&config(p, None)).unwrap());
        assert_eq!(check("ollamacloud"), Some(("POST", "https://ollama.com/api/me".into())));
        assert_eq!(check("anthropic"), Some(("GET", "https://api.anthropic.com/v1/models?limit=1".into())));
        assert_eq!(check("openrouter"), Some(("GET", "https://openrouter.ai/api/v1/key".into())));
        assert_eq!(check("openai"), Some(("GET", "https://api.openai.com/v1/models".into())));
        assert_eq!(check("ollama"), None);
    }

    #[test]
    fn older_claude_models_get_the_output_limit_they_accept() {
        assert_eq!(request_body(Protocol::Anthropic, "claude-3-haiku-20240307", "s", "p", None)["max_tokens"], 4096);
        assert_eq!(request_body(Protocol::Anthropic, "claude-3-5-sonnet-latest", "s", "p", None)["max_tokens"], 8192);
        assert_eq!(request_body(Protocol::Anthropic, "claude-opus-5-5", "s", "p", None)["max_tokens"], 64000);
    }

    #[test]
    fn long_ollama_prompts_get_enough_context() {
        assert!(request_body(Protocol::Ollama, "m", "s", "short", None).get("options").is_none());
        let long = "word ".repeat(20_000);
        let ctx = request_body(Protocol::Ollama, "m", "s", &long, None)["options"]["num_ctx"].as_u64().unwrap();
        assert!(ctx >= 100_000 / 3 && ctx.is_power_of_two() && ctx <= 131_072, "{ctx}");
    }

    #[test]
    fn model_names_are_checked() {
        assert!(check_model(" ").is_err());
        assert!(check_model("bad model").is_err());
        assert_eq!(check_model(" gpt-x ").unwrap(), "gpt-x");
    }

}

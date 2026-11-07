//! Which AI services Margin can talk to, where they live, and how a request
//! to each is shaped. Anthropic uses its own Messages API; every other service
//! here speaks the OpenAI-compatible chat completions API.

use crate::i18n::{tr, trf};
use serde::Deserialize;
use serde_json::{json, Value};

/// The two wire formats.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Protocol {
    Anthropic,
    OpenAi,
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
        "ollama" => known(Protocol::OpenAi, "http://localhost:11434/v1", "ollama", false),
        "lmstudio" => known(Protocol::OpenAi, "http://localhost:1234/v1", "lmstudio", false),
        "custom" => {
            let base = check_custom_url(config.base_url.as_deref().unwrap_or(""))?;
            Endpoint { protocol: Protocol::OpenAi, key_account: format!("custom:{base}"), base, key_required: false }
        }
        other => return Err(trf("Unknown AI service “{service}”", &[("service", other)])),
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

/// The JSON body of a streaming request.
pub fn request_body(protocol: Protocol, model: &str, system: &str, prompt: &str) -> Value {
    match protocol {
        Protocol::Anthropic => {
            let mut body = json!({
                "model": model,
                "max_tokens": MAX_OUTPUT_TOKENS,
                "stream": true,
                "system": system,
                "messages": [{ "role": "user", "content": prompt }],
            });
            if accepts_effort(model) {
                // Editing text needs little deliberation; set it explicitly (defaults differ by model).
                body["output_config"] = json!({ "effort": "medium" });
            }
            if uses_fallbacks(model) {
                body["fallbacks"] = json!("default");
            }
            body
        }
        Protocol::OpenAi => json!({
            "model": model,
            "stream": true,
            "messages": [
                { "role": "system", "content": system },
                { "role": "user", "content": prompt },
            ],
        }),
    }
}

/// Most models listed; services list a few hundred at most.
const MAX_MODELS: usize = 1_000;

/// Model ids from a `/models` listing (both protocols return `{ "data": [{ "id": … }] }`).
pub fn model_ids(listing: &Value) -> Vec<String> {
    let mut ids: Vec<String> = listing["data"]
        .as_array()
        .map(|items| {
            items.iter()
                .filter_map(|m| m["id"].as_str())
                .filter(|id| check_model(id).is_ok())
                .take(MAX_MODELS)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default();
    ids.sort();
    ids.dedup();
    ids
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
        let body = request_body(Protocol::Anthropic, "claude-opus-5-5", "sys", "hi");
        assert_eq!(body["stream"], true);
        assert_eq!(body["system"], "sys");
        assert_eq!(body["messages"][0]["content"], "hi");
        assert_eq!(body["fallbacks"], "default");
        assert_eq!(body["output_config"]["effort"], "medium");
        assert!(body.get("temperature").is_none());
        let haiku = request_body(Protocol::Anthropic, "claude-haiku-5-5", "sys", "hi");
        assert!(haiku.get("fallbacks").is_none());
        let old = request_body(Protocol::Anthropic, "claude-sonnet-4-5", "sys", "hi");
        assert!(old.get("output_config").is_none());
    }

    #[test]
    fn openai_body_puts_the_system_prompt_first() {
        let body = request_body(Protocol::OpenAi, "m", "sys", "hi");
        assert_eq!(body["messages"][0]["role"], "system");
        assert_eq!(body["messages"][1]["content"], "hi");
        assert_eq!(body["stream"], true);
    }

    #[test]
    fn model_names_are_checked() {
        assert!(check_model(" ").is_err());
        assert!(check_model("bad model").is_err());
        assert_eq!(check_model(" gpt-x ").unwrap(), "gpt-x");
    }

    #[test]
    fn model_listings_become_sorted_ids() {
        let listing = json!({ "data": [{ "id": "b" }, { "id": "a" }, { "id": "a" }, { "nope": 1 }] });
        assert_eq!(model_ids(&listing), vec!["a", "b"]);
        assert!(model_ids(&json!({})).is_empty());
        let long = "m".repeat(500);
        assert!(model_ids(&json!({ "data": [{ "id": long }, { "id": "bad id" }] })).is_empty());
        let many: Vec<Value> = (0..5000).map(|i| json!({ "id": format!("m{i}") })).collect();
        assert_eq!(model_ids(&json!({ "data": many })).len(), 1000);
    }
}

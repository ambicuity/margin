//! What a service offers: its models (newest first, so the default is the
//! latest) and how much each model can think. Anthropic's Models API reports
//! the effort levels a model supports; Ollama's /api/show reports a model's
//! thinking values and its default. Other OpenAI-compatible services don't say,
//! so their models think however they do by default.

use serde::Serialize;
use serde_json::Value;

use super::providers::{check_model, Protocol};

/// Every thinking level Margin knows, in order: off, on (no levels), then effort.
pub const LEVELS: [&str; 7] = ["off", "on", "low", "medium", "high", "xhigh", "max"];
const ANTHROPIC_EFFORTS: [&str; 5] = ["low", "medium", "high", "xhigh", "max"];
/// Anthropic models whose effort default is `medium` (the rest default to `high`).
const MEDIUM_DEFAULT: [&str; 2] = ["claude-opus-5-5", "claude-haiku-5-5"];
/// Most models listed; services list a few hundred at most.
const MAX_MODELS: usize = 1_000;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ThinkingLevels {
    /// From `LEVELS`, in the order the service lists them.
    pub values: Vec<String>,
    pub default: String,
}

pub fn is_level(level: &str) -> bool {
    LEVELS.contains(&level)
}

fn timestamp(m: &Value) -> String {
    // Unix seconds (`created`) or RFC 3339 (`created_at`, `modified_at`); both sort as text
    // once numbers are padded, and only order within one service matters.
    match (&m["created"], m["created_at"].as_str().or_else(|| m["modified_at"].as_str())) {
        (Value::Number(n), _) => format!("{:020}", n.as_u64().unwrap_or(0)),
        (_, Some(s)) => s.to_string(),
        _ => String::new(),
    }
}

/// Ids of models that embed, transcribe, speak, draw or moderate rather than write.
const NOT_WRITERS: [&str; 9] = ["embed", "whisper", "tts", "dall-e", "moderation", "image", "transcribe", "audio", "realtime"];

/// Whether a listed model can write text (Ollama says so; others are judged by name).
fn can_write(protocol: Protocol, model: &Value) -> bool {
    if let (Protocol::Ollama, Some(caps)) = (protocol, model["capabilities"].as_array()) {
        return caps.iter().any(|c| c == "completion");
    }
    let id = model["id"].as_str().or_else(|| model["model"].as_str()).unwrap_or("").to_ascii_lowercase();
    !NOT_WRITERS.iter().any(|w| id.contains(w))
}

/// Model ids from a listing, newest first (alphabetical when a service gives no dates).
pub fn model_list(protocol: Protocol, listing: &Value) -> Vec<String> {
    let items = match protocol {
        Protocol::Ollama => listing["models"].as_array(),
        _ => listing["data"].as_array(),
    };
    let id_of = |m: &Value| -> Option<String> {
        if !can_write(protocol, m) {
            return None;
        }
        let id = if protocol == Protocol::Ollama { m["model"].as_str().or_else(|| m["name"].as_str()) } else { m["id"].as_str() };
        id.filter(|id| check_model(id).is_ok()).map(str::to_string)
    };
    let mut models: Vec<(String, String)> = items
        .map(|items| items.iter().filter_map(|m| id_of(m).map(|id| (timestamp(m), id))).take(MAX_MODELS).collect())
        .unwrap_or_default();
    models.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
    let mut ids: Vec<String> = Vec::with_capacity(models.len());
    for (_, id) in models {
        if !ids.contains(&id) {
            ids.push(id);
        }
    }
    ids
}

/// An Anthropic model object's supported effort levels and its default.
pub fn anthropic_levels(model: &Value) -> Option<ThinkingLevels> {
    let effort = &model["capabilities"]["effort"];
    if effort["supported"] != true {
        return None;
    }
    let values: Vec<String> = ANTHROPIC_EFFORTS.iter().filter(|l| effort[**l]["supported"] == true).map(|l| l.to_string()).collect();
    let id = model["id"].as_str().unwrap_or("");
    let wanted = if MEDIUM_DEFAULT.contains(&id) { "medium" } else { "high" };
    let default = if values.iter().any(|v| v == wanted) { wanted.to_string() } else { values.first()?.clone() };
    Some(ThinkingLevels { values, default })
}

fn ollama_value(v: &Value) -> Option<String> {
    match v {
        Value::Bool(false) => Some("off".into()),
        Value::Bool(true) => Some("on".into()),
        Value::String(s) if is_level(s) && s != "off" && s != "on" => Some(s.clone()),
        _ => None,
    }
}

/// An Ollama /api/show answer's thinking values and default; a thinking model
/// without levels can be switched on or off.
pub fn ollama_levels(show: &Value) -> Option<ThinkingLevels> {
    if let Some(values) = show["thinking"]["values"].as_array() {
        let values: Vec<String> = values.iter().filter_map(ollama_value).collect();
        if !values.is_empty() {
            let default = ollama_value(&show["thinking"]["default"]).filter(|d| values.contains(d)).unwrap_or_else(|| values[values.len() - 1].clone());
            return Some(ThinkingLevels { values, default });
        }
    }
    let thinks = show["capabilities"].as_array().is_some_and(|c| c.iter().any(|v| v == "thinking"));
    thinks.then(|| ThinkingLevels { values: vec!["off".into(), "on".into()], default: "on".into() })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn ollama_tags_list_newest_first() {
        let tags = json!({ "models": [
            { "name": "old", "model": "old", "modified_at": "2026-01-01T00:00:00Z" },
            { "name": "new", "model": "new", "modified_at": "2026-10-15T09:00:00Z" },
            { "name": "bad name", "model": "bad name", "modified_at": "2026-12-01T00:00:00Z" },
        ]});
        assert_eq!(model_list(Protocol::Ollama, &tags), vec!["new", "old"]);
    }

    #[test]
    fn openai_style_lists_use_created_seconds_and_fall_back_to_names() {
        let v1 = json!({ "data": [{ "id": "a", "created": 100 }, { "id": "b", "created": 2000 }, { "id": "a", "created": 100 }] });
        assert_eq!(model_list(Protocol::OpenAi, &v1), vec!["b", "a"]);
        let undated = json!({ "data": [{ "id": "zeta" }, { "id": "alpha" }] });
        assert_eq!(model_list(Protocol::OpenAi, &undated), vec!["alpha", "zeta"]);
        let many: Vec<Value> = (0..5000).map(|i| json!({ "id": format!("m{i}") })).collect();
        assert_eq!(model_list(Protocol::OpenAi, &json!({ "data": many })).len(), 1000);
    }

    #[test]
    fn models_that_cannot_write_are_left_out() {
        let openai = json!({ "data": [
            { "id": "text-embedding-3-large", "created": 9 }, { "id": "whisper-1", "created": 8 },
            { "id": "tts-1-hd", "created": 7 }, { "id": "dall-e-3", "created": 6 }, { "id": "omni-moderation-latest", "created": 5 },
            { "id": "gpt-image-1", "created": 4 }, { "id": "gpt-x", "created": 3 } ] });
        assert_eq!(model_list(Protocol::OpenAi, &openai), vec!["gpt-x"]);
        let ollama = json!({ "models": [
            { "model": "nomic-embed-text", "modified_at": "2026-11-01T00:00:00Z", "capabilities": ["embedding"] },
            { "model": "llama", "modified_at": "2026-10-01T00:00:00Z", "capabilities": ["completion"] },
            { "model": "old-no-caps", "modified_at": "2026-09-01T00:00:00Z" } ] });
        assert_eq!(model_list(Protocol::Ollama, &ollama), vec!["llama", "old-no-caps"]);
    }

    #[test]
    fn anthropic_efforts_and_defaults() {
        let opus = json!({ "id": "claude-opus-5-5", "capabilities": { "effort": {
            "supported": true, "low": { "supported": true }, "medium": { "supported": true },
            "high": { "supported": true }, "xhigh": { "supported": true }, "max": { "supported": true } } } });
        assert_eq!(anthropic_levels(&opus), Some(ThinkingLevels {
            values: vec!["low".into(), "medium".into(), "high".into(), "xhigh".into(), "max".into()], default: "medium".into() }));
        let sonnet = json!({ "id": "claude-sonnet-5-5", "capabilities": { "effort": {
            "supported": true, "low": { "supported": true }, "high": { "supported": true }, "max": { "supported": false } } } });
        assert_eq!(anthropic_levels(&sonnet).unwrap(), ThinkingLevels { values: vec!["low".into(), "high".into()], default: "high".into() });
        let old = json!({ "id": "claude-haiku-4-5", "capabilities": { "effort": { "supported": false } } });
        assert_eq!(anthropic_levels(&old), None);
    }

    #[test]
    fn ollama_values_and_defaults_as_the_service_reports_them() {
        let gpt_oss = json!({ "thinking": { "values": ["low", "medium", "high"], "default": "medium" }, "capabilities": ["thinking"] });
        assert_eq!(ollama_levels(&gpt_oss).unwrap(), ThinkingLevels { values: vec!["low".into(), "medium".into(), "high".into()], default: "medium".into() });
        let kimi = json!({ "thinking": { "values": [false, "low", "high", "max"], "default": "max" } });
        assert_eq!(ollama_levels(&kimi).unwrap().values, vec!["off", "low", "high", "max"]);
        assert_eq!(ollama_levels(&kimi).unwrap().default, "max");
        let plain = json!({ "capabilities": ["completion", "thinking"] });
        assert_eq!(ollama_levels(&plain).unwrap(), ThinkingLevels { values: vec!["off".into(), "on".into()], default: "on".into() });
        assert_eq!(ollama_levels(&json!({ "capabilities": ["completion"] })), None);
        let odd = json!({ "thinking": { "values": ["turbo", 7], "default": "turbo" }, "capabilities": ["completion"] });
        assert_eq!(ollama_levels(&odd), None);
    }
}

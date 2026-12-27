//! Models › Profiles & providers: the provider list plus a rich add-provider
//! popover (protocol, presets, key reveal, protocol detection, model fetch and
//! a minimal connection test). Everything is stored in the agent's models.json
//! and auth.json, exactly like `/login`.

use std::time::Duration;

use gpui_kit::assets::IconName;
use gpui_kit::component::input::Input;
use gpui_kit::component::ActiveTheme as _;
use gpui_kit::component::popover::Popover;
use gpui_kit::component::spinner::Spinner;
use gpui_kit::component::{Icon, Sizable as _, h_flex, v_flex};
use gpui_kit::prelude::FluentBuilder as _;
use gpui_kit::*;

use super::layout::{actions, field, or_dash, row, section, stacked};
use super::snapshot::Snapshot;
use super::{SettingsEvent, SettingsView};
use crate::shared::button::ActionButton;
use crate::shared::{language, ui};

pub(crate) const PROTOCOLS: [(&str, &str); 4] = [
    ("openai-completions", "providers.protocol.openai_completions"),
    ("openai-responses", "providers.protocol.openai_responses"),
    ("anthropic-messages", "providers.protocol.anthropic"),
    ("google-generative-ai", "providers.protocol.gemini"),
];

pub(crate) const PRESETS: [(&str, &str, &str, &str); 5] = [
    (
        "openai",
        "https://api.openai.com/v1",
        "openai-completions",
        "gpt-5, gpt-5-mini",
    ),
    (
        "deepseek",
        "https://api.deepseek.com/v1",
        "openai-completions",
        "deepseek-chat, deepseek-reasoner",
    ),
    (
        "openrouter",
        "https://openrouter.ai/api/v1",
        "openai-completions",
        "openai/gpt-4o, anthropic/claude-sonnet-4",
    ),
    (
        "anthropic",
        "https://api.anthropic.com/v1",
        "anthropic-messages",
        "claude-sonnet-4, claude-opus-4",
    ),
    (
        "gemini",
        "https://generativelanguage.googleapis.com/v1beta",
        "google-generative-ai",
        "gemini-2.5-pro, gemini-2.5-flash",
    ),
];

pub(crate) fn protocol_label(cx: &App, api: &str) -> String {
    let key = PROTOCOLS
        .iter()
        .find(|(id, _)| *id == api)
        .map(|(_, key)| *key)
        .unwrap_or("providers.protocol.openai_completions");
    language::text(cx, key)
}

pub(crate) fn trim_base(url: &str) -> String {
    url.trim().trim_end_matches('/').to_string()
}

fn brief(text: &str) -> String {
    let text = text.trim();
    if text.chars().count() <= 240 {
        text.to_string()
    } else {
        format!("{}…", text.chars().take(240).collect::<String>())
    }
}

/// Save errors from provider validation, shown in the interface language.
pub(crate) fn provider_error_text(cx: &App, err: &str) -> String {
    let key = match err {
        "provider name is required" => Some("providers.error.name_required"),
        "base URL is required" => Some("providers.error.base_url_required"),
        "at least one model id is required" => Some("providers.error.models_required"),
        "icon file not found" => Some("providers.error.icon_missing"),
        "icon must be png, jpg, webp or svg" => Some("providers.error.icon_type"),
        "provider not found" => Some("providers.error.not_found"),
        _ => None,
    };
    match key {
        Some(key) => language::text(cx, key),
        None => err.to_string(),
    }
}

fn http_agent() -> ureq::Agent {
    crate::shared::http::config()
        .http_status_as_error(false)
        .timeout_global(Some(Duration::from_secs(25)))
        .build()
        .into()
}

fn parse_model_ids(value: &serde_json::Value) -> Vec<String> {
    let mut ids = Vec::new();
    if let Some(items) = value["data"].as_array() {
        for item in items {
            if let Some(id) = item["id"].as_str().filter(|s| !s.is_empty()) {
                ids.push(id.to_string());
            }
        }
    }
    if let Some(items) = value["models"].as_array() {
        for item in items {
            let raw = item["name"]
                .as_str()
                .or_else(|| item["id"].as_str())
                .unwrap_or_default();
            let id = raw.strip_prefix("models/").unwrap_or(raw);
            if !id.is_empty() {
                ids.push(id.to_string());
            }
        }
    }
    ids.sort();
    ids.dedup();
    ids
}

pub(crate) fn parse_headers(text: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    for part in text.split([';', '\n']) {
        let Some((key, value)) = part.split_once(':') else { continue };
        let key = key.trim();
        let value = value.trim();
        if !key.is_empty() && !value.is_empty() {
            out.push((key.to_string(), value.to_string()));
        }
    }
    out
}

pub(crate) fn parse_endpoints(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    for part in text.split([',', '\n']) {
        let url = trim_base(part);
        if !url.is_empty() && !out.contains(&url) {
            out.push(url);
        }
    }
    out
}

fn candidate_bases(base: &str, endpoints: &[String]) -> Vec<String> {
    let mut out = Vec::new();
    let base = trim_base(base);
    if !base.is_empty() {
        out.push(base);
    }
    for endpoint in endpoints.iter().take(6) {
        let url = trim_base(endpoint);
        if !url.is_empty() && !out.contains(&url) {
            out.push(url);
        }
    }
    out
}

fn fetch_models(api: &str, base: &str, key: &str, headers: &[(String, String)]) -> Result<Vec<String>, String> {
    let base = trim_base(base);
    let mut url = format!("{base}/models");
    match api {
        "google-generative-ai" => {
            if !key.trim().is_empty() {
                url.push_str("?key=");
                url.push_str(key.trim());
            }
        }
        _ => {}
    }
    let mut request = http_agent()
        .get(&url)
        .header("Accept", "application/json");
    for (name, value) in headers {
        request = request.header(name.as_str(), value.as_str());
    }
    match api {
        "anthropic-messages" => {
            if !key.trim().is_empty() {
                request = request.header("x-api-key", key.trim());
            }
            request = request.header("anthropic-version", "2023-06-01");
        }
        "google-generative-ai" => {}
        _ => {
            if !key.trim().is_empty() {
                request = request.header("Authorization", format!("Bearer {}", key.trim()));
            }
        }
    }
    let mut response = request.call().map_err(|error| error.to_string())?;
    let status = response.status().as_u16();
    let body = response.body_mut().read_to_string().unwrap_or_default();
    if !(200..300).contains(&status) {
        return Err(format!("HTTP {status}: {}", brief(&body)));
    }
    let value: serde_json::Value = serde_json::from_str(&body)
        .map_err(|_| format!("not JSON: {}", brief(&body)))?;
    let ids = parse_model_ids(&value);
    if ids.is_empty() {
        return Err(format!("no models in response: {}", brief(&body)));
    }
    Ok(ids)
}

pub(crate) fn fetch_models_any(
    api: &str,
    base: &str,
    key: &str,
    headers: &[(String, String)],
    endpoints: &[String],
) -> Result<(String, Vec<String>), String> {
    let mut last = String::new();
    for candidate in candidate_bases(base, endpoints) {
        match fetch_models(api, &candidate, key, headers) {
            Ok(ids) => return Ok((candidate, ids)),
            Err(err) => last = format!("{candidate}: {err}"),
        }
    }
    Err(last)
}

pub(crate) fn detect_protocol(
    base: &str,
    key: &str,
    headers: &[(String, String)],
    endpoints: &[String],
) -> Result<(String, String, Vec<String>), String> {
    let mut last = String::new();
    for candidate in candidate_bases(base, endpoints) {
        for (api, _) in PROTOCOLS {
            match fetch_models(api, &candidate, key, headers) {
                Ok(ids) => return Ok((api.to_string(), candidate, ids)),
                Err(err) => last = format!("{api}: {err}"),
            }
        }
    }
    Err(last)
}

/// Every protocol that answers on this base URL, one entry per protocol, so a
/// gateway that speaks several (e.g. OpenAI and Anthropic compatible) can be
/// picked by hand instead of taking whichever answered first.
pub(crate) fn detect_protocol_all(
    base: &str,
    key: &str,
    headers: &[(String, String)],
    endpoints: &[String],
) -> Vec<(String, String, Vec<String>)> {
    let mut found: Vec<(String, String, Vec<String>)> = Vec::new();
    for candidate in candidate_bases(base, endpoints) {
        for (api, _) in PROTOCOLS {
            if found.iter().any(|(seen, _, _)| seen == api) {
                continue;
            }
            if let Ok(ids) = fetch_models(api, &candidate, key, headers) {
                found.push((api.to_string(), candidate.clone(), ids));
            }
        }
    }
    found
}

fn test_model(
    api: &str,
    base: &str,
    key: &str,
    headers: &[(String, String)],
    model: &str,
) -> Result<String, String> {
    let base = trim_base(base);
    let agent = http_agent();
    let (url, body) = match api {
        "openai-completions" => (
            format!("{base}/chat/completions"),
            serde_json::json!({
                "model": model,
                "messages": [{"role": "user", "content": "ping"}],
                "max_tokens": 1,
                "stream": false,
            }),
        ),
        "openai-responses" => (
            format!("{base}/responses"),
            serde_json::json!({
                "model": model,
                "input": "ping",
                "max_output_tokens": 16,
            }),
        ),
        "anthropic-messages" => (
            format!("{base}/messages"),
            serde_json::json!({
                "model": model,
                "max_tokens": 1,
                "messages": [{"role": "user", "content": "ping"}],
            }),
        ),
        "google-generative-ai" => {
            let id = model.strip_prefix("models/").unwrap_or(model);
            let mut url = format!("{base}/models/{id}:generateContent");
            if !key.trim().is_empty() {
                url.push_str("?key=");
                url.push_str(key.trim());
            }
            (
                url,
                serde_json::json!({
                    "contents": [{"parts": [{"text": "ping"}]}],
                }),
            )
        }
        _ => return Err(format!("unsupported protocol {api}")),
    };
    let mut request = agent
        .post(&url)
        .header("Content-Type", "application/json")
        .header("Accept", "application/json");
    for (name, value) in headers {
        request = request.header(name.as_str(), value.as_str());
    }
    match api {
        "anthropic-messages" => {
            if !key.trim().is_empty() {
                request = request.header("x-api-key", key.trim());
            }
            request = request.header("anthropic-version", "2023-06-01");
        }
        "google-generative-ai" => {}
        _ => {
            if !key.trim().is_empty() {
                request = request.header("Authorization", format!("Bearer {}", key.trim()));
            }
        }
    }
    let mut response = request
        .send(body.to_string())
        .map_err(|error| error.to_string())?;
    let status = response.status().as_u16();
    let text = response.body_mut().read_to_string().unwrap_or_default();
    if (200..300).contains(&status) {
        Ok(model.to_string())
    } else {
        Err(format!("HTTP {status}: {}", brief(&text)))
    }
}

pub(crate) fn test_model_any(
    api: &str,
    base: &str,
    key: &str,
    headers: &[(String, String)],
    endpoints: &[String],
    model: &str,
) -> Result<(String, String), String> {
    let mut last = String::new();
    for candidate in candidate_bases(base, endpoints) {
        match test_model(api, &candidate, key, headers, model) {
            Ok(model) => return Ok((candidate, model)),
            Err(err) => last = format!("{candidate}: {err}"),
        }
    }
    Err(last)
}

fn test_all_models(
    api: &str,
    base: &str,
    key: &str,
    headers: &[(String, String)],
    endpoints: &[String],
    models: &[String],
) -> Vec<(String, Result<String, String>)> {
    let mut working_base = trim_base(base);
    let mut out = Vec::new();
    for model in models.iter().take(32) {
        let mut result = test_model(api, &working_base, key, headers, model);
        if result.is_err() {
            for candidate in candidate_bases(base, endpoints) {
                if candidate == working_base {
                    continue;
                }
                if let Ok(ok) = test_model(api, &candidate, key, headers, model) {
                    working_base = candidate;
                    result = Ok(ok);
                    break;
                }
            }
        }
        out.push((model.clone(), result));
    }
    out
}

fn provider_rows_ext(agent: &std::path::Path) -> Vec<(String, String, String, usize, Option<String>)> {
    let Ok(text) = std::fs::read_to_string(agent.join("models.json")) else {
        return Vec::new();
    };
    let Ok(value) = serde_json::from_str::<serde_json::Value>(&text) else {
        return Vec::new();
    };
    let mut rows: Vec<(String, String, String, usize, Option<String>)> = value["providers"]
        .as_object()
        .into_iter()
        .flatten()
        .map(|(name, config)| {
            (
                name.clone(),
                config["baseUrl"].as_str().unwrap_or_default().to_string(),
                config["api"].as_str().unwrap_or_default().to_string(),
                config["models"].as_array().map_or(0, |m| m.len()),
                config["icon"].as_str().filter(|s| !s.is_empty()).map(str::to_string),
            )
        })
        .collect();
    rows.sort_by(|a, b| a.0.cmp(&b.0));
    rows
}

/// One model's manual parameters from the overrides text.
#[derive(Default, Clone)]
struct ModelOverride {
    context_window: Option<u64>,
    max_tokens: Option<u64>,
    reasoning: Option<bool>,
    image: Option<bool>,
}

fn parse_bool(text: &str) -> Option<bool> {
    match text.trim().to_ascii_lowercase().as_str() {
        "1" | "true" | "yes" | "y" | "on" | "是" => Some(true),
        "0" | "false" | "no" | "n" | "off" | "否" => Some(false),
        _ => None,
    }
}

/// Per-model overrides, one model per line:
/// `modelId, ctx=128000, max=16384, reasoning=y, image=n` (keys are
/// case-insensitive; commas or a pipe separate; unknown parts are ignored).
fn parse_model_overrides(text: &str) -> std::collections::HashMap<String, ModelOverride> {
    let mut out: std::collections::HashMap<String, ModelOverride> = std::collections::HashMap::new();
    for line in text.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let parts: Vec<&str> = line
            .split([',', '|'])
            .map(str::trim)
            .filter(|part| !part.is_empty())
            .collect();
        let Some((id, rest)) = parts.split_first() else { continue };
        let item = out.entry(id.to_string()).or_default();
        for part in rest {
            let Some((key, value)) = part.split_once(['=', ':']) else { continue };
            let key = key.trim().to_ascii_lowercase();
            let value = value.trim();
            match key.as_str() {
                "ctx" | "context" | "contextwindow" | "context_window" => {
                    item.context_window = value.parse().ok().filter(|n| *n > 0);
                }
                "max" | "maxtokens" | "max_tokens" | "maxoutput" => {
                    item.max_tokens = value.parse().ok().filter(|n| *n > 0);
                }
                "reasoning" | "reason" | "thinking" => item.reasoning = parse_bool(value),
                "image" | "images" | "vision" | "input" => {
                    item.image = match value.to_ascii_lowercase().as_str() {
                        "text" => Some(false),
                        _ => parse_bool(value),
                    };
                }
                _ => {}
            }
        }
    }
    out
}

/// A conservative guess whether a model reasons: only when neither the saved
/// entry nor an override says so. Plain chat models stay non-reasoning.
fn reasoning_by_name(id: &str) -> bool {
    let id = id.to_ascii_lowercase();
    let tail = id.rsplit('/').next().unwrap_or(&id);
    tail.contains("reason")
        || tail.contains("thinking")
        || tail.starts_with("o1")
        || tail.starts_with("o3")
        || tail.starts_with("o4")
}

/// The saved provider, read back into the form to edit it in place.
pub(crate) struct ProviderDraft {
    pub api: String,
    pub base_url: String,
    pub api_key: String,
    pub models: String,
    pub icon: Option<String>,
    pub context_window: String,
    pub max_tokens: String,
    pub headers: String,
    pub endpoints: String,
    pub overrides: String,
}

fn read_json_object(path: &std::path::Path) -> serde_json::Map<String, serde_json::Value> {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|v| v.as_object().cloned())
        .unwrap_or_default()
}

fn model_overrides_text(entry: &serde_json::Value, ids: &[String]) -> String {
    let mut out = Vec::new();
    for id in ids {
        let Some(model) = entry["models"]
            .as_array()
            .and_then(|items| items.iter().find(|m| m["id"].as_str() == Some(id.as_str())))
        else {
            continue;
        };
        let ctx = model["contextWindow"].as_u64().unwrap_or(0);
        let max = model["maxTokens"].as_u64().unwrap_or(0);
        let reasoning = model["reasoning"].as_bool();
        let image = model["input"]
            .as_array()
            .map_or(true, |parts| parts.iter().any(|p| p.as_str() == Some("image")));
        let mut line = format!("{id}, ctx={ctx}, max={max}");
        if let Some(reasoning) = reasoning {
            line.push_str(if reasoning { ", reasoning=y" } else { ", reasoning=n" });
        }
        line.push_str(if image { ", image=y" } else { ", image=n" });
        out.push(line);
    }
    out.join("\n")
}

pub(crate) fn load_provider_entry(agent: &std::path::Path, name: &str) -> Option<ProviderDraft> {
    let models_json = read_json_object(&agent.join("models.json"));
    let entry = models_json.get("providers")?.get(name)?;
    let ids: Vec<String> = entry["models"]
        .as_array()
        .map(|items| items.iter().filter_map(|m| m["id"].as_str().map(str::to_string)).collect())
        .unwrap_or_default();
    let api_key = read_json_object(&agent.join("auth.json"))
        .get(name)
        .and_then(|v| v["key"].as_str().map(str::to_string))
        .or_else(|| entry["apiKey"].as_str().map(str::to_string))
        .unwrap_or_default();
    let headers = entry["headers"]
        .as_object()
        .map(|map| {
            map.iter()
                .map(|(key, value)| format!("{key}: {}", value.as_str().unwrap_or_default()))
                .collect::<Vec<_>>()
                .join("; ")
        })
        .unwrap_or_default();
    let endpoints = entry["endpoints"]
        .as_array()
        .map(|items| {
            items
                .iter()
                .filter_map(|v| v.as_str().map(str::to_string))
                .collect::<Vec<_>>()
                .join(", ")
        })
        .unwrap_or_default();
    let first = entry["models"].as_array().and_then(|items| items.first());
    let ctx = first.and_then(|m| m["contextWindow"].as_u64()).unwrap_or(0);
    let max = first.and_then(|m| m["maxTokens"].as_u64()).unwrap_or(0);
    Some(ProviderDraft {
        api: entry["api"].as_str().unwrap_or("openai-completions").to_string(),
        base_url: entry["baseUrl"].as_str().unwrap_or_default().to_string(),
        api_key,
        models: ids.join(", "),
        icon: entry["icon"].as_str().filter(|s| !s.is_empty()).map(str::to_string),
        context_window: if ctx > 0 { ctx.to_string() } else { String::new() },
        max_tokens: if max > 0 { max.to_string() } else { String::new() },
        headers,
        endpoints,
        overrides: model_overrides_text(entry, &ids),
    })
}

/// Removes a custom provider from models.json (and its key from auth.json).
pub(crate) fn delete_provider_entry(agent: &std::path::Path, name: &str) -> Result<(), String> {
    let write_object = |path: &std::path::Path,
                        object: serde_json::Map<String, serde_json::Value>|
     -> Result<(), String> {
        let text = serde_json::to_string_pretty(&serde_json::Value::Object(object))
            .map_err(|e| e.to_string())?;
        std::fs::write(path, text + "\n").map_err(|e| e.to_string())
    };
    let mut models_json = read_json_object(&agent.join("models.json"));
    if let Some(providers) = models_json.get_mut("providers").and_then(|p| p.as_object_mut()) {
        if providers.remove(name).is_none() {
            return Err("provider not found".to_string());
        }
    }
    write_object(&agent.join("models.json"), models_json)?;
    let mut auth_json = read_json_object(&agent.join("auth.json"));
    if auth_json.remove(name).is_some() {
        write_object(&agent.join("auth.json"), auth_json)?;
    }
    Ok(())
}

pub(crate) fn save_provider_entry(
    agent: &std::path::Path,
    name: &str,
    api: &str,
    base_url: &str,
    api_key: &str,
    models: &str,
    icon: Option<&str>,
    context_window: &str,
    max_tokens: &str,
    headers: &str,
    endpoints: &str,
    overrides: &str,
) -> Result<(), String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("provider name is required".into());
    }
    let base_url = base_url.trim().trim_end_matches('/');
    if base_url.is_empty() {
        return Err("base URL is required".into());
    }
    let model_ids: Vec<String> = models
        .split(',')
        .map(str::trim)
        .filter(|m| !m.is_empty())
        .map(str::to_string)
        .collect();
    if model_ids.is_empty() {
        return Err("at least one model id is required".into());
    }
    let context_window: u64 = context_window.trim().parse().ok().filter(|n| *n > 0).unwrap_or(128000);
    let max_tokens: u64 = max_tokens.trim().parse().ok().filter(|n| *n > 0).unwrap_or(16384);
    let header_pairs = parse_headers(headers);
    let endpoint_list: Vec<String> = parse_endpoints(endpoints)
        .into_iter()
        .filter(|url| url != base_url)
        .take(6)
        .collect();
    let mut icon_value: Option<String> = None;
    if let Some(raw) = icon.map(str::trim).filter(|s| !s.is_empty()) {
        let src = std::path::PathBuf::from(raw);
        if !src.is_file() {
            return Err("icon file not found".into());
        }
        let ext = src
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("png")
            .to_ascii_lowercase();
        if !matches!(ext.as_str(), "png" | "jpg" | "jpeg" | "webp" | "svg") {
            return Err("icon must be png, jpg, webp or svg".into());
        }
        let safe: String = name
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
            .collect();
        let dir = agent.join("provider-icons");
        std::fs::create_dir_all(&dir).map_err(|e| format!("could not create provider-icons: {e}"))?;
        let dst = dir.join(format!("{safe}.{ext}"));
        if src != dst {
            std::fs::copy(&src, &dst).map_err(|e| format!("could not copy icon: {e}"))?;
        }
        icon_value = Some(dst.to_string_lossy().to_string());
    }
    let read_object = |path: &std::path::Path| -> serde_json::Map<String, serde_json::Value> {
        std::fs::read_to_string(path)
            .ok()
            .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
            .and_then(|v| v.as_object().cloned())
            .unwrap_or_default()
    };
    let write_object = |path: &std::path::Path, object: serde_json::Map<String, serde_json::Value>| -> Result<(), String> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        let text = serde_json::to_string_pretty(&serde_json::Value::Object(object))
            .map_err(|e| e.to_string())?;
        std::fs::write(path, text + "\n").map_err(|e| e.to_string())
    };
    let mut models_json = read_object(&agent.join("models.json"));
    let providers = models_json
        .entry("providers".to_string())
        .or_insert_with(|| serde_json::json!({}));
    if let Some(providers) = providers.as_object_mut() {
        let previous = providers.get(name).cloned().unwrap_or_default();
        if icon_value.is_none() {
            icon_value = previous["icon"].as_str().filter(|s| !s.is_empty()).map(str::to_string);
        }
        let existing: Vec<serde_json::Value> = previous["models"].as_array().cloned().unwrap_or_default();
        let overrides = parse_model_overrides(overrides);
        let models: Vec<serde_json::Value> = model_ids
            .iter()
            .map(|id| {
                let mut model = existing
                    .iter()
                    .find(|model| model["id"].as_str() == Some(id.as_str()))
                    .cloned()
                    .unwrap_or_else(|| {
                        serde_json::json!({
                            "id": id,
                            "name": id,
                        })
                    });
                let over = overrides.get(id);
                if let Some(object) = model.as_object_mut() {
                    let ctx = over.and_then(|o| o.context_window).unwrap_or(context_window);
                    let max = over.and_then(|o| o.max_tokens).unwrap_or(max_tokens);
                    object.insert("contextWindow".into(), serde_json::json!(ctx));
                    object.insert("maxTokens".into(), serde_json::json!(max));
                    match over.and_then(|o| o.image) {
                        Some(true) => {
                            object.insert("input".into(), serde_json::json!(["text", "image"]));
                        }
                        Some(false) => {
                            object.insert("input".into(), serde_json::json!(["text"]));
                        }
                        None => {
                            if !object.contains_key("input") {
                                object.insert("input".into(), serde_json::json!(["text", "image"]));
                            }
                        }
                    }
                    match over.and_then(|o| o.reasoning) {
                        Some(reasoning) => {
                            object.insert("reasoning".into(), serde_json::json!(reasoning));
                        }
                        None => {
                            if !object.contains_key("reasoning") {
                                object.insert("reasoning".into(), serde_json::json!(reasoning_by_name(id)));
                            }
                        }
                    }
                }
                model
            })
            .collect();
        let mut entry = serde_json::json!({
            "api": if api.trim().is_empty() { "openai-completions" } else { api.trim() },
            "baseUrl": base_url,
            "models": models,
        });
        if !api_key.trim().is_empty() {
            entry["apiKey"] = serde_json::Value::String(api_key.trim().into());
        }
        if let Some(icon) = &icon_value {
            entry["icon"] = serde_json::Value::String(icon.clone());
        }
        if !header_pairs.is_empty() {
            let mut map = serde_json::Map::new();
            for (key, value) in &header_pairs {
                map.insert(key.clone(), serde_json::Value::String(value.clone()));
            }
            entry["headers"] = serde_json::Value::Object(map);
        }
        if !endpoint_list.is_empty() {
            entry["endpoints"] = serde_json::json!(endpoint_list);
        }
        providers.insert(name.to_string(), entry);
    }
    write_object(&agent.join("models.json"), models_json)?;
    if !api_key.trim().is_empty() {
        let mut auth_json = read_object(&agent.join("auth.json"));
        auth_json.insert(
            name.to_string(),
            serde_json::json!({"type": "api_key", "key": api_key.trim()}),
        );
        write_object(&agent.join("auth.json"), auth_json)?;
    }
    Ok(())
}

impl SettingsView {
    fn provider_fail(&mut self, cx: &mut Context<Self>, err: String) {
        let err = provider_error_text(cx, &err);
        self.provider_notice = Some((
            false,
            language::text(cx, "providers.check.failed").replace("{}", &err),
        ));
        cx.notify();
    }

    /// Empty the add/edit form and leave edit mode.
    fn clear_provider_form(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.provider_name.update(cx, |state, cx| state.set_value("", window, cx));
        self.provider_base_url.update(cx, |state, cx| state.set_value("", window, cx));
        self.provider_api_key.update(cx, |state, cx| state.set_value("", window, cx));
        self.provider_models.update(cx, |state, cx| state.set_value("", window, cx));
        self.provider_context_window.update(cx, |state, cx| state.set_value("", window, cx));
        self.provider_max_tokens.update(cx, |state, cx| state.set_value("", window, cx));
        self.provider_headers.update(cx, |state, cx| state.set_value("", window, cx));
        self.provider_endpoints.update(cx, |state, cx| state.set_value("", window, cx));
        self.provider_model_overrides.update(cx, |state, cx| state.set_value("", window, cx));
        self.provider_api = "openai-completions".into();
        self.provider_icon = None;
        self.provider_editing = None;
        self.provider_choices.clear();
        self.provider_notice = None;
        self.provider_busy = None;
        self.provider_advanced_open = false;
    }

    /// Fill the form from a saved custom provider and open it for editing.
    fn edit_provider(&mut self, name: &str, window: &mut Window, cx: &mut Context<Self>) {
        let agent = pi_rpc::this_computer_homes().agent;
        let Some(draft) = load_provider_entry(&agent, name) else {
            self.provider_fail(cx, "provider not found".into());
            return;
        };
        self.provider_editing = Some(name.to_string());
        let name_value = name.to_string();
        self.provider_name.update(cx, |state, cx| state.set_value(name_value, window, cx));
        self.provider_api = draft.api.clone();
        let base = draft.base_url.clone();
        self.provider_base_url.update(cx, |state, cx| state.set_value(base, window, cx));
        let key = draft.api_key.clone();
        self.provider_api_key.update(cx, |state, cx| state.set_value(key, window, cx));
        let models = draft.models.clone();
        self.provider_models.update(cx, |state, cx| state.set_value(models, window, cx));
        let ctx = draft.context_window.clone();
        self.provider_context_window.update(cx, |state, cx| state.set_value(ctx, window, cx));
        let max = draft.max_tokens.clone();
        self.provider_max_tokens.update(cx, |state, cx| state.set_value(max, window, cx));
        let headers = draft.headers.clone();
        self.provider_headers.update(cx, |state, cx| state.set_value(headers, window, cx));
        let endpoints = draft.endpoints.clone();
        self.provider_endpoints.update(cx, |state, cx| state.set_value(endpoints, window, cx));
        let overrides = draft.overrides.clone();
        self.provider_model_overrides
            .update(cx, |state, cx| state.set_value(overrides, window, cx));
        self.provider_icon = draft.icon.clone();
        self.provider_choices.clear();
        self.provider_notice = None;
        self.provider_busy = None;
        self.provider_form_open = true;
        cx.notify();
    }

    fn provider_inputs(&self, cx: &App) -> (String, String, Vec<(String, String)>, Vec<String>) {
        (
            self.provider_base_url.read(cx).value().trim().to_string(),
            self.provider_api_key.read(cx).value().trim().to_string(),
            parse_headers(self.provider_headers.read(cx).value().as_ref()),
            parse_endpoints(self.provider_endpoints.read(cx).value().as_ref()),
        )
    }

    fn provider_detect(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.provider_busy.is_some() {
            return;
        }
        let (base, key, headers, endpoints) = self.provider_inputs(cx);
        if base.is_empty() {
            self.provider_notice = Some((false, language::text(cx, "providers.check.need_url")));
            cx.notify();
            return;
        }
        self.provider_busy = Some(language::text(cx, "providers.check.busy.detect"));
        self.provider_notice = None;
        self.provider_choices.clear();
        cx.notify();
        let work = cx.background_executor().spawn(async move {
            detect_protocol_all(&base, &key, &headers, &endpoints)
        });
        cx.spawn_in(window, async move |this, cx| {
            let found = work.await;
            let _ = this.update_in(cx, |this, window, cx| {
                this.provider_busy = None;
                match found.first().cloned() {
                    Some((api, working_base, ids)) => {
                        this.provider_api = api.clone();
                        this.provider_models.update(cx, |state, cx| {
                            state.set_value(ids.join(", "), window, cx);
                        });
                        if working_base != trim_base(&this.provider_base_url.read(cx).value()) {
                            this.provider_base_url.update(cx, |state, cx| {
                                state.set_value(working_base, window, cx);
                            });
                        }
                        let label = protocol_label(cx, &api);
                        let text = language::text(cx, "providers.check.detected")
                            .replacen("{}", &label, 1)
                            .replacen("{}", &ids.len().to_string(), 1);
                        this.provider_notice = Some((true, text));
                        this.provider_choices = found;
                    }
                    None => {
                        this.provider_notice = Some((
                            false,
                            language::text(cx, "providers.check.failed")
                                .replace("{}", "no protocol answered"),
                        ));
                    }
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn provider_fetch(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.provider_busy.is_some() {
            return;
        }
        let api = self.provider_api.clone();
        let (base, key, headers, endpoints) = self.provider_inputs(cx);
        if base.is_empty() {
            self.provider_notice = Some((false, language::text(cx, "providers.check.need_url")));
            cx.notify();
            return;
        }
        self.provider_busy = Some(language::text(cx, "providers.check.busy.fetch"));
        self.provider_notice = None;
        cx.notify();
        let work = cx.background_executor().spawn(async move {
            fetch_models_any(&api, &base, &key, &headers, &endpoints)
        });
        cx.spawn_in(window, async move |this, cx| {
            let result = work.await;
            let _ = this.update_in(cx, |this, window, cx| {
                this.provider_busy = None;
                match result {
                    Ok((working_base, ids)) => {
                        this.provider_models.update(cx, |state, cx| {
                            state.set_value(ids.join(", "), window, cx);
                        });
                        if working_base != trim_base(&this.provider_base_url.read(cx).value()) {
                            this.provider_base_url.update(cx, |state, cx| {
                                state.set_value(working_base, window, cx);
                            });
                        }
                        let text = language::text(cx, "providers.check.fetched")
                            .replace("{}", &ids.len().to_string());
                        this.provider_notice = Some((true, text));
                    }
                    Err(err) => {
                        this.provider_notice = Some((
                            false,
                            language::text(cx, "providers.check.failed").replace("{}", &err),
                        ));
                    }
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn provider_test(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.provider_busy.is_some() {
            return;
        }
        let api = self.provider_api.clone();
        let (base, key, headers, endpoints) = self.provider_inputs(cx);
        let model = self
            .provider_models
            .read(cx)
            .value()
            .split(',')
            .next()
            .unwrap_or_default()
            .trim()
            .to_string();
        if base.is_empty() {
            self.provider_notice = Some((false, language::text(cx, "providers.check.need_url")));
            cx.notify();
            return;
        }
        if model.is_empty() {
            self.provider_notice = Some((false, language::text(cx, "providers.check.need_model")));
            cx.notify();
            return;
        }
        self.provider_busy = Some(language::text(cx, "providers.check.busy.test"));
        self.provider_notice = None;
        cx.notify();
        let work = cx.background_executor().spawn(async move {
            test_model_any(&api, &base, &key, &headers, &endpoints, &model)
        });
        cx.spawn_in(window, async move |this, cx| {
            let result = work.await;
            let _ = this.update_in(cx, |this, _, cx| {
                this.provider_busy = None;
                match result {
                    Ok((_, model)) => {
                        let text = language::text(cx, "providers.check.ok").replace("{}", &model);
                        this.provider_notice = Some((true, text));
                    }
                    Err(err) => {
                        this.provider_notice = Some((
                            false,
                            language::text(cx, "providers.check.failed").replace("{}", &err),
                        ));
                    }
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn provider_test_all(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.provider_busy.is_some() {
            return;
        }
        let api = self.provider_api.clone();
        let (base, key, headers, endpoints) = self.provider_inputs(cx);
        let models: Vec<String> = self
            .provider_models
            .read(cx)
            .value()
            .split(',')
            .map(|m| m.trim().to_string())
            .filter(|m| !m.is_empty())
            .take(32)
            .collect();
        if base.is_empty() {
            self.provider_notice = Some((false, language::text(cx, "providers.check.need_url")));
            cx.notify();
            return;
        }
        if models.is_empty() {
            self.provider_notice = Some((false, language::text(cx, "providers.check.need_models")));
            cx.notify();
            return;
        }
        self.provider_busy = Some(language::text(cx, "providers.check.busy.test_all"));
        self.provider_notice = None;
        cx.notify();
        let work = cx.background_executor().spawn(async move {
            test_all_models(&api, &base, &key, &headers, &endpoints, &models)
        });
        cx.spawn_in(window, async move |this, cx| {
            let results = work.await;
            let _ = this.update_in(cx, |this, _, cx| {
                this.provider_busy = None;
                let passed = results.iter().filter(|(_, r)| r.is_ok()).count();
                let failed = results.len().saturating_sub(passed);
                let summary = language::text(cx, "providers.check.test_all_result")
                    .replacen("{}", &passed.to_string(), 1)
                    .replacen("{}", &failed.to_string(), 1);
                let details: Vec<String> = results
                    .iter()
                    .map(|(model, result)| match result {
                        Ok(_) => format!("{model} ✓"),
                        Err(err) => format!("{model} ✗ {}", brief(err)),
                    })
                    .collect();
                let text = if details.is_empty() {
                    summary
                } else {
                    format!("{summary}: {}", brief(&details.join(" · ")))
                };
                this.provider_notice = Some((failed == 0, text));
                cx.notify();
            });
        })
        .detach();
    }

    fn provider_pick_icon(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let prompt = language::text(cx, "providers.icon.choose");
        let paths = cx.prompt_for_paths(PathPromptOptions {
            files: true,
            directories: false,
            multiple: false,
            prompt: Some(prompt.into()),
        });
        cx.spawn_in(window, async move |this, cx| {
            let Ok(Ok(Some(paths))) = paths.await else {
                return;
            };
            let Some(path) = paths.into_iter().next() else {
                return;
            };
            let text = path.to_string_lossy().to_string();
            let _ = this.update(cx, |this, cx| {
                this.provider_icon = Some(text);
                this.provider_notice = None;
                cx.notify();
            });
        })
        .detach();
    }

    fn provider_save(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let name = self.provider_name.read(cx).value().trim().to_string();
        let url = self.provider_base_url.read(cx).value().trim().to_string();
        let key = self.provider_api_key.read(cx).value().trim().to_string();
        let models = self.provider_models.read(cx).value().trim().to_string();
        let api = self.provider_api.clone();
        let icon = self.provider_icon.clone();
        let context_window = self.provider_context_window.read(cx).value().to_string();
        let max_tokens = self.provider_max_tokens.read(cx).value().to_string();
        let headers = self.provider_headers.read(cx).value().to_string();
        let endpoints = self.provider_endpoints.read(cx).value().to_string();
        let overrides = self.provider_model_overrides.read(cx).value().to_string();
        let agent = pi_rpc::this_computer_homes().agent;
        match save_provider_entry(
            &agent,
            &name,
            &api,
            &url,
            &key,
            &models,
            icon.as_deref(),
            &context_window,
            &max_tokens,
            &headers,
            &endpoints,
            &overrides,
        ) {
            Ok(()) => {
                self.provider_form_open = false;
                self.provider_confirm_delete = None;
                self.clear_provider_form(window, cx);
                self.reload(cx);
                cx.notify();
            }
            Err(err) => {
                let err = provider_error_text(cx, &err);
                self.provider_notice = Some((
                    false,
                    language::text(cx, "providers.check.failed").replace("{}", &err),
                ));
                cx.notify();
            }
        }
    }
}

pub(super) fn providers_section(
    view: &SettingsView,
    s: &Snapshot,
    cx: &mut Context<SettingsView>,
) -> Div {
    let agent = s.agent.clone();
    let none = language::text(cx, "settings.models.none");
    let rows = provider_rows_ext(&s.agent);
    let field_input = |input: &gpui_kit::Entity<gpui_kit::component::input::InputState>| {
        field(Input::new(input).appearance(false).small(), false)
    };
    let label = |text: String| div().text_xs().text_color(ui::muted()).child(text);
    let weak = cx.entity().downgrade();
    let weak_list = weak.clone();
    let toggle = weak.clone();
    let name_input = view.provider_name.clone();
    let url_input = view.provider_base_url.clone();
    let key_input = view.provider_api_key.clone();
    let models_input = view.provider_models.clone();
    let context_input = view.provider_context_window.clone();
    let max_input = view.provider_max_tokens.clone();
    let headers_input = view.provider_headers.clone();
    let endpoints_input = view.provider_endpoints.clone();
    let overrides_input = view.provider_model_overrides.clone();
    let choices_now = view.provider_choices.clone();
    let confirm_delete_now = view.provider_confirm_delete.clone();
    let editing_now = view.provider_editing.clone();
    let open = view.provider_form_open;
    let busy = view.provider_busy.clone();
    let notice_now = view.provider_notice.clone();
    let api_now = view.provider_api.clone();
    let icon_now = view.provider_icon.clone();
    let advanced_now = view.provider_advanced_open;
    let trigger = ActionButton::new("settings-add-provider")
        .primary()
        .small()
        .icon(Icon::new(IconName::Plus))
        .label(language::text(cx, "settings.models.providers.add_custom"));
    let form = Popover::new("provider-add-popover")
        .anchor(Anchor::TopLeft)
        .trigger(trigger)
        .open(open)
        .on_open_change(move |open, window, cx| {
            let _ = toggle.update(cx, |this, cx| {
                this.provider_form_open = *open;
                if *open && this.provider_editing.is_none() {
                    this.clear_provider_form(window, cx);
                }
                if !*open {
                    this.provider_notice = None;
                    this.provider_busy = None;
                    this.provider_editing = None;
                    this.provider_choices.clear();
                }
                cx.notify();
            });
        })
        .w(rems(560. / 16.))
        .appearance(false)
        .content(move |_, window, cx| {
            let weak_form = weak.clone();
            let weak_key = weak.clone();
            let name_input = name_input.clone();
            let url_input = url_input.clone();
            let key_input = key_input.clone();
            let models_input = models_input.clone();
            let context_input = context_input.clone();
            let max_input = max_input.clone();
            let headers_input = headers_input.clone();
            let endpoints_input = endpoints_input.clone();
            let overrides_input = overrides_input.clone();
            let (api, notice, busy, icon, advanced, choices, editing) = weak
                .upgrade()
                .map(|entity| {
                    entity.read_with(cx, |view, _| {
                        (
                            view.provider_api.clone(),
                            view.provider_notice.clone(),
                            view.provider_busy.clone(),
                            view.provider_icon.clone(),
                            view.provider_advanced_open,
                            view.provider_choices.clone(),
                            view.provider_editing.clone(),
                        )
                    })
                })
                .unwrap_or_else(|| {
                    (
                        api_now.clone(),
                        notice_now.clone(),
                        busy.clone(),
                        icon_now.clone(),
                        advanced_now,
                        choices_now.clone(),
                        editing_now.clone(),
                    )
                });
            let icon_file = icon.clone().filter(|path| std::path::Path::new(path).is_file());
            let icon_name = icon
                .as_ref()
                .and_then(|path| std::path::Path::new(path).file_name())
                .and_then(|name| name.to_str())
                .map(str::to_string);

            let presets = h_flex().gap_2().flex_wrap().children(
                PRESETS.iter().enumerate().map(|(i, (name, url, api, models))| {
                    let name = name.to_string();
                    let url = url.to_string();
                    let api = api.to_string();
                    let models = models.to_string();
                    let weak_preset = weak.clone();
                    let name_input = name_input.clone();
                    let url_input = url_input.clone();
                    let models_input = models_input.clone();
                    h_flex()
                        .id(("provider-preset", i))
                        .px_2()
                        .py_1()
                        .rounded_lg()
                        .border_1()
                        .border_color(ui::border())
                        .cursor_pointer()
                        .text_sm()
                        .text_color(ui::fg())
                        .child(name.clone())
                        .on_click(move |_, window, cx| {
                            let _ = weak_preset.update(cx, |this, cx| {
                                name_input.update(cx, |state, cx| {
                                    state.set_value(name.clone(), window, cx);
                                });
                                url_input.update(cx, |state, cx| {
                                    state.set_value(url.clone(), window, cx);
                                });
                                models_input.update(cx, |state, cx| {
                                    state.set_value(models.clone(), window, cx);
                                });
                                this.provider_api = api.clone();
                                this.provider_notice = None;
                                cx.notify();
                            });
                        })
                }),
            );

            let protocols = h_flex().gap_2().flex_wrap().children(
                PROTOCOLS.iter().enumerate().map(|(i, (id, _))| {
                    let id = id.to_string();
                    let selected = api == id;
                    let weak_proto = weak.clone();
                    ActionButton::new(("provider-protocol", i))
                        .when(selected, |button| button.primary())
                        .when(!selected, |button| button.secondary())
                        .small()
                        .label(protocol_label(cx, &id))
                        .on_click(move |_, _, cx| {
                            let _ = weak_proto.update(cx, |this, cx| {
                                this.provider_api = id.clone();
                                this.provider_notice = None;
                                cx.notify();
                            });
                        })
                }),
            );

            let busy_row = busy.clone().map(|text| {
                h_flex()
                    .gap_1p5()
                    .items_center()
                    .child(Spinner::new().xsmall().color(ui::muted()))
                    .child(div().text_xs().text_color(ui::muted()).child(text))
            });
            let notice_view = notice.clone().map(|(ok, text)| {
                let color = if ok { ui::success() } else { ui::danger() };
                h_flex()
                    .gap_1p5()
                    .items_start()
                    .child(
                        Icon::new(if ok { IconName::Check } else { IconName::CircleAlert })
                            .xsmall()
                            .text_color(color),
                    )
                    .child(
                        div()
                            .flex_1()
                            .min_w_0()
                            .text_xs()
                            .text_color(color)
                            .child(text),
                    )
            });

            let choices_view: Option<Div> = (choices.len() > 1).then(|| {
                h_flex().gap_2().flex_wrap().children(
                    choices.iter().enumerate().map(|(i, (api_id, base, ids))| {
                        let api_id = api_id.clone();
                        let base = base.clone();
                        let ids = ids.clone();
                        let selected = api == api_id;
                        let weak_choice = weak.clone();
                        let base_input = url_input.clone();
                        let models_choice = models_input.clone();
                        ActionButton::new(("provider-detected", i))
                            .when(selected, |button| button.primary())
                            .when(!selected, |button| button.secondary())
                            .small()
                            .label(format!("{} ({})", protocol_label(cx, &api_id), ids.len()))
                            .on_click(move |_, window, cx| {
                                let _ = weak_choice.update(cx, |this, cx| {
                                    this.provider_api = api_id.clone();
                                    base_input.update(cx, |state, cx| {
                                        state.set_value(base.clone(), window, cx);
                                    });
                                    models_choice.update(cx, |state, cx| {
                                        state.set_value(ids.join(", "), window, cx);
                                    });
                                    this.provider_notice = None;
                                    cx.notify();
                                });
                            })
                    }),
                )
            });

            let busy_flag = busy.is_some();
            let icon_choose = ActionButton::new("provider-icon-choose")
                .secondary()
                .small()
                .icon(Icon::new(IconName::Image))
                .label(language::text(cx, "providers.icon.choose"))
                .on_click({
                    let weak_click = weak.clone();
                    move |_, window, cx| {
                        let _ = weak_click.update(cx, |this, cx| {
                            this.provider_pick_icon(window, cx);
                        });
                    }
                });
            let icon_clear = ActionButton::new("provider-icon-clear")
                .ghost()
                .small()
                .label(language::text(cx, "providers.icon.clear"))
                .on_click({
                    let weak_click = weak.clone();
                    move |_, _, cx| {
                        let _ = weak_click.update(cx, |this, cx| {
                            this.provider_icon = None;
                            cx.notify();
                        });
                    }
                });
            let advanced_toggle = ActionButton::new("provider-advanced-toggle")
                .ghost()
                .small()
                .label(language::text(
                    cx,
                    if advanced {
                        "providers.advanced.hide"
                    } else {
                        "providers.advanced.show"
                    },
                ))
                .on_click({
                    let weak_click = weak.clone();
                    move |_, _, cx| {
                        let _ = weak_click.update(cx, |this, cx| {
                            this.provider_advanced_open = !this.provider_advanced_open;
                            cx.notify();
                        });
                    }
                });
            let advanced_fields = if advanced {
                Some(
                    v_flex()
                        .gap_3()
                        .child(
                            h_flex()
                                .gap_2()
                                .items_center()
                                .child(
                                    v_flex()
                                        .flex_1()
                                        .gap_1()
                                        .child(label(language::text(cx, "providers.advanced.context_window")))
                                        .child(field_input(&context_input)),
                                )
                                .child(
                                    v_flex()
                                        .flex_1()
                                        .gap_1()
                                        .child(label(language::text(cx, "providers.advanced.max_tokens")))
                                        .child(field_input(&max_input)),
                                ),
                        )
                        .child(
                            v_flex()
                                .gap_1()
                                .child(label(language::text(cx, "providers.advanced.headers")))
                                .child(field_input(&headers_input))
                                .child(
                                    div()
                                        .text_xs()
                                        .text_color(ui::faint())
                                        .child(language::text(cx, "providers.advanced.headers_hint")),
                                ),
                        )
                        .child(
                            v_flex()
                                .gap_1()
                                .child(label(language::text(cx, "providers.advanced.endpoints")))
                                .child(field_input(&endpoints_input))
                                .child(
                                    div()
                                        .text_xs()
                                        .text_color(ui::faint())
                                        .child(language::text(cx, "providers.advanced.endpoints_hint")),
                                ),
                        )
                        .child(
                            v_flex()
                                .gap_1()
                                .child(label(language::text(cx, "providers.advanced.model_overrides")))
                                .child(field_input(&overrides_input))
                                .child(
                                    div()
                                        .text_xs()
                                        .text_color(ui::faint())
                                        .child(language::text(cx, "providers.advanced.model_overrides_hint")),
                                ),
                        ),
                )
            } else {
                None
            };
            let body = v_flex()
                .w_full()
                .font_family(cx.theme().font_family.clone())
                .text_color(ui::fg())
                .gap_3()
                .p_4()
                .child(
                    v_flex()
                        .gap_1()
                        .child(
                            div()
                                .text_sm()
                                .font_weight(FontWeight::SEMIBOLD)
                                .child(match editing.clone() {
                                    Some(name) => language::text(cx, "providers.add.editing")
                                        .replace("{}", &name),
                                    None => language::text(
                                        cx,
                                        "settings.models.providers.add_custom",
                                    ),
                                }),
                        )
                        .child(label(language::text(cx, "settings.models.providers.add_custom_hint"))),
                )
                .child(presets)
                .child(
                    v_flex()
                        .gap_1()
                        .child(label(language::text(cx, "providers.icon.label")))
                        .child(
                            h_flex()
                                .gap_2()
                                .items_center()
                                .when_some(icon_file.clone(), |d, path| {
                                    d.child(
                                        img(std::path::PathBuf::from(path))
                                            .size(px(26.))
                                            .rounded(rems(4. / 16.))
                                            .object_fit(ObjectFit::Cover),
                                    )
                                })
                                .child(icon_choose)
                                .when(icon.is_some(), |d| d.child(icon_clear))
                                .when_some(icon_name, |d, name| {
                                    d.child(div().text_xs().text_color(ui::muted()).child(name))
                                }),
                        ),
                )
                .child(
                    v_flex()
                        .gap_1()
                        .child(label(language::text(cx, "providers.add.name")))
                        .child(field_input(&name_input)),
                )
                .child(
                    v_flex()
                        .gap_1()
                        .child(label(language::text(cx, "providers.protocol.label")))
                        .child(protocols)
                        .children(choices_view),
                )
                .child(
                    v_flex()
                        .gap_1()
                        .child(label(language::text(cx, "providers.add.base_url")))
                        .child(field_input(&url_input)),
                )
                .child(
                    h_flex()
                        .gap_2()
                        .items_center()
                        .flex_wrap()
                        .child(
                            ActionButton::new("provider-detect-protocol")
                                .secondary()
                                .small()
                                .icon(Icon::new(IconName::Search))
                                .label(language::text(cx, "providers.check.detect"))
                                .disabled(busy_flag)
                                .on_click({
                                    let weak_click = weak.clone();
                                    move |_, window, cx| {
                                        let _ = weak_click.update(cx, |this, cx| {
                                            this.provider_detect(window, cx);
                                        });
                                    }
                                }),
                        )
                        .child(
                            ActionButton::new("provider-fetch-models")
                                .secondary()
                                .small()
                                .icon(Icon::new(IconName::RefreshCw))
                                .label(language::text(cx, "providers.check.fetch"))
                                .disabled(busy_flag)
                                .on_click({
                                    let weak_click = weak.clone();
                                    move |_, window, cx| {
                                        let _ = weak_click.update(cx, |this, cx| {
                                            this.provider_fetch(window, cx);
                                        });
                                    }
                                }),
                        )
                        .children(busy_row),
                )
                .child(
                    div()
                        .text_xs()
                        .text_color(ui::faint())
                        .child(language::text(cx, "providers.check.hint")),
                )
                .child(
                    v_flex()
                        .gap_1()
                        .child(label(language::text(cx, "providers.add.api_key")))
                        .child(
                            h_flex()
                                .gap_2()
                                .items_center()
                                .child(
                                    div()
                                        .flex_1()
                                        .min_w_0()
                                        .child(field_input(&key_input)),
                                )
                                .child(
                                    ActionButton::new("provider-key-toggle")
                                        .ghost()
                                        .small()
                                        .icon(Icon::new(IconName::Eye))
                                        .label(language::text(
                                            cx,
                                            "settings.models.providers.reveal",
                                        ))
                                        .on_click(move |_, window, cx| {
                                            let key_input = key_input.clone();
                                            let _ = weak_key.update(cx, |this, cx| {
                                                let next = !this.provider_key_revealed;
                                                this.provider_key_revealed = next;
                                                key_input.update(cx, |state, cx| {
                                                    state.set_masked(!next, window, cx);
                                                });
                                                cx.notify();
                                            });
                                        }),
                                ),
                        ),
                )
                .child(
                    v_flex()
                        .gap_1()
                        .child(label(language::text(cx, "providers.add.models")))
                        .child(
                            h_flex()
                                .gap_2()
                                .items_center()
                                .child(
                                    div()
                                        .flex_1()
                                        .min_w_0()
                                        .child(field_input(&models_input)),
                                )
                                .child(
                                    ActionButton::new("provider-test-model")
                                        .secondary()
                                        .small()
                                        .icon(Icon::new(IconName::Zap))
                                        .label(language::text(cx, "providers.check.test"))
                                        .disabled(busy_flag)
                                        .on_click({
                                            let weak_click = weak.clone();
                                            move |_, window, cx| {
                                                let _ = weak_click.update(cx, |this, cx| {
                                                    this.provider_test(window, cx);
                                                });
                                            }
                                        }),
                                )
                                .child(
                                    ActionButton::new("provider-test-all-models")
                                        .secondary()
                                        .small()
                                        .label(language::text(cx, "providers.check.test_all"))
                                        .disabled(busy_flag)
                                        .on_click({
                                            let weak_click = weak.clone();
                                            move |_, window, cx| {
                                                let _ = weak_click.update(cx, |this, cx| {
                                                    this.provider_test_all(window, cx);
                                                });
                                            }
                                        }),
                                ),
                        ),
                )
                .child(advanced_toggle)
                .children(advanced_fields)
                .children(notice_view)
                .child(
                    h_flex().justify_end().gap_2().child(
                        ActionButton::new("settings-save-provider")
                            .primary()
                            .small()
                            .label(language::text(cx, "settings.models.providers.save"))
                            .on_click(move |_, window, cx| {
                                let _ = weak_form.update(cx, |this, cx| {
                                    this.provider_save(window, cx);
                                });
                            }),
                    ),
                );
            ui::island(cx)
                .w_full()
                .child(ui::popover_in(ElementId::Name("provider-add-in".into()), body))
                .into_any_element()
        });

    let list = v_flex()
        .w_full()
        .gap_0()
        .children(rows.iter().enumerate().map(|(row_index, (name, base_url, api, models, icon))| {
            let is_custom = !matches!(name.as_str(), "magpie");
            let confirm_delete = weak_list
                .upgrade()
                .map(|entity| entity.read_with(cx, |view, _| view.provider_confirm_delete.clone()))
                .unwrap_or_else(|| confirm_delete_now.clone());
            h_flex()
                .w_full()
                .gap_3()
                .py_2()
                .px_3()
                .rounded_lg()
                .border_t_1()
                .border_color(ui::border().opacity(0.4))
                .child(
                    h_flex()
                        .flex_1()
                        .min_w_0()
                        .gap_2()
                        .when_some(icon.clone().filter(|p| std::path::Path::new(p).is_file()), |d, icon| {
                            d.child(
                                img(std::path::PathBuf::from(icon))
                                    .size(px(20.))
                                    .rounded(rems(4. / 16.))
                                    .object_fit(ObjectFit::Cover),
                            )
                        })
                        .child(div().text_sm().text_color(ui::fg()).child(name.clone()))
                        .when(is_custom, |d| {
                            d.child(ui::chip(
                                language::text(cx, "settings.models.providers.custom_tag"),
                                ui::accent(),
                            ))
                        })
                        .when(!api.is_empty(), |d| {
                            d.child(ui::chip(api.clone(), ui::muted()))
                        })
                        .child(
                            div()
                                .flex_1()
                                .min_w_0()
                                .truncate()
                                .text_xs()
                                .text_color(ui::muted())
                                .child(base_url.clone()),
                        ),
                )
                .child(
                    div()
                        .flex_none()
                        .text_xs()
                        .text_color(ui::faint())
                        .child(format!("{} models", models)),
                )
                .when(is_custom, |d| {
                    let weak_edit = weak_list.clone();
                    let weak_delete = weak_list.clone();
                    let edit_name = name.clone();
                    let delete_name = name.clone();
                    let confirm = confirm_delete.as_deref() == Some(name.as_str());
                    d.child(
                        h_flex()
                            .gap_1()
                            .items_center()
                            .child(
                                ActionButton::new(("provider-edit", row_index))
                                    .ghost()
                                    .small()
                                    .label(language::text(cx, "providers.list.edit"))
                                    .on_click(move |_, window, cx| {
                                        let _ = weak_edit.update(cx, |this, cx| {
                                            this.edit_provider(&edit_name, window, cx);
                                        });
                                    }),
                            )
                            .child(
                                ActionButton::new(("provider-delete", row_index))
                                    .when(confirm, |button| button.primary())
                                    .when(!confirm, |button| button.ghost())
                                    .small()
                                    .label(language::text(
                                        cx,
                                        if confirm {
                                            "providers.list.confirm_delete"
                                        } else {
                                            "providers.list.delete"
                                        },
                                    ))
                                    .on_click(move |_, _, cx| {
                                        let _ = weak_delete.update(cx, |this, cx| {
                                            if this.provider_confirm_delete.as_deref()
                                                == Some(delete_name.as_str())
                                            {
                                                let agent = pi_rpc::this_computer_homes().agent;
                                                match delete_provider_entry(&agent, &delete_name) {
                                                    Ok(()) => {
                                                        this.provider_confirm_delete = None;
                                                        this.reload(cx);
                                                    }
                                                    Err(err) => {
                                                        let err = provider_error_text(cx, &err);
                                                        this.provider_fail(cx, err);
                                                    }
                                                }
                                            } else {
                                                this.provider_confirm_delete =
                                                    Some(delete_name.clone());
                                                cx.notify();
                                            }
                                        });
                                    }),
                            ),
                    )
                })
        }));

    section(
        IconName::Bot,
        language::text(cx, "settings.models.providers.section"),
    )
    .child(row(
        language::text(cx, "settings.models.active_profile"),
        or_dash(&s.active_profile, &none),
    ))
    .child(row(
        language::text(cx, "settings.models.profiles"),
        if s.profiles.is_empty() {
            "—".into()
        } else {
            s.profiles.join(", ")
        },
    ))
    .child(row(
        language::text(cx, "settings.models.sign_ins"),
        if s.sign_ins.is_empty() {
            none.clone()
        } else {
            s.sign_ins
                .iter()
                .map(|(p, t)| format!("{p} ({t})"))
                .collect::<Vec<_>>()
                .join(", ")
        },
    ))
    .child(stacked(
        language::text(cx, "settings.models.custom_providers"),
        Some(language::text(cx, "settings.models.providers.note").into()),
        v_flex()
            .w_full()
            .gap_3()
            .child(list)
            .child(h_flex().justify_end().child(form)),
    ))
    .child(
        actions().mt_2().child(
            ActionButton::new("settings-manage-profiles")
                .secondary()
                .small()
                .label(language::text(cx, "settings.models.manage_profiles"))
                .on_click(cx.listener(|_, _, _, cx| cx.emit(SettingsEvent::OpenProfiles))),
        ),
    )
}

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

const PROTOCOLS: [(&str, &str); 4] = [
    ("openai-completions", "providers.protocol.openai_completions"),
    ("openai-responses", "providers.protocol.openai_responses"),
    ("anthropic-messages", "providers.protocol.anthropic"),
    ("google-generative-ai", "providers.protocol.gemini"),
];

const PRESETS: [(&str, &str, &str, &str); 5] = [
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

fn protocol_label(cx: &App, api: &str) -> String {
    let key = PROTOCOLS
        .iter()
        .find(|(id, _)| *id == api)
        .map(|(_, key)| *key)
        .unwrap_or("providers.protocol.openai_completions");
    language::text(cx, key)
}

fn trim_base(url: &str) -> String {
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

fn fetch_models(api: &str, base: &str, key: &str) -> Result<Vec<String>, String> {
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

fn detect_protocol(base: &str, key: &str) -> Result<(String, Vec<String>), String> {
    let mut last = String::new();
    for (api, _) in PROTOCOLS {
        match fetch_models(api, base, key) {
            Ok(ids) => return Ok((api.to_string(), ids)),
            Err(err) => last = format!("{api}: {err}"),
        }
    }
    Err(last)
}

fn test_model(api: &str, base: &str, key: &str, model: &str) -> Result<String, String> {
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

fn provider_rows_ext(agent: &std::path::Path) -> Vec<(String, String, String, usize)> {
    let Ok(text) = std::fs::read_to_string(agent.join("models.json")) else {
        return Vec::new();
    };
    let Ok(value) = serde_json::from_str::<serde_json::Value>(&text) else {
        return Vec::new();
    };
    let mut rows: Vec<(String, String, String, usize)> = value["providers"]
        .as_object()
        .into_iter()
        .flatten()
        .map(|(name, config)| {
            (
                name.clone(),
                config["baseUrl"].as_str().unwrap_or_default().to_string(),
                config["api"].as_str().unwrap_or_default().to_string(),
                config["models"].as_array().map_or(0, |m| m.len()),
            )
        })
        .collect();
    rows.sort_by(|a, b| a.0.cmp(&b.0));
    rows
}

fn save_provider_entry(
    agent: &std::path::Path,
    name: &str,
    api: &str,
    base_url: &str,
    api_key: &str,
    models: &str,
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
        let existing: Vec<serde_json::Value> = providers
            .get(name)
            .and_then(|entry| entry["models"].as_array())
            .cloned()
            .unwrap_or_default();
        let models: Vec<serde_json::Value> = model_ids
            .iter()
            .map(|id| {
                existing
                    .iter()
                    .find(|model| model["id"].as_str() == Some(id.as_str()))
                    .cloned()
                    .unwrap_or_else(|| {
                        serde_json::json!({
                            "id": id,
                            "name": id,
                            "input": ["text", "image"],
                            "contextWindow": 128000,
                            "maxTokens": 16384
                        })
                    })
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
        self.provider_notice = Some((
            false,
            language::text(cx, "providers.check.failed").replace("{}", &err),
        ));
        cx.notify();
    }

    fn provider_detect(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.provider_busy.is_some() {
            return;
        }
        let base = self.provider_base_url.read(cx).value().trim().to_string();
        let key = self.provider_api_key.read(cx).value().trim().to_string();
        if base.is_empty() {
            self.provider_notice = Some((false, language::text(cx, "providers.check.need_url")));
            cx.notify();
            return;
        }
        self.provider_busy = Some(language::text(cx, "providers.check.busy.detect"));
        self.provider_notice = None;
        cx.notify();
        let work = cx
            .background_executor()
            .spawn(async move { detect_protocol(&base, &key) });
        cx.spawn_in(window, async move |this, cx| {
            let result = work.await;
            let _ = this.update_in(cx, |this, window, cx| {
                this.provider_busy = None;
                match result {
                    Ok((api, ids)) => {
                        this.provider_api = api.clone();
                        this.provider_models.update(cx, |state, cx| {
                            state.set_value(ids.join(", "), window, cx);
                        });
                        let label = protocol_label(cx, &api);
                        let text = language::text(cx, "providers.check.detected")
                            .replacen("{}", &label, 1)
                            .replacen("{}", &ids.len().to_string(), 1);
                        this.provider_notice = Some((true, text));
                    }
                    Err(err) => {
                        this.provider_notice = Some((
                            false,
                            language::text(cx, "providers.check.failed")
                                .replace("{}", &err),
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
        let base = self.provider_base_url.read(cx).value().trim().to_string();
        let key = self.provider_api_key.read(cx).value().trim().to_string();
        if base.is_empty() {
            self.provider_notice = Some((false, language::text(cx, "providers.check.need_url")));
            cx.notify();
            return;
        }
        self.provider_busy = Some(language::text(cx, "providers.check.busy.fetch"));
        self.provider_notice = None;
        cx.notify();
        let work = cx.background_executor().spawn(async move {
            fetch_models(&api, &base, &key)
        });
        cx.spawn_in(window, async move |this, cx| {
            let result = work.await;
            let _ = this.update_in(cx, |this, window, cx| {
                this.provider_busy = None;
                match result {
                    Ok(ids) => {
                        this.provider_models.update(cx, |state, cx| {
                            state.set_value(ids.join(", "), window, cx);
                        });
                        let text = language::text(cx, "providers.check.fetched")
                            .replace("{}", &ids.len().to_string());
                        this.provider_notice = Some((true, text));
                    }
                    Err(err) => {
                        this.provider_notice = Some((
                            false,
                            language::text(cx, "providers.check.failed")
                                .replace("{}", &err),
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
        let base = self.provider_base_url.read(cx).value().trim().to_string();
        let key = self.provider_api_key.read(cx).value().trim().to_string();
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
            test_model(&api, &base, &key, &model)
        });
        cx.spawn_in(window, async move |this, cx| {
            let result = work.await;
            let _ = this.update_in(cx, |this, _, cx| {
                this.provider_busy = None;
                match result {
                    Ok(model) => {
                        let text = language::text(cx, "providers.check.ok")
                            .replace("{}", &model);
                        this.provider_notice = Some((true, text));
                    }
                    Err(err) => {
                        this.provider_notice = Some((
                            false,
                            language::text(cx, "providers.check.failed")
                                .replace("{}", &err),
                        ));
                    }
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn provider_save(&mut self, cx: &mut Context<Self>) {
        let name = self.provider_name.read(cx).value().trim().to_string();
        let url = self.provider_base_url.read(cx).value().trim().to_string();
        let key = self.provider_api_key.read(cx).value().trim().to_string();
        let models = self.provider_models.read(cx).value().trim().to_string();
        let api = self.provider_api.clone();
        let agent = pi_rpc::this_computer_homes().agent;
        match save_provider_entry(&agent, &name, &api, &url, &key, &models) {
            Ok(()) => {
                self.provider_form_open = false;
                self.provider_notice = None;
                self.provider_busy = None;
                self.reload(cx);
                cx.notify();
            }
            Err(err) => self.provider_fail(cx, err),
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
    let toggle = weak.clone();
    let name_input = view.provider_name.clone();
    let url_input = view.provider_base_url.clone();
    let key_input = view.provider_api_key.clone();
    let models_input = view.provider_models.clone();
    let open = view.provider_form_open;
    let busy = view.provider_busy.clone();
    let notice_now = view.provider_notice.clone();
    let api_now = view.provider_api.clone();
    let trigger = ActionButton::new("settings-add-provider")
        .primary()
        .small()
        .icon(Icon::new(IconName::Plus))
        .label(language::text(cx, "settings.models.providers.add_custom"));
    let form = Popover::new("provider-add-popover")
        .anchor(Anchor::TopLeft)
        .trigger(trigger)
        .open(open)
        .on_open_change(move |open, _, cx| {
            let _ = toggle.update(cx, |this, cx| {
                this.provider_form_open = *open;
                if !*open {
                    this.provider_notice = None;
                    this.provider_busy = None;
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
            let (api, notice, busy) = weak
                .upgrade()
                .map(|entity| {
                    entity.read_with(cx, |view, _| {
                        (
                            view.provider_api.clone(),
                            view.provider_notice.clone(),
                            view.provider_busy.clone(),
                        )
                    })
                })
                .unwrap_or_else(|| (api_now.clone(), notice_now.clone(), busy.clone()));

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

            let busy_flag = busy.is_some();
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
                                .child(language::text(cx, "settings.models.providers.add_custom")),
                        )
                        .child(label(language::text(cx, "settings.models.providers.add_custom_hint"))),
                )
                .child(presets)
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
                        .child(protocols),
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
                                ),
                        ),
                )
                .children(notice_view)
                .child(
                    h_flex().justify_end().gap_2().child(
                        ActionButton::new("settings-save-provider")
                            .primary()
                            .small()
                            .label(language::text(cx, "settings.models.providers.save"))
                            .on_click(move |_, _, cx| {
                                let _ = weak_form.update(cx, |this, cx| {
                                    this.provider_save(cx);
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
        .children(rows.iter().map(|(name, base_url, api, models)| {
            let is_custom = !matches!(name.as_str(), "magpie");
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

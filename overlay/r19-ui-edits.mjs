// Revision 19 UI edits: the default model picker matches the composer picker
// (search + grouped chips + price/reasoning), thinking level is a segmented
// control, and Providers' "Add custom provider" opens a real form.

const PICKER_UI = `
fn thinking_label_key(level: &str) -> &'static str {
        match level {
            "off" => "settings.models.effort.off",
            "minimal" => "settings.models.effort.minimal",
            "low" => "settings.models.effort.low",
            "medium" => "settings.models.effort.medium",
            "high" => "settings.models.effort.high",
            "xhigh" => "settings.models.effort.xhigh",
            "max" => "settings.models.effort.max",
            _ => "settings.models.effort.medium",
        }
    }

pub(crate) fn model_picker_ui(
        view: &SettingsView,
        s: &Snapshot,
        cx: &mut Context<SettingsView>,
    ) -> Div {
        use gpui_kit::component::input::Input;
        use gpui_kit::component::{Icon, Sizable as _, h_flex};
        use gpui_kit::prelude::FluentBuilder as _;
        use crate::shared::ui;
        let path = s.agent.join("settings.json");
        let query = view.default_model_search.read(cx).value().trim().to_lowercase();
        let options: Vec<String> = view
            .default_model_options
            .iter()
            .filter(|model| query.is_empty() || model.to_lowercase().contains(&query))
            .cloned()
            .collect();
        let thinking = s.default_thinking.clone().unwrap_or_else(|| "medium".into());
        let levels = gentle_core::profiles::THINKING_LEVELS;
        let selected = levels.iter().position(|l| *l == thinking).unwrap_or(3);
        let current = s.default_model.clone().unwrap_or_default();
        let mut previous_provider = String::new();
        let mut list = v_flex()
            .id("default-model-list")
            .max_h(rems(300. / 16.))
            .overflow_y_scroll()
            .px(rems(6. / 16.))
            .children(options.iter().enumerate().flat_map(|(ix, model)| -> Vec<gpui_kit::AnyElement> {
                let (provider, _) = model.split_once('/').unwrap_or((model.as_str(), ""));
                let header: Option<gpui_kit::AnyElement> = if provider != previous_provider {
                    previous_provider = provider.to_string();
                    Some(
                        v_flex()
                            .gap_1p5()
                            .px_2()
                            .pt_2()
                            .pb_1()
                            .child(
                                h_flex()
                                    .gap_1p5()
                                    .child(
                                        div()
                                            .size(rems(6. / 16.))
                                            .rounded_full()
                                            .bg(ui::provider_color(provider)),
                                    )
                                    .child(ui::section_label(provider.to_string())),
                            )
                            .into_any_element(),
                    )
                } else {
                    None
                };
                let pick = model.clone();
                let path = path.clone();
                let is_current = *model == current;
                let price = view.default_model_prices.get(model.as_str()).cloned().unwrap_or_default();
                let (ctx, reasoning) = view
                    .default_model_meta
                    .get(model.as_str())
                    .cloned()
                    .unwrap_or_default();
                let row = h_flex()
                    .id(("default-model-option", ix))
                    .w_full()
                    .gap_2()
                    .px_3()
                    .py_1p5()
                    .rounded(rems(ui::ISLAND_ROW / 16.))
                    .cursor_pointer()
                    .hover(|d| d.bg(ui::surface_hover()))
                    .when(is_current, |d| d.bg(ui::surface_hover()))
                    .child(
                        div()
                            .flex_1()
                            .min_w_0()
                            .overflow_hidden()
                            .text_ellipsis()
                            .whitespace_nowrap()
                            .text_size(rems(13. / 16.))
                            .text_color(if is_current { ui::accent() } else { ui::fg() })
                            .child(model.clone()),
                    )
                    .when(!ctx.is_empty(), |d| {
                        d.child(ui::chip(ctx, ui::muted()).border_0().rounded_full())
                    })
                    .when(!price.is_empty(), |d| {
                        d.child(ui::chip(price, ui::success()).border_0().rounded_full())
                    })
                    .when(reasoning, |d| {
                        d.child(
                            ui::chip(
                                language::text(cx, "session.picker.reasoning"),
                                ui::petal(),
                            )
                            .border_0()
                            .rounded_full(),
                        )
                    })
                    .when(is_current, |d| {
                        d.child(Icon::new(IconName::Check).xsmall().text_color(ui::accent()))
                    })
                    .on_click(cx.listener(move |this, _, _, cx| {
                        if let Err(err) = super::save_default_model(&path, &pick) {
                            eprintln!("gentle-shell-gpui: could not save the default model: {err}");
                        }
                        this.reload(cx);
                        cx.notify();
                    }));
                header.into_iter().chain(std::iter::once(row.into_any_element())).collect()
            }));
        if options.is_empty() {
            list = list.child(
                div()
                    .px_3()
                    .py_4()
                    .text_size(rems(12. / 16.))
                    .text_color(ui::faint())
                    .child(language::text(cx, "settings.models.default_model_no_match")),
            );
        }
        v_flex()
            .w_full()
            .gap_2()
            .child(
                ui::field().child(
                    h_flex()
                        .items_center()
                        .gap_2()
                        .px_1()
                        .child(Icon::new(IconName::Search).xsmall().text_color(ui::faint()))
                        .child(
                            div()
                                .flex_1()
                                .min_w_0()
                                .child(Input::new(&view.default_model_search).appearance(false)),
                        ),
                ),
            )
            .child(div().relative().child(list))
            .child(
                h_flex()
                    .items_center()
                    .justify_between()
                    .gap_3()
                    .pt_2()
                    .child(
                        div()
                            .text_sm()
                            .text_color(ui::fg())
                            .child(language::text(cx, "settings.models.default_effort")),
                    )
                    .child(
                        ui::segmented(
                            "default-effort",
                            language::text(cx, "settings.models.default_effort"),
                            &levels
                                .iter()
                                .map(|l| language::text(cx, thinking_label_key(l)))
                                .collect::<Vec<_>>(),
                            Some(selected),
                            cx.listener(|_, index: &usize, _, cx| {
                                let level = gentle_core::profiles::THINKING_LEVELS[*index];
                                if let Err(err) = save_default_effort(
                                    &pi_rpc::resolve_homes().agent.join("settings.json"),
                                    level,
                                ) {
                                    eprintln!("gentle-shell-gpui: could not save the default thinking level: {err}");
                                }
                                cx.notify();
                            }),
                        ),
                    ),
            )
    }

pub(crate) fn save_default_effort(path: &std::path::Path, level: &str) -> Result<(), String> {
        let mut object = match std::fs::read_to_string(path) {
            Ok(text) => serde_json::from_str::<serde_json::Value>(&text)
                .ok()
                .and_then(|v| v.as_object().cloned())
                .unwrap_or_default(),
            Err(_) => serde_json::Map::new(),
        };
        object.insert("defaultThinkingLevel".into(), serde_json::Value::String(level.into()));
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        let text = serde_json::to_string_pretty(&serde_json::Value::Object(object))
            .map_err(|e| e.to_string())?;
        std::fs::write(path, text + "\\n").map_err(|e| e.to_string())
    }
`;

export const R19_UI_EDITS = [
  {
    file: "crates/app/src/features/settings/mod.rs",
    what: "Model picker metadata (price, context, reasoning) for the searchable default model picker",
    edits: [
      {
        find: "    default_model_picker_open: bool,\n    default_model_options: Vec<String>,",
        replace: "    default_model_picker_open: bool,\n    default_model_options: Vec<String>,\n    /// Per-model display metadata for the settings picker: context size,\n    /// price and whether the model reasons.\n    default_model_prices: std::collections::HashMap<String, String>,\n    default_model_meta: std::collections::HashMap<String, (String, bool)>,",
      },
      {
        find: "        let default_model_options = read_model_options(&pi_rpc::resolve_homes().agent);",
        replace: "        let (default_model_options, default_model_prices, default_model_meta) =\n            read_model_options_full(&pi_rpc::resolve_homes().agent);",
      },
      {
        find: "            default_model_picker_open: false,\n            default_model_options,",
        replace: "            default_model_picker_open: false,\n            default_model_options,\n            default_model_prices,\n            default_model_meta,",
      },
      {
        find: "pub use claude::forget_claude_auth;",
        replace: `/// Like read_model_options, with per-model display data: context size, price
/// and whether the model reasons.
pub(crate) fn read_model_options_full(
    agent: &std::path::Path,
) -> (
    Vec<String>,
    std::collections::HashMap<String, String>,
    std::collections::HashMap<String, (String, bool)>,
) {
    use std::collections::HashMap;
    let mut options = Vec::new();
    let mut prices: HashMap<String, String> = HashMap::new();
    let mut meta: HashMap<String, (String, bool)> = HashMap::new();
    let Ok(text) = std::fs::read_to_string(agent.join("models.json")) else {
        return (options, prices, meta);
    };
    let Ok(value) = serde_json::from_str::<serde_json::Value>(&text) else {
        return (options, prices, meta);
    };
    for (provider, config) in value["providers"].as_object().into_iter().flatten() {
        for model in config["models"].as_array().into_iter().flatten() {
            let Some(id) = model["id"].as_str() else { continue };
            let key = format!("{provider}/{id}");
            options.push(key.clone());
            let ctx = model["contextWindow"].as_u64().unwrap_or(0);
            let reasoning = model["reasoning"].as_bool().unwrap_or(false);
            meta.insert(
                key.clone(),
                (
                    if ctx > 0 {
                        gentle_core::transcript::format_tokens(ctx)
                    } else {
                        String::new()
                    },
                    reasoning,
                ),
            );
            if let Some(price) = gentle_core::profiles::format_model_price(
                model["cost"]["input"].as_f64().unwrap_or(0.),
                model["cost"]["output"].as_f64().unwrap_or(0.),
            ) {
                prices.insert(key, price);
            }
        }
    }
    options.sort();
    options.dedup();
    (options, prices, meta)
}

pub use claude::forget_claude_auth;`,
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/models.rs",
    what: "Default model picker styled like the composer picker; thinking level segmented control",
    edits: [
      {
        find: "pub(super) fn models_section(",
        replace: PICKER_UI + "\n\npub(super) fn models_section(",
      },
      {
        find: `    .child(row(
        language::text(cx, "settings.models.default_effort"),
        or_dash(&s.default_thinking, "medium"),
    ))`,
        replace: "    .child(div().pt_1().child(model_picker_ui(view, s, cx)))",
      },
      {
        find: `        v_flex()
            .w_full()
            .gap_2()
            .child(
                ActionButton::new("default-model-toggle")
                    .secondary()
                    .small()
                    .label(toggle_label)
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.default_model_picker_open = !this.default_model_picker_open;
                        cx.notify();
                    })),
            )
            .when(view.default_model_picker_open, |panel| {
                panel
                    .child(field(
                        Input::new(&view.default_model_search).appearance(false).small(),
                        false,
                    ))
                    .child(
                        v_flex()
                            .id("default-model-list")
                            .max_h(rems(220. / 16.))
                            .overflow_y_scroll()
                            .children(options.iter().enumerate().map(|(ix, model)| {
                                let pick = model.clone();
                                let label = model.clone();
                                let path = path.clone();
                                v_flex()
                                    .id(("default-model-option", ix))
                                    .px_2()
                                    .py_1()
                                    .rounded_lg()
                                    .hover(|d| d.bg(crate::shared::ui::surface_hover()))
                                    .cursor_pointer()
                                    .text_sm()
                                    .text_color(crate::shared::ui::fg())
                                    .child(label)
                                    .on_click(cx.listener(move |this, _, window, cx| {
                                        if let Err(err) = super::save_default_model(&path, &pick) {
                                            eprintln!("gentle-shell-gpui: could not save the default model: {err}");
                                        }
                                        this.default_model_picker_open = false;
                                        this.reload(cx);
                                        this.default_model_search.update(cx, |state, cx| {
                                            state.set_value("", window, cx);
                                        });
                                        cx.notify();
                                    }))
                            })),
                    )
            }),`,
        replace: `        div().w_full().child(model_picker_ui(view, s, cx)),`,
      },
      {
        find: "    let toggle_label = if view.default_model_picker_open {\n        language::text(cx, \"settings.models.default_model_close\")\n    } else {\n        language::text(cx, \"settings.models.default_model_choose\")\n    };",
        replace: "    let _toggle_label = if view.default_model_picker_open {\n        language::text(cx, \"settings.models.default_model_close\")\n    } else {\n        language::text(cx, \"settings.models.default_model_choose\")\n    };",
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for the effort levels and default model no-match text",
    edits: [
      {
        find: "  \"settings.models.default_model_search\": \"Search models…\",",
        replace: "  \"settings.models.default_model_search\": \"Search models…\",\n  \"settings.models.default_model_no_match\": \"No models match\",\n  \"settings.models.effort.off\": \"Off\",\n  \"settings.models.effort.minimal\": \"Minimal\",\n  \"settings.models.effort.low\": \"Low\",\n  \"settings.models.effort.medium\": \"Medium\",\n  \"settings.models.effort.high\": \"High\",\n  \"settings.models.effort.xhigh\": \"XHigh\",\n  \"settings.models.effort.max\": \"Max\",",
      },
    ],
  },
];

// 1. Default model picker: collapsed trigger button that opens a popover with
//    the searchable, grouped list (the composer picker's look) instead of an
//    always-open list. Thinking level likewise sits behind a button.
// 2. Data directory: a "Choose…" button beside the field opens the native
//    folder dialog and writes the chosen path into dataDir.
// 3. Providers: the add form is a popover opened by the button, with the
//    provider's name, Base URL, API key (masked, with a reveal toggle) and
//    models, plus the list of providers already configured.

const MODEL_PICKER = `use crate::shared::ui;
use gpui_kit::component::ActiveTheme as _;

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

/// The default-model row: the chosen model in a button that opens the searchable
/// picker popover (grouped by provider, with context, price and reasoning chips).
pub(crate) fn model_picker_ui(
    view: &SettingsView,
    s: &Snapshot,
    cx: &mut Context<SettingsView>,
) -> Div {
    use gpui_kit::component::popover::Popover;
    use gpui_kit::component::{Icon, Sizable as _, h_flex};
    use gpui_kit::prelude::FluentBuilder as _;
    use gpui_kit::*;
    let path = s.agent.join("settings.json");
    let current = s.default_model.clone().unwrap_or_default();
    let open = view.default_model_picker_open;
    let weak = cx.entity().downgrade();
    let toggle = weak.clone();
    let label = if current.is_empty() {
        language::text(cx, "settings.models.default_model_choose")
    } else {
        current.clone()
    };
    let trigger = ActionButton::new("default-model-toggle")
        .small()
        .w_full()
        .label(label)
        .dropdown_caret(true);
    let query = view.default_model_search.read(cx).value().trim().to_lowercase();
    let options: Vec<String> = view
        .default_model_options
        .iter()
        .filter(|model| query.is_empty() || model.to_lowercase().contains(&query))
        .cloned()
        .collect();
    let prices = view.default_model_prices.clone();
    let meta = view.default_model_meta.clone();
    let search = view.default_model_search.clone();
    let picker = Popover::new("default-model-popover")
        .anchor(Anchor::TopLeft)
        .trigger(trigger)
        .open(open)
        .track_focus(&search.focus_handle(cx))
        .on_open_change(move |open, window, cx| {
            let _ = toggle.update(cx, |this, cx| {
                this.default_model_picker_open = *open;
                if *open {
                    this.default_model_search.update(cx, |state, cx| {
                        state.set_value("", window, cx);
                        state.focus(window, cx);
                    });
                }
                cx.notify();
            });
        })
        .w(rems(420. / 16.))
        .appearance(false)
        .content(move |_, _, cx| {
            let mut previous_provider = String::new();
            let list = v_flex()
                .id("default-model-list")
                .max_h(rems(320. / 16.))
                .overflow_y_scroll()
                .px(rems(6. / 16.))
                .pb(rems(6. / 16.))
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
                    let weak_row = weak.clone();
                    let is_current = *model == current;
                    let price = prices.get(model.as_str()).cloned().unwrap_or_default();
                    let (ctx, reasoning) = meta.get(model.as_str()).cloned().unwrap_or_default();
                    let row = ui::picker_row(
                        ("default-model-option", ix),
                        false,
                        is_current,
                        None,
                        h_flex()
                            .flex_1()
                            .min_w_0()
                            .gap_2()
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
                            }),
                    )
                    .on_click(move |_, _, cx| {
                        if let Err(err) = super::save_default_model(&path, &pick) {
                            eprintln!("gentle-shell-gpui: could not save the default model: {err}");
                        }
                        let _ = weak_row.update(cx, |this, cx| {
                            this.default_model_picker_open = false;
                            this.reload(cx);
                            cx.notify();
                        });
                    });
                    header.into_iter().chain(std::iter::once(row.into_any_element())).collect()
                }));
            let list: gpui_kit::AnyElement = if options.is_empty() {
                div()
                    .px_3()
                    .py_4()
                    .text_size(rems(12. / 16.))
                    .text_color(ui::faint())
                    .child(language::text(cx, "settings.models.default_model_no_match"))
                    .into_any_element()
            } else {
                list.into_any_element()
            };
            let content = v_flex()
                .w_full()
                .font_family(cx.theme().font_family.clone())
                .text_color(ui::fg())
                .child(ui::search_well(&search))
                .child(list);
            ui::island(cx)
                .w_full()
                .child(ui::popover_in(ElementId::Name("default-model-in".into()), content))
                .into_any_element()
        });
    div().w_full().child(picker)
}

/// The default thinking-level row: the chosen level in a button that opens a
/// small popover listing the levels.
pub(crate) fn effort_picker_ui(
    view: &SettingsView,
    s: &Snapshot,
    cx: &mut Context<SettingsView>,
) -> Div {
    use gpui_kit::component::popover::Popover;
    use gpui_kit::component::{Sizable as _, h_flex};
    use gpui_kit::prelude::FluentBuilder as _;
    use gpui_kit::*;
    let path = s.agent.join("settings.json");
    let levels = gentle_core::profiles::THINKING_LEVELS;
    let current = s.default_thinking.clone().unwrap_or_else(|| "medium".into());
    let open = view.default_effort_picker_open;
    let weak = cx.entity().downgrade();
    let toggle = weak.clone();
    let trigger = ActionButton::new("default-effort-toggle")
        .small()
        .label(language::text(cx, thinking_label_key(&current)))
        .dropdown_caret(true);
    let picker = Popover::new("default-effort-popover")
        .anchor(Anchor::TopLeft)
        .trigger(trigger)
        .open(open)
        .on_open_change(move |open, _, cx| {
            let _ = toggle.update(cx, |this, cx| {
                this.default_effort_picker_open = *open;
                cx.notify();
            });
        })
        .w(rems(220. / 16.))
        .appearance(false)
        .content(move |_, _, cx| {
            let list = v_flex()
                .id("default-effort-list")
                .px(rems(6. / 16.))
                .py(rems(6. / 16.))
                .children(levels.iter().enumerate().map(|(ix, level)| {
                    let level = *level;
                    let path = path.clone();
                    let weak_row = weak.clone();
                    let chosen = current == level;
                    ui::picker_row(
                        ("default-effort-option", ix),
                        false,
                        chosen,
                        None,
                        h_flex()
                            .flex_1()
                            .min_w_0()
                            .child(
                                div()
                                    .text_size(rems(13. / 16.))
                                    .text_color(if chosen { ui::accent() } else { ui::fg() })
                                    .child(language::text(cx, thinking_label_key(level))),
                            ),
                    )
                    .on_click(move |_, _, cx| {
                        if let Err(err) = save_default_effort(&path, level) {
                            eprintln!("gentle-shell-gpui: could not save the default thinking level: {err}");
                        }
                        let _ = weak_row.update(cx, |this, cx| {
                            this.default_effort_picker_open = false;
                            this.reload(cx);
                            cx.notify();
                        });
                    })
                }));
            let content = v_flex()
                .w_full()
                .font_family(cx.theme().font_family.clone())
                .text_color(ui::fg())
                .child(list);
            ui::island(cx)
                .w_full()
                .child(ui::popover_in(ElementId::Name("default-effort-in".into()), content))
                .into_any_element()
        });
    div().w_full().child(picker)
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

export const R26_EDITS = [
  {
    file: "crates/app/src/features/settings/mod.rs",
    what: "Settings state: default-model / effort picker open flags, chosen-data-dir button and provider popover",
    edits: [
      {
        find: "    default_model_picker_open: bool,\n    default_model_options: Vec<String>,",
        replace: "    default_model_picker_open: bool,\n    default_effort_picker_open: bool,\n    default_model_options: Vec<String>,",
      },
      {
        find: "            default_model_picker_open: false,\n            default_model_options,",
        replace: "            default_model_picker_open: false,\n            default_effort_picker_open: false,\n            default_model_options,",
      },
      {
        find: "pub use claude::forget_claude_auth;",
        replace: "/// Write `dataDir` into the app's settings.json (the backend reads it on its\n/// next start), as the field's own Enter handler does.\npub(crate) fn save_data_dir(value: &str, cx: &mut App) {\n    let value = value.trim();\n    let saved = if value.is_empty() {\n        serde_json::Value::Null\n    } else {\n        serde_json::Value::String(value.to_string())\n    };\n    if let Some(path) = crate::shared::themes::store_path()\n        && let Err(err) = crate::shared::themes::write_key(&path, \"dataDir\", saved)\n    {\n        eprintln!(\"gentle-shell-gpui: could not save dataDir: {err}\");\n    }\n    let _ = cx;\n}\n\n/// The providers models.json lists with their base URLs and model counts.\npub(crate) fn provider_rows(agent: &std::path::Path) -> Vec<(String, String, usize)> {\n    let Ok(text) = std::fs::read_to_string(agent.join(\"models.json\")) else {\n        return Vec::new();\n    };\n    let Ok(value) = serde_json::from_str::<serde_json::Value>(&text) else {\n        return Vec::new();\n    };\n    let mut rows: Vec<(String, String, usize)> = value[\"providers\"]\n        .as_object()\n        .into_iter()\n        .flatten()\n        .map(|(name, config)| {\n            (\n                name.clone(),\n                config[\"baseUrl\"].as_str().unwrap_or_default().to_string(),\n                config[\"models\"].as_array().map_or(0, |m| m.len()),\n            )\n        })\n        .collect();\n    rows.sort_by(|a, b| a.0.cmp(&b.0));\n    rows\n}\n\npub use claude::forget_claude_auth;",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/models.rs",
    what: "Collapsed picker popovers for the default model and thinking level, provider popover",
    edits: [
      {
        find: "fn thinking_label_key(level: &str) -> &'static str {\n        match level {\n            \"off\" => \"settings.models.effort.off\",\n            \"minimal\" => \"settings.models.effort.minimal\",\n            \"low\" => \"settings.models.effort.low\",\n            \"medium\" => \"settings.models.effort.medium\",\n            \"high\" => \"settings.models.effort.high\",\n            \"xhigh\" => \"settings.models.effort.xhigh\",\n            \"max\" => \"settings.models.effort.max\",\n            _ => \"settings.models.effort.medium\",\n        }\n    }\n\npub(crate) fn model_picker_ui(\n        view: &SettingsView,\n        s: &Snapshot,\n        cx: &mut Context<SettingsView>,\n    ) -> Div {\n        use gpui_kit::component::input::Input;\n        use gpui_kit::component::{Icon, Sizable as _, h_flex};\n        use gpui_kit::prelude::FluentBuilder as _;\n        use crate::shared::ui;\n        let path = s.agent.join(\"settings.json\");\n        let query = view.default_model_search.read(cx).value().trim().to_lowercase();\n        let options: Vec<String> = view\n            .default_model_options\n            .iter()\n            .filter(|model| query.is_empty() || model.to_lowercase().contains(&query))\n            .cloned()\n            .collect();\n        let thinking = s.default_thinking.clone().unwrap_or_else(|| \"medium\".into());\n        let levels = gentle_core::profiles::THINKING_LEVELS;\n        let selected = levels.iter().position(|l| *l == thinking).unwrap_or(3);\n        let current = s.default_model.clone().unwrap_or_default();\n        let mut previous_provider = String::new();\n        let mut list = v_flex()\n            .id(\"default-model-list\")\n            .max_h(rems(300. / 16.))\n            .overflow_y_scroll()\n            .px(rems(6. / 16.))\n            .children(options.iter().enumerate().flat_map(|(ix, model)| -> Vec<gpui_kit::AnyElement> {\n                let (provider, _) = model.split_once('/').unwrap_or((model.as_str(), \"\"));\n                let header: Option<gpui_kit::AnyElement> = if provider != previous_provider {\n                    previous_provider = provider.to_string();\n                    Some(\n                        v_flex()\n                            .gap_1p5()\n                            .px_2()\n                            .pt_2()\n                            .pb_1()\n                            .child(\n                                h_flex()\n                                    .gap_1p5()\n                                    .child(\n                                        div()\n                                            .size(rems(6. / 16.))\n                                            .rounded_full()\n                                            .bg(ui::provider_color(provider)),\n                                    )\n                                    .child(ui::section_label(provider.to_string())),\n                            )\n                            .into_any_element(),\n                    )\n                } else {\n                    None\n                };\n                let pick = model.clone();\n                let path = path.clone();\n                let is_current = *model == current;\n                let price = view.default_model_prices.get(model.as_str()).cloned().unwrap_or_default();\n                let (ctx, reasoning) = view\n                    .default_model_meta\n                    .get(model.as_str())\n                    .cloned()\n                    .unwrap_or_default();\n                let row = h_flex()\n                    .id((\"default-model-option\", ix))\n                    .w_full()\n                    .gap_2()\n                    .px_3()\n                    .py_1p5()\n                    .rounded(rems(ui::ISLAND_ROW / 16.))\n                    .cursor_pointer()\n                    .hover(|d| d.bg(ui::surface_hover()))\n                    .when(is_current, |d| d.bg(ui::surface_hover()))\n                    .child(\n                        div()\n                            .flex_1()\n                            .min_w_0()\n                            .overflow_hidden()\n                            .text_ellipsis()\n                            .whitespace_nowrap()\n                            .text_size(rems(13. / 16.))\n                            .text_color(if is_current { ui::accent() } else { ui::fg() })\n                            .child(model.clone()),\n                    )\n                    .when(!ctx.is_empty(), |d| {\n                        d.child(ui::chip(ctx, ui::muted()).border_0().rounded_full())\n                    })\n                    .when(!price.is_empty(), |d| {\n                        d.child(ui::chip(price, ui::success()).border_0().rounded_full())\n                    })\n                    .when(reasoning, |d| {\n                        d.child(\n                            ui::chip(\n                                language::text(cx, \"session.picker.reasoning\"),\n                                ui::petal(),\n                            )\n                            .border_0()\n                            .rounded_full(),\n                        )\n                    })\n                    .when(is_current, |d| {\n                        d.child(Icon::new(IconName::Check).xsmall().text_color(ui::accent()))\n                    })\n                    .on_click(cx.listener(move |this, _, _, cx| {\n                        if let Err(err) = super::save_default_model(&path, &pick) {\n                            eprintln!(\"gentle-shell-gpui: could not save the default model: {err}\");\n                        }\n                        this.reload(cx);\n                        cx.notify();\n                    }));\n                header.into_iter().chain(std::iter::once(row.into_any_element())).collect()\n            }));\n        if options.is_empty() {\n            list = list.child(\n                div()\n                    .px_3()\n                    .py_4()\n                    .text_size(rems(12. / 16.))\n                    .text_color(ui::faint())\n                    .child(language::text(cx, \"settings.models.default_model_no_match\")),\n            );\n        }\n        v_flex()\n            .w_full()\n            .gap_2()\n            .child(\n                ui::field().child(\n                    h_flex()\n                        .items_center()\n                        .gap_2()\n                        .px_1()\n                        .child(Icon::new(IconName::Search).xsmall().text_color(ui::faint()))\n                        .child(\n                            div()\n                                .flex_1()\n                                .min_w_0()\n                                .child(Input::new(&view.default_model_search).appearance(false)),\n                        ),\n                ),\n            )\n            .child(div().relative().child(list))\n            .child(\n                h_flex()\n                    .items_center()\n                    .justify_between()\n                    .gap_3()\n                    .pt_2()\n                    .child(\n                        div()\n                            .text_sm()\n                            .text_color(ui::fg())\n                            .child(language::text(cx, \"settings.models.default_effort\")),\n                    )\n                    .child(\n                        ui::segmented(\n                            \"default-effort\",\n                            language::text(cx, \"settings.models.default_effort\"),\n                            &levels\n                                .iter()\n                                .map(|l| language::text(cx, thinking_label_key(l)))\n                                .collect::<Vec<_>>(),\n                            Some(selected),\n                            cx.listener(|_, index: &usize, _, cx| {\n                                let level = gentle_core::profiles::THINKING_LEVELS[*index];\n                                if let Err(err) = save_default_effort(\n                                    &pi_rpc::resolve_homes().agent.join(\"settings.json\"),\n                                    level,\n                                ) {\n                                    eprintln!(\"gentle-shell-gpui: could not save the default thinking level: {err}\");\n                                }\n                                cx.notify();\n                            }),\n                        ),\n                    ),\n            )\n    }\n\npub(crate) fn save_default_effort(path: &std::path::Path, level: &str) -> Result<(), String> {\n        let mut object = match std::fs::read_to_string(path) {\n            Ok(text) => serde_json::from_str::<serde_json::Value>(&text)\n                .ok()\n                .and_then(|v| v.as_object().cloned())\n                .unwrap_or_default(),\n            Err(_) => serde_json::Map::new(),\n        };\n        object.insert(\"defaultThinkingLevel\".into(), serde_json::Value::String(level.into()));\n        if let Some(dir) = path.parent() {\n            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;\n        }\n        let text = serde_json::to_string_pretty(&serde_json::Value::Object(object))\n            .map_err(|e| e.to_string())?;\n        std::fs::write(path, text + \"\\n\").map_err(|e| e.to_string())\n    }",
        replace: MODEL_PICKER,
      },
      {
        find: "        if s.enabled_models.is_empty() {\n            language::text(cx, \"settings.models.all\")\n        } else {\n            s.enabled_models.join(\", \")\n        },\n    ))\n}",
        replace: "        if s.enabled_models.is_empty() {\n            language::text(cx, \"settings.models.all\")\n        } else {\n            s.enabled_models.join(\", \")\n        },\n    ))\n}\n\npub(super) fn models_defaults_section(\n    view: &SettingsView,\n    s: &Snapshot,\n    cx: &mut Context<SettingsView>,\n) -> Div {\n    section(\n        IconName::Cpu,\n        language::text(cx, \"settings.models.defaults.section\"),\n    )\n    .child(stacked(\n        language::text(cx, \"settings.models.default_model_edit\"),\n        Some(language::text(cx, \"settings.models.default_model_edit_hint\").into()),\n        div().w_full().child(model_picker_ui(view, s, cx)),\n    ))\n    .child(row(\n        language::text(cx, \"settings.models.default_effort\"),\n        or_dash(&s.default_thinking, \"medium\"),\n    ))\n    .child(stacked(\n        language::text(cx, \"settings.models.default_effort\"),\n        None,\n        div().w_full().child(effort_picker_ui(view, s, cx)),\n    ))\n}",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/pages/mod.rs",
    what: "Use the picker-based default-model section",
    edits: [
      {
        find: "                snapshot.map(|s| page_.child(models::models_section(self, s, cx)))",
        replace: "                snapshot.map(|s| page_.child(models::models_defaults_section(self, s, cx)))",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/pages/general.rs",
    what: "Data directory: native folder picker button beside the field",
    edits: [
      {
        find: "        .child(stacked(\n            language::text(cx, \"settings.data.dir\"),\n            Some(language::text(cx, \"settings.data.dir.hint\").into()),\n            field(Input::new(&view.data_dir).appearance(false), false),\n        )),",
        replace: "        .child(stacked(\n            language::text(cx, \"settings.data.dir\"),\n            Some(language::text(cx, \"settings.data.dir.hint\").into()),\n            h_flex()\n                .gap_2()\n                .items_center()\n                .child(div().flex_1().min_w_0().child(field(Input::new(&view.data_dir).appearance(false), false)))\n                .child(\n                    ActionButton::new(\"data-dir-choose\")\n                        .secondary()\n                        .small()\n                        .icon(Icon::new(IconName::FolderOpen))\n                        .label(language::text(cx, \"settings.data.dir.choose\"))\n                        .on_click(cx.listener(|this, _, window, cx| {\n                            let prompt = language::text(cx, \"settings.data.dir.choose\");\n                            let paths = cx.prompt_for_paths(PathPromptOptions {\n                                files: false,\n                                directories: true,\n                                multiple: false,\n                                prompt: Some(prompt.into()),\n                            });\n                            cx.spawn_in(window, async move |this, cx| {\n                                let Ok(Ok(Some(paths))) = paths.await else {\n                                    return;\n                                };\n                                let Some(path) = paths.into_iter().next() else {\n                                    return;\n                                };\n                                let text = path.to_string_lossy().to_string();\n                                let _ = this.update_in(cx, |this, window, cx| {\n                                    this.data_dir.update(cx, |state, cx| {\n                                        state.set_value(text.clone(), window, cx);\n                                    });\n                                    super::super::save_data_dir(&text, cx);\n                                    cx.notify();\n                                });\n                            })\n                            .detach();\n                        })),\n                ),\n        )),",
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for the data-dir chooser",
    edits: [
      {
        find: "  \"settings.data.dir\": \"Data directory\",",
        replace: "  \"settings.data.dir\": \"Data directory\",\n  \"settings.data.dir.choose\": \"Choose folder…\",",
      },
    ],
  },
];

// Default model picker: search and choose from the agent's models.json models,
// saving provider/model into the agent's settings.json.

export const DEFAULT_MODEL_EDITS = [
  {
    file: "crates/app/src/features/settings/mod.rs",
    what: "Default model picker state, model options and saving helpers",
    edits: [
      {
        find: "    data_dir: Entity<InputState>,\n    _data_dir: Subscription,",
        replace: "    data_dir: Entity<InputState>,\n    _data_dir: Subscription,\n    /// The default model picker's search and open state (Configuration ›\n    /// Models › Model defaults).\n    default_model_search: Entity<InputState>,\n    _default_model_search: Subscription,\n    default_model_picker_open: bool,\n    default_model_options: Vec<String>,",
      },
      {
        find: "        let theme_search = cx.new(|cx| {",
        replace: "        let default_model_search = cx.new(|cx| {\n            InputState::new(window, cx).placeholder(crate::shared::language::text(\n                cx,\n                \"settings.models.default_model_search\",\n            ))\n        });\n        let default_model_search_subscription = cx.subscribe(\n            &default_model_search,\n            |_, _, event: &InputEvent, cx| {\n                if matches!(event, InputEvent::Change) {\n                    cx.notify();\n                }\n            },\n        );\n        let default_model_options = read_model_options(&pi_rpc::resolve_homes().agent);\n        let theme_search = cx.new(|cx| {",
      },
      {
        find: "            data_dir,\n            _data_dir: data_dir_subscription,",
        replace: "            data_dir,\n            _data_dir: data_dir_subscription,\n            default_model_search,\n            _default_model_search: default_model_search_subscription,\n            default_model_picker_open: false,\n            default_model_options,",
      },
      {
        find: "pub use claude::forget_claude_auth;",
        replace: "/// The models the agent's models.json lists, as `provider/model`.\npub(crate) fn read_model_options(agent: &std::path::Path) -> Vec<String> {\n    let Ok(text) = std::fs::read_to_string(agent.join(\"models.json\")) else {\n        return Vec::new();\n    };\n    let Ok(value) = serde_json::from_str::<serde_json::Value>(&text) else {\n        return Vec::new();\n    };\n    let mut out = Vec::new();\n    if let Some(providers) = value[\"providers\"].as_object() {\n        for (provider, config) in providers {\n            if let Some(models) = config[\"models\"].as_array() {\n                for model in models {\n                    if let Some(id) = model[\"id\"].as_str() {\n                        out.push(format!(\"{provider}/{id}\"));\n                    }\n                }\n            }\n        }\n    }\n    out.sort();\n    out.dedup();\n    out\n}\n\n/// Save `provider/model` into the agent's settings.json, keeping other keys.\n/// A bare model keeps the provider already saved; an empty string clears both.\npub(crate) fn save_default_model(\n    path: &std::path::Path,\n    value: &str,\n) -> Result<(), String> {\n    let mut object = match std::fs::read_to_string(path) {\n        Ok(text) => serde_json::from_str::<serde_json::Value>(&text)\n            .ok()\n            .and_then(|v| v.as_object().cloned())\n            .unwrap_or_default(),\n        Err(_) => serde_json::Map::new(),\n    };\n    let value = value.trim();\n    if value.is_empty() {\n        object.remove(\"defaultProvider\");\n        object.remove(\"defaultModel\");\n    } else if let Some((provider, model)) = value.split_once('/') {\n        object.insert(\"defaultProvider\".into(), serde_json::Value::String(provider.trim().into()));\n        object.insert(\"defaultModel\".into(), serde_json::Value::String(model.trim().into()));\n    } else {\n        object.insert(\"defaultModel\".into(), serde_json::Value::String(value.into()));\n    }\n    if let Some(dir) = path.parent() {\n        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;\n    }\n    let text = serde_json::to_string_pretty(&serde_json::Value::Object(object))\n        .map_err(|e| e.to_string())?;\n    std::fs::write(path, text + \"\\n\").map_err(|e| e.to_string())\n}\n\npub use claude::forget_claude_auth;",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/pages/mod.rs",
    what: "Pass the view to the models defaults page",
    edits: [
      {
        find: "                snapshot.map(|s| page_.child(models::models_section(s, cx)))",
        replace: "                snapshot.map(|s| page_.child(models::models_section(self, s, cx)))",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/models.rs",
    what: "Searchable default model picker on Model defaults",
    edits: [
      {
        find: "use super::layout::{Tone, actions, note, or_dash, row, section};",
        replace: "use super::layout::{Tone, actions, field, note, or_dash, row, section, stacked};\nuse gpui_kit::component::input::Input;\nuse gpui_kit::component::{Sizable as _, v_flex};\nuse gpui_kit::prelude::FluentBuilder as _;",
      },
      {
        find: "pub(super) fn models_section(s: &Snapshot, cx: &App) -> Div {\n    section(\n        IconName::Cpu,\n        language::text(cx, \"settings.models.defaults.section\"),\n    )\n    .child(row(\n        language::text(cx, \"settings.models.default_model\"),\n        or_dash(\n            &s.default_model,\n            &language::text(cx, \"settings.models.default_model_fallback\"),\n        ),\n    ))\n    .child(row(\n        language::text(cx, \"settings.models.default_effort\"),\n        or_dash(&s.default_thinking, \"medium\"),\n    ))\n    .child(row(\n        language::text(cx, \"settings.models.scoped\"),\n        if s.enabled_models.is_empty() {\n            language::text(cx, \"settings.models.all\")\n        } else {\n            s.enabled_models.join(\", \")\n        },\n    ))\n}",
        replace: "pub(super) fn models_section(\n    view: &SettingsView,\n    s: &Snapshot,\n    cx: &mut Context<SettingsView>,\n) -> Div {\n    let path = s.agent.join(\"settings.json\");\n    let query = view.default_model_search.read(cx).value().trim().to_lowercase();\n    let options: Vec<String> = view\n        .default_model_options\n        .iter()\n        .filter(|model| query.is_empty() || model.to_lowercase().contains(&query))\n        .take(120)\n        .cloned()\n        .collect();\n    let toggle_label = if view.default_model_picker_open {\n        language::text(cx, \"settings.models.default_model_close\")\n    } else {\n        language::text(cx, \"settings.models.default_model_choose\")\n    };\n    section(\n        IconName::Cpu,\n        language::text(cx, \"settings.models.defaults.section\"),\n    )\n    .child(row(\n        language::text(cx, \"settings.models.default_model\"),\n        or_dash(\n            &s.default_model,\n            &language::text(cx, \"settings.models.default_model_fallback\"),\n        ),\n    ))\n    .child(stacked(\n        language::text(cx, \"settings.models.default_model_edit\"),\n        Some(language::text(cx, \"settings.models.default_model_edit_hint\").into()),\n        v_flex()\n            .w_full()\n            .gap_2()\n            .child(\n                ActionButton::new(\"default-model-toggle\")\n                    .secondary()\n                    .small()\n                    .label(toggle_label)\n                    .on_click(cx.listener(|this, _, _, cx| {\n                        this.default_model_picker_open = !this.default_model_picker_open;\n                        cx.notify();\n                    })),\n            )\n            .when(view.default_model_picker_open, |panel| {\n                panel\n                    .child(field(\n                        Input::new(&view.default_model_search).appearance(false).small(),\n                        false,\n                    ))\n                    .child(\n                        v_flex()\n                            .id(\"default-model-list\")\n                            .max_h(rems(220. / 16.))\n                            .overflow_y_scroll()\n                            .children(options.iter().enumerate().map(|(ix, model)| {\n                                let pick = model.clone();\n                                let label = model.clone();\n                                let path = path.clone();\n                                v_flex()\n                                    .id((\"default-model-option\", ix))\n                                    .px_2()\n                                    .py_1()\n                                    .rounded_lg()\n                                    .hover(|d| d.bg(crate::shared::ui::surface_hover()))\n                                    .cursor_pointer()\n                                    .text_sm()\n                                    .text_color(crate::shared::ui::fg())\n                                    .child(label)\n                                    .on_click(cx.listener(move |this, _, window, cx| {\n                                        if let Err(err) = super::save_default_model(&path, &pick) {\n                                            eprintln!(\"gentle-shell-gpui: could not save the default model: {err}\");\n                                        }\n                                        this.default_model_picker_open = false;\n                                        this.reload(cx);\n                                        this.default_model_search.update(cx, |state, cx| {\n                                            state.set_value(\"\", window, cx);\n                                        });\n                                        cx.notify();\n                                    }))\n                            })),\n                    )\n            }),\n    ))\n    .child(row(\n        language::text(cx, \"settings.models.default_effort\"),\n        or_dash(&s.default_thinking, \"medium\"),\n    ))\n    .child(row(\n        language::text(cx, \"settings.models.scoped\"),\n        if s.enabled_models.is_empty() {\n            language::text(cx, \"settings.models.all\")\n        } else {\n            s.enabled_models.join(\", \")\n        },\n    ))\n}",
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for the default model picker",
    edits: [
      {
        find: "  \"settings.models.default_model_fallback\": \"first signed-in model\",",
        replace: "  \"settings.models.default_model_fallback\": \"first signed-in model\",\n  \"settings.models.default_model_edit\": \"Default model\",\n  \"settings.models.default_model_edit_hint\": \"Search and choose a model from models.json; the choice is saved as defaultProvider and defaultModel in the agent's settings.json.\",\n  \"settings.models.default_model_choose\": \"Choose a model\",\n  \"settings.models.default_model_close\": \"Close the list\",\n  \"settings.models.default_model_search\": \"Search models…\",",
      },
    ],
  },
];

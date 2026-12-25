// Make the default model editable from Configuration › Models › Model defaults.

export const DEFAULT_MODEL_EDITS = [
  {
    file: "crates/app/src/features/settings/mod.rs",
    what: "Default model input (agent settings.json defaultProvider/defaultModel)",
    edits: [
      {
        find: "    data_dir: Entity<InputState>,\n    _data_dir: Subscription,",
        replace: "    data_dir: Entity<InputState>,\n    _data_dir: Subscription,\n    /// The default model typed as `provider/model` in Configuration › Models\n    /// › Model defaults (agent settings.json defaultProvider/defaultModel).\n    default_model_input: Entity<InputState>,\n    _default_model_input: Subscription,",
      },
      {
        find: "        let theme_search = cx.new(|cx| {",
        replace: "        let agent_settings_path = pi_rpc::resolve_homes().agent.join(\"settings.json\");\n        let current_default = crate::features::settings::snapshot_current_default(&agent_settings_path);\n        let default_model_input = cx.new(|cx| {\n            let mut state = InputState::new(window, cx)\n                .placeholder(crate::shared::language::text(cx, \"settings.models.default_model_placeholder\"));\n            state.set_value(current_default, window, cx);\n            state\n        });\n        let default_model_subscription = cx.subscribe(&default_model_input, {\n            let path = agent_settings_path.clone();\n            move |_, input, event: &InputEvent, cx| {\n                if matches!(event, InputEvent::PressEnter { .. } | InputEvent::Blur) {\n                    let value = input.read(cx).value().trim().to_string();\n                    if let Err(err) = crate::features::settings::save_default_model(&path, &value) {\n                        eprintln!(\"gentle-shell-gpui: could not save the default model: {err}\");\n                    }\n                }\n            }\n        });\n        let theme_search = cx.new(|cx| {",
      },
      {
        find: "            data_dir,\n            _data_dir: data_dir_subscription,",
        replace: "            data_dir,\n            _data_dir: data_dir_subscription,\n            default_model_input,\n            _default_model_input: default_model_subscription,",
      },
      {
        find: "pub use claude::forget_claude_auth;",
        replace: "/// The agent's default model as `provider/model` for the settings input.\npub(crate) fn snapshot_current_default(path: &std::path::Path) -> String {\n    let Ok(text) = std::fs::read_to_string(path) else {\n        return String::new();\n    };\n    let Ok(value) = serde_json::from_str::<serde_json::Value>(&text) else {\n        return String::new();\n    };\n    gentle_core::agent_settings::default_model(&value)\n        .map(|model| model.to_string())\n        .unwrap_or_default()\n}\n\n/// Save `provider/model` into the agent's settings.json, keeping other keys.\n/// A bare model keeps the provider already saved; an empty string clears both.\npub(crate) fn save_default_model(\n    path: &std::path::Path,\n    value: &str,\n) -> Result<(), String> {\n    let mut object = match std::fs::read_to_string(path) {\n        Ok(text) => serde_json::from_str::<serde_json::Value>(&text)\n            .ok()\n            .and_then(|v| v.as_object().cloned())\n            .unwrap_or_default(),\n        Err(_) => serde_json::Map::new(),\n    };\n    let value = value.trim();\n    if value.is_empty() {\n        object.remove(\"defaultProvider\");\n        object.remove(\"defaultModel\");\n    } else if let Some((provider, model)) = value.split_once('/') {\n        object.insert(\"defaultProvider\".into(), serde_json::Value::String(provider.trim().into()));\n        object.insert(\"defaultModel\".into(), serde_json::Value::String(model.trim().into()));\n    } else {\n        object.insert(\"defaultModel\".into(), serde_json::Value::String(value.into()));\n    }\n    if let Some(dir) = path.parent() {\n        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;\n    }\n    let text = serde_json::to_string_pretty(&serde_json::Value::Object(object))\n        .map_err(|e| e.to_string())?;\n    std::fs::write(path, text + \"\\n\").map_err(|e| e.to_string())\n}\n\npub use claude::forget_claude_auth;",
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
    what: "Editable default model field on Model defaults",
    edits: [
      {
        find: "use super::layout::{Tone, actions, note, or_dash, row, section};",
        replace: "use super::layout::{Tone, actions, field, note, or_dash, row, section, stacked};\nuse gpui_kit::component::input::Input;",
      },
      {
        find: "pub(super) fn models_section(s: &Snapshot, cx: &App) -> Div {\n    section(\n        IconName::Cpu,\n        language::text(cx, \"settings.models.defaults.section\"),\n    )\n    .child(row(\n        language::text(cx, \"settings.models.default_model\"),\n        or_dash(\n            &s.default_model,\n            &language::text(cx, \"settings.models.default_model_fallback\"),\n        ),\n    ))",
        replace: "pub(super) fn models_section(view: &SettingsView, s: &Snapshot, cx: &mut Context<SettingsView>) -> Div {\n    section(\n        IconName::Cpu,\n        language::text(cx, \"settings.models.defaults.section\"),\n    )\n    .child(row(\n        language::text(cx, \"settings.models.default_model\"),\n        or_dash(\n            &s.default_model,\n            &language::text(cx, \"settings.models.default_model_fallback\"),\n        ),\n    ))\n    .child(stacked(\n        language::text(cx, \"settings.models.default_model_edit\"),\n        Some(language::text(cx, \"settings.models.default_model_edit_hint\").into()),\n        field(Input::new(&view.default_model_input).appearance(false), false),\n    ))",
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for editing the default model",
    edits: [
      {
        find: "  \"settings.models.default_model_fallback\": \"first signed-in model\",",
        replace: "  \"settings.models.default_model_fallback\": \"first signed-in model\",\n  \"settings.models.default_model_edit\": \"Change the default model\",\n  \"settings.models.default_model_edit_hint\": \"Type provider/model (for example magpie/auto/qfmodel) and press Enter. A bare model id keeps the current provider; clear it to unset.\",\n  \"settings.models.default_model_placeholder\": \"provider/model\",",
      },
    ],
  },
];

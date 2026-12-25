// Remaining smooth-scroll scroll_y surfaces and the custom/official provider form.

export const MORE_EDITS = [
  {
    file: "crates/app/src/features/session/agents.rs",
    what: "Smooth scroll for the agents panel's left list and state for the dock list",
    edits: [
      {
        find: "    /// The detail pane's eased wheel scroll.\n    pub(crate) detail_smooth: crate::shared::smooth_scroll::Smooth,\n}",
        replace: "    /// The detail pane's eased wheel scroll.\n    pub(crate) detail_smooth: crate::shared::smooth_scroll::Smooth,\n    /// The non-activity left list's scroll and eased wheel scroll.\n    pub(crate) left_scroll: ScrollHandle,\n    pub(crate) left_smooth: crate::shared::smooth_scroll::Smooth,\n}",
      },
      {
        find: "                div()\n                    .id(\"agents-left\")\n                    .flex_1()\n                    .min_h_0()\n                    .scroll_y()\n                    .child(left_body)\n                    .into_any_element()",
        replace: "                div()\n                    .id(\"agents-left\")\n                    .flex_1()\n                    .min_h_0()\n                    .overflow_hidden()\n                    .track_scroll(&self.agents_panel.left_scroll)\n                    .on_scroll(cx.listener(|this, event: &ScrollEvent, window, _cx| {\n                        crate::shared::smooth_scroll::wheel_handle(\n                            &this.agents_panel.left_scroll,\n                            &mut this.agents_panel.left_smooth,\n                            event,\n                            window,\n                        );\n                    }))\n                    .child(left_body)\n                    .into_any_element()",
      },
      {
        find: "    /// The activity thread's eased wheel scroll.\n    pub(crate) follow_smooth: crate::shared::smooth_scroll::Smooth,\n}\n\npub fn status_color",
        replace: "    /// The activity thread's eased wheel scroll.\n    pub(crate) follow_smooth: crate::shared::smooth_scroll::Smooth,\n    /// The docked helpers list's scroll and eased wheel scroll.\n    pub(crate) list_scroll: ScrollHandle,\n    pub(crate) list_smooth: crate::shared::smooth_scroll::Smooth,\n}\n\npub fn status_color",
      },
    ],
  },
  {
    file: "crates/app/src/features/session/agents_dock.rs",
    what: "Ease the docked agents list scroll on wheel",
    edits: [
      {
        find: "            .size_full()\n            .min_h_0()\n            .scroll_y()\n            .p_2()\n            .gap_0p5()",
        replace: "            .size_full()\n            .min_h_0()\n            .overflow_hidden()\n            .track_scroll(&self.agents_dock.list_scroll)\n            .on_scroll(cx.listener(|this, event: &ScrollEvent, window, _cx| {\n                crate::shared::smooth_scroll::wheel_handle(\n                    &this.agents_dock.list_scroll,\n                    &mut this.agents_dock.list_smooth,\n                    event,\n                    window,\n                );\n            }))\n            .p_2()\n            .gap_0p5()",
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view/rail.rs",
    what: "Step the remaining smooth scroll surfaces",
    edits: [
      {
        find: "            (\n                &self.agents_dock.follow.scroll,\n                &mut self.agents_dock.follow_smooth,\n            ),\n        ];",
        replace: "            (\n                &self.agents_dock.follow.scroll,\n                &mut self.agents_dock.follow_smooth,\n            ),\n            (\n                &self.agents_dock.list_scroll,\n                &mut self.agents_dock.list_smooth,\n            ),\n            (\n                &self.agents_panel.left_scroll,\n                &mut self.agents_panel.left_smooth,\n            ),\n        ];",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/mod.rs",
    what: "Custom provider form state and models.json/auth.json save helper",
    edits: [
      {
        find: "    default_model_options: Vec<String>,",
        replace: "    default_model_options: Vec<String>,\n    /// Add-provider form: name, base URL, API key and comma-separated models.\n    provider_name: Entity<InputState>,\n    provider_base_url: Entity<InputState>,\n    provider_api_key: Entity<InputState>,\n    provider_models: Entity<InputState>,",
      },
      {
        find: "        let default_model_options = read_model_options(&pi_rpc::resolve_homes().agent);",
        replace: "        let default_model_options = read_model_options(&pi_rpc::resolve_homes().agent);\n        let provider_name = cx.new(|cx| InputState::new(window, cx).placeholder(\"openai\"));\n        let provider_base_url = cx.new(|cx| InputState::new(window, cx).placeholder(\"https://api.openai.com/v1\"));\n        let provider_api_key = cx.new(|cx| InputState::new(window, cx).masked(true));\n        let provider_models = cx.new(|cx| InputState::new(window, cx).placeholder(\"gpt-5, gpt-5-mini\"));",
      },
      {
        find: "            default_model_picker_open: false,\n            default_model_options,",
        replace: "            default_model_picker_open: false,\n            default_model_options,\n            provider_name,\n            provider_base_url,\n            provider_api_key,\n            provider_models,",
      },
      {
        find: "pub use claude::forget_claude_auth;",
        replace: "/// Save a custom provider into the agent's models.json and its API key into\n/// auth.json, keeping every other key.\npub(crate) fn save_custom_provider(\n    agent: &std::path::Path,\n    name: &str,\n    base_url: &str,\n    api_key: &str,\n    models: &str,\n) -> Result<(), String> {\n    let name = name.trim();\n    if name.is_empty() {\n        return Err(\"provider name is required\".into());\n    }\n    let base_url = base_url.trim();\n    if base_url.is_empty() {\n        return Err(\"base URL is required\".into());\n    }\n    let model_ids: Vec<String> = models\n        .split(',')\n        .map(str::trim)\n        .filter(|m| !m.is_empty())\n        .map(str::to_string)\n        .collect();\n    if model_ids.is_empty() {\n        return Err(\"at least one model id is required\".into());\n    }\n    let read_object = |path: &std::path::Path| -> serde_json::Map<String, serde_json::Value> {\n        std::fs::read_to_string(path)\n            .ok()\n            .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())\n            .and_then(|v| v.as_object().cloned())\n            .unwrap_or_default()\n    };\n    let write_object = |path: &std::path::Path, object: serde_json::Map<String, serde_json::Value>| -> Result<(), String> {\n        if let Some(dir) = path.parent() {\n            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;\n        }\n        let text = serde_json::to_string_pretty(&serde_json::Value::Object(object))\n            .map_err(|e| e.to_string())?;\n        std::fs::write(path, text + \"\\n\").map_err(|e| e.to_string())\n    };\n    let mut models_json = read_object(&agent.join(\"models.json\"));\n    let providers = models_json\n        .entry(\"providers\".to_string())\n        .or_insert_with(|| serde_json::json!({}));\n    if let Some(providers) = providers.as_object_mut() {\n        let models: Vec<serde_json::Value> = model_ids\n            .iter()\n            .map(|id| {\n                serde_json::json!({\n                    \"id\": id,\n                    \"name\": id,\n                    \"input\": [\"text\", \"image\"],\n                    \"contextWindow\": 128000,\n                    \"maxTokens\": 16384\n                })\n            })\n            .collect();\n        let mut entry = serde_json::json!({\n            \"api\": \"openai-completions\",\n            \"baseUrl\": base_url,\n            \"models\": models,\n        });\n        if !api_key.trim().is_empty() {\n            entry[\"apiKey\"] = serde_json::Value::String(api_key.trim().into());\n        }\n        providers.insert(name.to_string(), entry);\n    }\n    write_object(&agent.join(\"models.json\"), models_json)?;\n    if !api_key.trim().is_empty() {\n        let mut auth_json = read_object(&agent.join(\"auth.json\"));\n        auth_json.insert(\n            name.to_string(),\n            serde_json::json!({\"type\": \"api_key\", \"key\": api_key.trim()}),\n        );\n        write_object(&agent.join(\"auth.json\"), auth_json)?;\n    }\n    Ok(())\n}\n\n/// Official provider presets offered beside the custom form.\npub(crate) const PROVIDER_PRESETS: [(&str, &str, &str); 3] = [\n    (\"openai\", \"https://api.openai.com/v1\", \"gpt-5\"),\n    (\"deepseek\", \"https://api.deepseek.com/v1\", \"deepseek-chat\"),\n    (\"openrouter\", \"https://openrouter.ai/api/v1\", \"openai/gpt-4o\"),\n];\n\npub use claude::forget_claude_auth;",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/pages/mod.rs",
    what: "Pass the settings view to the providers page",
    edits: [
      {
        find: "                    .child(models::providers_section(s, cx))",
        replace: "                    .child(models::providers_section(self, s, cx))",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/models.rs",
    what: "Custom provider form and official presets on Providers and providers",
    edits: [
      {
        find: "pub(super) fn providers_section(s: &Snapshot, cx: &mut Context<SettingsView>) -> Div {",
        replace: "pub(super) fn providers_section(\n    view: &SettingsView,\n    s: &Snapshot,\n    cx: &mut Context<SettingsView>,\n) -> Div {\n    let agent = s.agent.clone();\n    let field_input = |input: &gpui_kit::Entity<gpui_kit::component::input::InputState>|\n        field(Input::new(input).appearance(false).small(), false);",
      },
      {
        find: "    .child(div().pt_2().child(note(\n        Tone::Info,\n        language::text(cx, \"settings.models.providers.note\"),\n    )))",
        replace: "    .child(div().pt_2().child(note(\n        Tone::Info,\n        language::text(cx, \"settings.models.providers.note\"),\n    )))\n    .child(stacked(\n        language::text(cx, \"settings.models.providers.add_custom\"),\n        Some(language::text(cx, \"settings.models.providers.add_custom_hint\").into()),\n        v_flex()\n            .w_full()\n            .gap_2()\n            .child(gpui_kit::component::h_flex().gap_2().flex_wrap().children(\n                super::PROVIDER_PRESETS.iter().enumerate().map(|(i, (name, url, models))| {\n                    let name = name.to_string();\n                    let url = url.to_string();\n                    let models = models.to_string();\n                    let api_key = view.provider_api_key.clone();\n                    let _ = &api_key;\n                    gpui_kit::component::h_flex()\n                        .id((\"provider-preset\", i))\n                        .px_2()\n                        .py_1()\n                        .rounded_lg()\n                        .border_1()\n                        .border_color(crate::shared::ui::border())\n                        .cursor_pointer()\n                        .text_sm()\n                        .child(name.clone())\n                        .on_click(cx.listener(move |this, _, window, cx| {\n                            this.provider_name.update(cx, |state, cx| state.set_value(name.clone(), window, cx));\n                            this.provider_base_url.update(cx, |state, cx| state.set_value(url.clone(), window, cx));\n                            this.provider_models.update(cx, |state, cx| state.set_value(models.clone(), window, cx));\n                            cx.notify();\n                        }))\n                }),\n            ))\n            .child(field_input(&view.provider_name))\n            .child(field_input(&view.provider_base_url))\n            .child(field_input(&view.provider_api_key))\n            .child(field_input(&view.provider_models))\n            .child(\n                ActionButton::new(\"settings-save-provider\")\n                    .secondary()\n                    .small()\n                    .label(language::text(cx, \"settings.models.providers.save\"))\n                    .on_click(cx.listener(move |this, _, _, cx| {\n                        let name = this.provider_name.read(cx).value().trim().to_string();\n                        let url = this.provider_base_url.read(cx).value().trim().to_string();\n                        let key = this.provider_api_key.read(cx).value().trim().to_string();\n                        let models = this.provider_models.read(cx).value().trim().to_string();\n                        if let Err(err) = super::save_custom_provider(&agent, &name, &url, &key, &models) {\n                            eprintln!(\"gentle-shell-gpui: could not save provider: {err}\");\n                        }\n                        this.reload(cx);\n                        cx.notify();\n                    })),\n            ),\n    ))",
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for the provider form",
    edits: [
      {
        find: "  \"settings.models.providers.note\":",
        replace: "  \"settings.models.providers.add_custom\": \"Add a provider\",\n  \"settings.models.providers.add_custom_hint\": \"Pick an official preset or fill the form: name, base URL, API key and model ids. Saved to models.json; the key goes to auth.json.\",\n  \"settings.models.providers.save\": \"Save provider\",\n  \"settings.models.providers.note\":",
      },
    ],
  },
];

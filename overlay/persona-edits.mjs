// Persona & instructions editor (General › Persona) and permission-mode rules
// appended to the backend system prompt at launch.

export const PERSONA_EDITS = [
  {
    file: "crates/app/src/features/settings/mod.rs",
    what: "Persona editor state (global/project AGENTS.md)",
    edits: [
      {
        find: "    provider_models: Entity<InputState>,",
        replace: "    provider_models: Entity<InputState>,\n    /// The AGENTS.md editor (Configuration › General › Persona & instructions).\n    persona_editor: Entity<InputState>,\n    persona_project: bool,\n    persona_saved: bool,",
      },
      {
        find: "        let provider_models = cx.new(|cx| InputState::new(window, cx).placeholder(\"gpt-5, gpt-5-mini\"));",
        replace: "        let provider_models = cx.new(|cx| InputState::new(window, cx).placeholder(\"gpt-5, gpt-5-mini\"));\n        let global_instructions = pi_rpc::resolve_homes().agent.join(\"AGENTS.md\");\n        let project_instructions = cwd.join(\"AGENTS.md\");\n        let persona_text = std::fs::read_to_string(&global_instructions).unwrap_or_default();\n        let persona_editor = cx.new(|cx| {\n            let mut state = InputState::new(window, cx);\n            state.set_value(persona_text, window, cx);\n            state\n        });",
      },
      {
        find: "            provider_api_key,\n            provider_models,",
        replace: "            provider_api_key,\n            provider_models,\n            persona_editor,\n            persona_project: false,\n            persona_saved: false,",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/navigation.rs",
    what: "Configuration › General › Persona & instructions page (35 → 36 pages)",
    edits: [
      {
        find: "    GeneralData,\n    AppearanceWorkspace,",
        replace: "    GeneralData,\n    GeneralPersona,\n    AppearanceWorkspace,",
      },
      { find: "    pub const ALL: [Self; 35] = [", replace: "    pub const ALL: [Self; 36] = [" },
      {
        find: "        Self::GeneralData,\n        Self::AppearanceWorkspace,",
        replace: "        Self::GeneralData,\n        Self::GeneralPersona,\n        Self::AppearanceWorkspace,",
      },
      {
        find: "                \"data directory dir folder dataDir storage pig home agent sessions config path location\",\n            ),",
        replace: "                \"data directory dir folder dataDir storage pig home agent sessions config path location\",\n            ),\n            Self::GeneralPersona => (\n                C::General,\n                \"settings-nav-general-persona\",\n                \"settings.nav.general.persona\",\n                \"settings.nav.general.persona.description\",\n                \"persona instructions agents.md prompt system prompt global project gentle\",\n            ),",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/pages/mod.rs",
    what: "Render the Persona & instructions page",
    edits: [
      {
        find: "            SettingsPage::GeneralData => Some(page_.child(general::data(self, cx))),",
        replace: "            SettingsPage::GeneralData => Some(page_.child(general::data(self, cx))),\n            SettingsPage::GeneralPersona => Some(page_.child(general::persona(self, cx))),",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/pages/general.rs",
    what: "Persona & instructions page: global/project AGENTS.md, presets and save",
    edits: [
      {
        find: "pub(super) fn shell(",
        replace: "const PERSONA_GENTLEMAN: &str = \"- Be direct, technical, and concise.\\n- Act as a senior architect and teacher: concepts before code, no shortcuts.\\n- Treat AI as a tool directed by the human; never present yourself as a default chatbot.\\n- Push back when the user asks for code without enough context or understanding.\\n- Correct errors directly, explain why, and show the better path.\";\nconst PERSONA_NEUTRAL: &str = \"- 保持直接、专业、温暖的沟通，先讲清要点再补充细节。\\n- 先解释概念再给代码，帮助用户理解背后的取舍。\\n- 把 AI 当作由人指挥的工具，主动澄清上下文不足的地方。\\n- 发现错误时直接指出原因并给出更好的做法。\";\n\n/// Write an instructions file, keeping a timestamped backup of the old one.\nfn save_instructions(path: &std::path::Path, text: &str) -> std::io::Result<()> {\n    if let Some(dir) = path.parent() {\n        std::fs::create_dir_all(dir)?;\n    }\n    if path.is_file() {\n        let stamp = std::time::SystemTime::now()\n            .duration_since(std::time::UNIX_EPOCH)\n            .map(|d| d.as_secs())\n            .unwrap_or_default();\n        let mut backup = path.as_os_str().to_os_string();\n        backup.push(format!(\".bak-{stamp}\"));\n        std::fs::copy(path, std::path::PathBuf::from(backup))?;\n    }\n    std::fs::write(path, text)\n}\n\n/// Configuration › General › Persona & instructions: edit the global or the\n/// current project's AGENTS.md, or fill it from a preset.\npub(super) fn persona(view: &SettingsView, cx: &mut Context<SettingsView>) -> Div {\n    let global_path = pi_rpc::resolve_homes().agent.join(\"AGENTS.md\");\n    let project_path = view.cwd.join(\"AGENTS.md\");\n    let target_path = if view.persona_project { project_path.clone() } else { global_path.clone() };\n    let saved_note = if view.persona_saved {\n        Some(language::text(cx, \"settings.persona.saved\"))\n    } else {\n        None\n    };\n    let load_button = |label: String, project: bool, cx: &mut Context<SettingsView>| {\n        let path = if project { project_path.clone() } else { global_path.clone() };\n        ActionButton::new(if project { \"persona-project\" } else { \"persona-global\" })\n            .secondary()\n            .small()\n            .label(label)\n            .on_click(cx.listener(move |this, _, window, cx| {\n                this.persona_project = project;\n                this.persona_saved = false;\n                let text = std::fs::read_to_string(&path).unwrap_or_default();\n                this.persona_editor.update(cx, |state, cx| state.set_value(text, window, cx));\n                cx.notify();\n            }))\n    };\n    let preset_button = |id: &'static str, label: String, text: &'static str, cx: &mut Context<SettingsView>| {\n        ActionButton::new(id)\n            .secondary()\n            .small()\n            .label(label)\n            .on_click(cx.listener(move |this, _, window, cx| {\n                this.persona_saved = false;\n                this.persona_editor.update(cx, |state, cx| state.set_value(text, window, cx));\n                cx.notify();\n            }))\n    };\n    section_described(\n        IconName::FileText,\n        language::text(cx, \"settings.nav.general.persona\"),\n        language::text(cx, \"settings.nav.general.persona.description\"),\n    )\n    .child(\n        h_flex()\n            .gap_2()\n            .flex_wrap()\n            .child(load_button(language::text(cx, \"settings.persona.global\"), false, cx))\n            .child(load_button(language::text(cx, \"settings.persona.project\"), true, cx))\n            .child(preset_button(\"persona-preset-gentleman\", language::text(cx, \"settings.persona.preset_gentleman\"), PERSONA_GENTLEMAN, cx))\n            .child(preset_button(\"persona-preset-neutral\", language::text(cx, \"settings.persona.preset_neutral\"), PERSONA_NEUTRAL, cx)),\n    )\n    .child(\n        div()\n            .pt_3()\n            .text_xs()\n            .text_color(ui::muted())\n            .child(target_path.display().to_string()),\n    )\n    .child(stacked(\n        \"\",\n        None,\n        field(Input::new(&view.persona_editor).appearance(false), false),\n    ))\n    .children(saved_note.map(|note| div().pt_2().text_xs().text_color(ui::success()).child(note)))\n    .child(\n        actions().mt_2().child(\n            ActionButton::new(\"persona-save\")\n                .small()\n                .label(language::text(cx, \"settings.persona.save\"))\n                .on_click(cx.listener(move |this, _, _, cx| {\n                    let text = this.persona_editor.read(cx).value().to_string();\n                    let path = if this.persona_project {\n                        this.cwd.join(\"AGENTS.md\")\n                    } else {\n                        pi_rpc::resolve_homes().agent.join(\"AGENTS.md\")\n                    };\n                    if let Err(err) = save_instructions(&path, &text) {\n                        eprintln!(\"gentle-shell-gpui: could not save instructions: {err}\");\n                    }\n                    this.persona_saved = true;\n                    cx.notify();\n                })),\n        ),\n    )\n}\n\npub(super) fn shell(",
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for the Persona & instructions page",
    edits: [
      {
        find: "  \"settings.nav.general.data.description\": \"Where the backend keeps its data: the dataDir folder's pig-home and agent folders\",",
        replace: "  \"settings.nav.general.data.description\": \"Where the backend keeps its data: the dataDir folder's pig-home and agent folders\",\n  \"settings.nav.general.persona\": \"Persona & instructions\",\n  \"settings.nav.general.persona.description\": \"Edit the global or project AGENTS.md instructions that shape the agent's behavior\",\n  \"settings.persona.global\": \"Global AGENTS.md\",\n  \"settings.persona.project\": \"Project AGENTS.md\",\n  \"settings.persona.save\": \"Save instructions\",\n  \"settings.persona.saved\": \"Saved (a timestamped backup was kept)\",\n  \"settings.persona.preset_gentleman\": \"Gentleman preset\",\n  \"settings.persona.preset_neutral\": \"Neutral preset\",",
      },
    ],
  },
  {
    file: "crates/app/src/features/backend/mod.rs",
    what: "Append permission-mode rules to the backend system prompt at launch",
    edits: [
      {
        find: "            spec.env.push((\n                crate::platform::instance::AGENT_ENV.into(),\n                record.into_os_string(),\n            ));\n        }\n        return Ok(spec);",
        replace: "            spec.env.push((\n                crate::platform::instance::AGENT_ENV.into(),\n                record.into_os_string(),\n            ));\n        }\n        let mode = crate::shared::gentle_state::read_default_mode(&pi_rpc::resolve_homes().config)\n            .unwrap_or(gentle_core::gentle_state::PermissionMode::Normal);\n        let rules = match mode {\n            gentle_core::gentle_state::PermissionMode::Normal => \"Permission mode: Normal. Before writing files or running shell commands, explain what you will do and wait for the user's confirmation.\",\n            gentle_core::gentle_state::PermissionMode::Auto => \"Permission mode: Auto. Run safe read-only actions freely; explain and ask before writing files or running commands with side effects.\",\n            gentle_core::gentle_state::PermissionMode::Yolo => \"Permission mode: YOLO. You may write files and run shell commands directly without asking first; avoid destructive or irreversible actions.\",\n            gentle_core::gentle_state::PermissionMode::SuperYolo => \"Permission mode: Super YOLO. You are fully permitted to write files and run any command directly without confirmation.\",\n        };\n        spec.args.push(\"--append-system-prompt\".into());\n        spec.args.push(rules.into());\n        return Ok(spec);",
      },
    ],
  },
];

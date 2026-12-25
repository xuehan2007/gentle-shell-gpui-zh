// Persona & instructions editor (General › Persona) and permission-mode rules
// appended to the backend system prompt at launch.

export const PERSONA_EDITS = [
  {
    file: "crates/app/src/features/settings/mod.rs",
    what: "Persona editor state (global/project AGENTS.md)",
    edits: [
      {
        find: "use gpui_kit::component::input::{InputEvent, InputState};",
        replace: "use gpui_kit::component::input::{InputEvent, InputState, TextareaState};",
      },
      {
        find: "    provider_models: Entity<InputState>,",
        replace: "    provider_models: Entity<InputState>,\n    /// The AGENTS.md editor (Gentle AI › Persona & instructions).\n    persona_editor: Entity<gpui_kit::component::input::TextareaState>,\n    persona_project: bool,\n    persona_saved: bool,",
      },
      {
        find: "        let provider_models = cx.new(|cx| InputState::new(window, cx).placeholder(\"gpt-5, gpt-5-mini\"));",
        replace: "        let provider_models = cx.new(|cx| InputState::new(window, cx).placeholder(\"gpt-5, gpt-5-mini\"));\n        let global_instructions = pi_rpc::resolve_homes().agent.join(\"AGENTS.md\");\n        let project_instructions = cwd.join(\"AGENTS.md\");\n        let persona_text = std::fs::read_to_string(&global_instructions).unwrap_or_default();\n        let persona_editor = cx.new(|cx| {\n            let mut state = TextareaState::new(window, cx).auto_grow(3, 12);\n            state.set_value(persona_text, window, cx);\n            state\n        });",
      },
      {
        find: "            provider_api_key,\n            provider_models,",
        replace: "            provider_api_key,\n            provider_models,\n            persona_editor,\n            persona_project: false,\n            persona_saved: false,",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/background.rs",
    what: "Persona & instructions editor inside Gentle AI (global/project AGENTS.md)",
    edits: [
      {
        find: "        section(IconName::ShieldCheck, \"Gentle AI\")\n            .child(setting(\n                language::text(cx, \"settings.agents.gentle_ai.persona\"),\n                None,\n                self.persona_controls(s, cx),\n            ))",
        replace: "        section(IconName::ShieldCheck, \"Gentle AI\")\n            .child(self.instructions_editor(cx))\n            .child(setting(\n                language::text(cx, \"settings.agents.gentle_ai.persona\"),\n                None,\n                self.persona_controls(s, cx),\n            ))",
      },
      {
        find: "    /// Gentle Shell's agent behavior: permissions, persona and background\n    /// subagents (with their existing shell-command switch).\n    pub(super) fn gentle_ai_section(&self, s: &Snapshot, cx: &mut Context<Self>) -> Div {",
        replace: `    const PERSONA_GENTLEMAN: &str = "- Be direct, technical, and concise.\n- Act as a senior architect and teacher: concepts before code, no shortcuts.\n- Treat AI as a tool directed by the human; never present yourself as a default chatbot.\n- Push back when the user asks for code without enough context or understanding.\n- Correct errors directly, explain why, and show the better path.";
    const PERSONA_NEUTRAL: &str = "- 保持直接、专业、温暖的沟通，先讲清要点再补充细节。\n- 先解释概念再给代码，帮助用户理解背后的取舍。\n- 把 AI 当作由人指挥的工具，主动澄清上下文不足的地方。\n- 发现错误时直接指出原因并给出更好的做法。";

    /// Write an instructions file, keeping a timestamped backup of the old one.
    fn save_instructions(path: &std::path::Path, text: &str) -> std::io::Result<()> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        if path.is_file() {
            let stamp = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_secs())
                .unwrap_or_default();
            let mut backup = path.as_os_str().to_os_string();
            backup.push(format!(".bak-{stamp}"));
            std::fs::copy(path, std::path::PathBuf::from(backup))?;
        }
        std::fs::write(path, text)
    }

    /// Persona & instructions: edit the global or the current project's
    /// AGENTS.md, or fill it from a preset, saved with a timestamped backup.
    fn instructions_editor(&self, cx: &mut Context<Self>) -> Div {
        let global_path = pi_rpc::resolve_homes().agent.join("AGENTS.md");
        let project_path = self.cwd.join("AGENTS.md");
        let target_path = if self.persona_project { project_path.clone() } else { global_path.clone() };
        let saved_note = self.persona_saved.then(|| language::text(cx, "settings.persona.saved"));
        let load_button = |label: String, project: bool, cx: &mut Context<SettingsView>| {
            let path = if project { project_path.clone() } else { global_path.clone() };
            ActionButton::new(if project { "persona-project" } else { "persona-global" })
                .secondary()
                .small()
                .label(label)
                .on_click(cx.listener(move |this, _, window, cx| {
                    this.persona_project = project;
                    this.persona_saved = false;
                    let text = std::fs::read_to_string(&path).unwrap_or_default();
                    this.persona_editor.update(cx, |state, cx| state.set_value(text, window, cx));
                    cx.notify();
                }))
        };
        let preset_button = |id: &'static str, label: String, text: &'static str, cx: &mut Context<SettingsView>| {
            ActionButton::new(id)
                .secondary()
                .small()
                .label(label)
                .on_click(cx.listener(move |this, _, window, cx| {
                    this.persona_saved = false;
                    this.persona_editor.update(cx, |state, cx| state.set_value(text, window, cx));
                    cx.notify();
                }))
        };
        v_flex()
            .pt_3()
            .gap_2()
            .border_t_1()
            .border_color(crate::shared::ui::border().opacity(0.5))
            .child(
                h_flex()
                    .gap_2()
                    .flex_wrap()
                    .child(load_button(language::text(cx, "settings.persona.global"), false, cx))
                    .child(load_button(language::text(cx, "settings.persona.project"), true, cx))
                    .child(preset_button("persona-preset-gentleman", language::text(cx, "settings.persona.preset_gentleman"), Self::PERSONA_GENTLEMAN, cx))
                    .child(preset_button("persona-preset-neutral", language::text(cx, "settings.persona.preset_neutral"), Self::PERSONA_NEUTRAL, cx)),
            )
            .child(div().text_xs().text_color(ui::muted()).child(target_path.display().to_string()))
            .child(ui::field().child(gpui_kit::component::input::Textarea::new(&self.persona_editor).appearance(false)))
            .children(saved_note.map(|note| div().text_xs().text_color(ui::success()).child(note)))
            .child(
                h_flex().justify_end().child(
                    ActionButton::new("persona-save")
                        .small()
                        .label(language::text(cx, "settings.persona.save"))
                        .on_click(cx.listener(move |this, _, _, cx| {
                            let text = this.persona_editor.read(cx).value().to_string();
                            let path = if this.persona_project {
                                this.cwd.join("AGENTS.md")
                            } else {
                                pi_rpc::resolve_homes().agent.join("AGENTS.md")
                            };
                            if let Err(err) = Self::save_instructions(&path, &text) {
                                eprintln!("gentle-shell-gpui: could not save instructions: {err}");
                            }
                            this.persona_saved = true;
                            cx.notify();
                        })),
                ),
            )
    }

    /// Gentle Shell's agent behavior: permissions, persona and background
    /// subagents (with their existing shell-command switch).
    pub(super) fn gentle_ai_section(&self, s: &Snapshot, cx: &mut Context<Self>) -> Div {`,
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

];

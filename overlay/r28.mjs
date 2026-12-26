// 1. Smooth scrolling in the conversation transcript: the list's native
//    wheel scroll is undone and the delta eased frame by frame.
// 2. Memory panel: an on/off switch for Engram (`engramEnabled`), which also
//    disables the agent's `engram` MCP server and stops its daemon.
// 3. The Cloudflare Tunnel connector and the local server bridge end with the
//    app (Job Object + stop on quit).

export const R28_EDITS = [
  {
    file: "crates/app/src/features/session/view.rs",
    what: "Ease wheel scrolling on the conversation transcript",
    edits: [
      {
        find: "                        .on_scroll(cx.listener(|this, event: &ScrollEvent, window, cx| {\n                            this.on_user_scroll(cx);\n                            this.page_on_scroll(\n                                event.delta.pixel_delta(window.line_height()).y,\n                                cx,\n                            );\n                        }))",
        replace: "                        .on_scroll(cx.listener(|this, event: &ScrollEvent, window, cx| {\n                            this.on_user_scroll(cx);\n                            let native = event.delta.pixel_delta(window.line_height()).y;\n                            this.page_on_scroll(native, cx);\n                            if crate::shared::smooth_scroll::enabled() {\n                                // The list scrolled natively before this bubble handler ran:\n                                // undo the distance it moved and ease the delta over the next\n                                // frames (at an edge the native move is 0, so nothing bounces).\n                                let state = this.list.state();\n                                crate::shared::smooth_scroll::adopt_native_list(\n                                    &state,\n                                    &mut this.live.transcript_smooth,\n                                    -f32::from(native),\n                                );\n                                cx.notify();\n                                ui::request_animation_frame(window);\n                            }\n                        }))",
      },
      {
        find: "            self.list.state().scroll_to(top);\n        }\n        cx.notify();",
        replace: "            self.list.state().scroll_to(top);\n        }\n        self.live.transcript_smooth.stop();\n        cx.notify();",
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view/rail.rs",
    what: "Step the transcript's eased scroll each frame and stop it when a glide starts",
    edits: [
      {
        find: "    fn start_glide(&mut self, target: Target, cx: &mut Context<Self>) {\n        self.live.glide = Some(Glide {",
        replace: "    fn start_glide(&mut self, target: Target, cx: &mut Context<Self>) {\n        self.live.transcript_smooth.stop();\n        self.live.glide = Some(Glide {",
      },
      {
        find: "    pub(super) fn step_smooth_scroll(&mut self, window: &mut Window, cx: &mut Context<Self>) {\n        let mut any = false;\n        let handles = [",
        replace: "    pub(super) fn step_smooth_scroll(&mut self, window: &mut Window, cx: &mut Context<Self>) {\n        let mut any = false;\n        {\n            let state = self.list.state();\n            any |= crate::shared::smooth_scroll::step_list(\n                &state,\n                &mut self.live.transcript_smooth,\n            );\n        }\n        let handles = [",
      },
      {
        find: "    fn drag_rail(&mut self, mouse_y: f32, cx: &mut Context<Self>) {\n        let Some(drag) = self.live.rail_drag else {\n            return;\n        };",
        replace: "    fn drag_rail(&mut self, mouse_y: f32, cx: &mut Context<Self>) {\n        let Some(drag) = self.live.rail_drag else {\n            return;\n        };\n        self.live.transcript_smooth.stop();",
      },
    ],
  },
  {
    file: "crates/app/src/features/memory/mod.rs",
    what: "Engram on/off setting and switch helper",
    edits: [
      {
        find: "pub enum MemoryEvent {\n    Close,\n}",
        replace: "/// The setting's key in the app's `settings.json`: whether Engram (the\n/// Memory panel and the agent's `engram` MCP server) is on, on when missing.\npub const ENABLED_KEY: &str = \"engramEnabled\";\n\n/// Whether Engram is on.\npub fn enabled() -> bool {\n    crate::shared::themes::store_path()\n        .and_then(|path| crate::shared::themes::read_key(&path, ENABLED_KEY))\n        .and_then(|value| value.as_bool())\n        .unwrap_or(true)\n}\n\n/// Turn Engram on or off: remembered, the agent's `mcp.json` `engram` server\n/// enabled or disabled so new sessions follow it, and the daemon stopped\n/// when it goes off.\npub fn set_enabled(on: bool, cx: &mut App) {\n    let _ = cx;\n    if let Some(path) = crate::shared::themes::store_path()\n        && let Err(err) = crate::shared::themes::write_key(\n            &path,\n            ENABLED_KEY,\n            serde_json::Value::Bool(on),\n        )\n    {\n        eprintln!(\"gentle-shell-gpui: could not save {ENABLED_KEY}: {err}\");\n    }\n    let mcp = pi_rpc::resolve_homes().agent.join(\"mcp.json\");\n    if let Ok(text) = std::fs::read_to_string(&mcp)\n        && let Ok(mut value) = serde_json::from_str::<serde_json::Value>(&text)\n        && let Some(server) = value[\"mcpServers\"][\"engram\"].as_object_mut()\n    {\n        server.insert(\"enabled\".into(), serde_json::Value::Bool(on));\n        if let Ok(written) = serde_json::to_string_pretty(&value) {\n            let _ = std::fs::write(&mcp, written + \"\\n\");\n        }\n    }\n    if !on {\n        std::thread::spawn(|| {\n            let _ = pi_rpc::command(\"engram\").args([\"stop\"]).output();\n        });\n    }\n}\n\npub enum MemoryEvent {\n    Close,\n}",
      },
      {
        find: "    fn load(&mut self, kept: Option<Observation>, cx: &mut Context<Self>) {\n        let folder = self.folder.clone();",
        replace: "    fn load(&mut self, kept: Option<Observation>, cx: &mut Context<Self>) {\n        if !enabled() {\n            self.loading = false;\n            self.items.clear();\n            self.error = None;\n            cx.notify();\n            return;\n        }\n        let folder = self.folder.clone();",
      },
    ],
  },
  {
    file: "crates/app/src/features/memory/view.rs",
    what: "Memory panel: Engram switch in the header and a note while it is off",
    edits: [
      {
        find: "        let body: AnyElement = if let Some(error) = &self.error {",
        replace: "        let body: AnyElement = if !super::enabled() {\n            v_flex()\n                .size_full()\n                .items_center()\n                .justify_center()\n                .gap_2()\n                .p_8()\n                .child(Icon::new(IconName::Brain).text_color(ui::faint()))\n                .child(\n                    div()\n                        .max_w(rems(420. / 16.))\n                        .text_center()\n                        .text_sm()\n                        .text_color(ui::muted())\n                        .child(language::text(cx, \"memory.disabled.note\")),\n                )\n                .into_any_element()\n        } else if let Some(error) = &self.error {",
      },
      {
        find: "                    .when(self.loading, |d| {\n                        d.child(Spinner::new().small().color(ui::accent()))\n                    })\n                    .child(\n                        ActionButton::new(\"memory-close\")",
        replace: "                    .when(self.loading, |d| {\n                        d.child(Spinner::new().small().color(ui::accent()))\n                    })\n                    .child(\n                        gpui_kit::component::switch::Switch::new(\"memory-enabled\")\n                            .checked(super::enabled())\n                            .color(ui::accent())\n                            .on_click(cx.listener(|this, on: &bool, _, cx| {\n                                super::set_enabled(*on, cx);\n                                this.refresh(cx);\n                                cx.notify();\n                            })),\n                    )\n                    .child(\n                        ActionButton::new(\"memory-close\")",
      },
    ],
  },
  {
    file: "crates/app/src/features/remote/mod.rs",
    what: "Cloudflare Tunnel connector ends with the app",
    edits: [
      {
        find: "        let mut child = match command.spawn() {\n            Ok(child) => child,\n            Err(error) => {\n                set_status(Status::Failed(error.to_string()), cx);\n                return;\n            }\n        };\n        let stderr = child.stderr.take();",
        replace: "        let mut child = match command.spawn() {\n            Ok(child) => child,\n            Err(error) => {\n                set_status(Status::Failed(error.to_string()), cx);\n                return;\n            }\n        };\n        // Windows: the connector ends with this app, however the app ends.\n        pi_rpc::contain(&child);\n        let stderr = child.stderr.take();",
      },
      {
        find: "    fn stop_process(cx: &mut App) {",
        replace: "    /// The app is closing: end the connector with it.\n    pub fn quit(cx: &mut App) {\n        stop_process(cx);\n    }\n\n    fn stop_process(cx: &mut App) {",
      },
      {
        find: "    cloudflare::init(cx);\n}",
        replace: "    cloudflare::init(cx);\n    cx.on_app_quit(|cx| {\n        cloudflare::quit(cx);\n        async {}\n    })\n    .detach();\n}",
      },
    ],
  },
  {
    file: "crates/pi-rpc/src/remote/local.rs",
    what: "The local server bridge ends with the app on Windows",
    edits: [
      {
        find: "    let said = Arc::new(Mutex::new(String::new()));\n    let stderr = child.stderr.take().map(|mut stderr| {",
        replace: "    // Windows: the bridge ends with the app that started it.\n    crate::job::contain(&child);\n    let said = Arc::new(Mutex::new(String::new()));\n    let stderr = child.stderr.take().map(|mut stderr| {",
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for the Engram switch",
    edits: [
      {
        find: "  \"memory.title\": \"Memory\",",
        replace: "  \"memory.title\": \"Memory\",\n  \"memory.disabled.note\": \"Memory is off. Turn the switch in the panel header on to use Engram again.\",",
      },
    ],
  },
];

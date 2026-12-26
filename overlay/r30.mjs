// 1. Conversation smooth scroll: the wheel handler runs outside a view's draw,
//    so `ui::request_animation_frame` (which calls `window.current_view()`) panics
//    with `Option::unwrap()` on None and crashes the app. Refresh the window
//    there; the draw's `step_smooth_scroll` asks for the next frame safely.
// 2. Model defaults: drop the duplicated plain "Default effort" row and keep
//    the effort picker trigger compact instead of stretching across the page.
// 3. Providers: a richer add-provider form (protocol selector, presets,
//    protocol detection, fetching models from the provider, a minimal model
//    connection test, key reveal) in a dedicated module.

export const R30_EDITS = [
  {
    file: "crates/app/src/features/session/view.rs",
    what: "Fix the smooth-scroll wheel handler crash outside a rendered view",
    edits: [
      {
        find: `                                crate::shared::smooth_scroll::adopt_native_list(
                                    &state,
                                    &mut this.live.transcript_smooth,
                                    -f32::from(native),
                                );
                                cx.notify();
                                ui::request_animation_frame(window);
                            }`,
        replace: `                                crate::shared::smooth_scroll::adopt_native_list(
                                    &state,
                                    &mut this.live.transcript_smooth,
                                    -f32::from(native),
                                );
                                cx.notify();
                                // Event handlers are not inside a view's draw: GPUI's
                                // request_animation_frame asks window.current_view(), which
                                // panics outside prepaint/paint. Refresh now and let the
                                // draw's step_smooth_scroll ask for the next frame.
                                window.refresh();
                            }`,
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/models.rs",
    what: "Compact effort picker trigger and no duplicate default-effort row",
    edits: [
      {
        find: `    .child(row(
        language::text(cx, "settings.models.default_effort"),
        or_dash(&s.default_thinking, "medium"),
    ))
    .child(stacked(
        language::text(cx, "settings.models.default_effort"),
        None,
        div().w_full().child(effort_picker_ui(view, s, cx)),
    ))`,
        replace: `    .child(stacked(
        language::text(cx, "settings.models.default_effort"),
        None,
        div().child(effort_picker_ui(view, s, cx)),
    ))`,
      },
      {
        find: `    let trigger = ActionButton::new("default-effort-toggle")
        .small()
        .label(language::text(cx, thinking_label_key(&current)))
        .dropdown_caret(true);
    let picker = Popover::new("default-effort-popover")
        .anchor(Anchor::TopLeft)
        .trigger(trigger)
        .open(open)`,
        replace: `    let trigger = ActionButton::new("default-effort-toggle")
        .small()
        .w(rems(170. / 16.))
        .label(language::text(cx, thinking_label_key(&current)))
        .dropdown_caret(true);
    let picker = Popover::new("default-effort-popover")
        .anchor(Anchor::TopLeft)
        .trigger(trigger)
        .trigger_style(StyleRefinement::default().w(rems(170. / 16.)))
        .open(open)`,
      },
      {
        find: `            ui::island(cx)
                .w_full()
                .child(ui::popover_in(ElementId::Name("default-effort-in".into()), content))
                .into_any_element()
        });
    div().w_full().child(picker)
}`,
        replace: `            ui::island(cx)
                .w_full()
                .child(ui::popover_in(ElementId::Name("default-effort-in".into()), content))
                .into_any_element()
        });
    div().child(picker)
}`,
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/mod.rs",
    what: "Provider form protocol, notice and busy state; providers_ui module",
    edits: [
      {
        find: "mod models;\nmod music;",
        replace: "mod models;\nmod music;\nmod providers_ui;",
      },
      {
        find: "    provider_form_open: bool,\n    provider_key_revealed: bool,",
        replace: "    provider_form_open: bool,\n    provider_key_revealed: bool,\n    provider_api: String,\n    provider_notice: Option<(bool, String)>,\n    provider_busy: Option<String>,",
      },
      {
        find: "            provider_form_open: false,\n            provider_key_revealed: false,",
        replace: "            provider_form_open: false,\n            provider_key_revealed: false,\n            provider_api: \"openai-completions\".into(),\n            provider_notice: None,\n            provider_busy: None,",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/pages/mod.rs",
    what: "Render the richer providers section",
    edits: [
      {
        find: "                    .child(models::providers_section(self, s, cx))",
        replace: "                    .child(super::providers_ui::providers_section(self, s, cx))",
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for the richer provider form",
    edits: [
      {
        find: "  \"providers.add.back\": \"Back to providers\",",
        replace: "  \"providers.add.back\": \"Back to providers\",\n  \"providers.protocol.label\": \"Protocol\",\n  \"providers.protocol.openai_completions\": \"OpenAI compatible\",\n  \"providers.protocol.openai_responses\": \"OpenAI Responses\",\n  \"providers.protocol.anthropic\": \"Anthropic compatible\",\n  \"providers.protocol.gemini\": \"Gemini compatible\",\n  \"providers.check.detect\": \"Detect protocol\",\n  \"providers.check.fetch\": \"Fetch models\",\n  \"providers.check.test\": \"Test model\",\n  \"providers.check.hint\": \"Detect protocol tries each protocol against this Base URL; Fetch models fills the model IDs; Test model sends one minimal request to the first model.\",\n  \"providers.check.busy.detect\": \"Detecting protocol…\",\n  \"providers.check.busy.fetch\": \"Fetching models…\",\n  \"providers.check.busy.test\": \"Testing model…\",\n  \"providers.check.need_url\": \"Fill in the Base URL first\",\n  \"providers.check.need_model\": \"Add at least one model ID first\",\n  \"providers.check.fetched\": \"Fetched {} models\",\n  \"providers.check.detected\": \"Detected {} ({} models)\",\n  \"providers.check.ok\": \"Connection works: {}\",\n  \"providers.check.failed\": \"Failed: {}\",",
      },
    ],
  },
];

// Smooth scrolling (task 3): shared/smooth_scroll.rs plus the setting, the
// Appearance switch and the five eased scroll surfaces.

export const SMOOTH_EDITS = [
  {
    file: "crates/app/src/shared/mod.rs",
    what: "Add the smooth_scroll module",
    edits: [
      { find: "pub mod qr;\npub mod surge;", replace: "pub mod qr;\npub mod smooth_scroll;\npub mod surge;" },
    ],
  },
  {
    file: "crates/app/src/app/mod.rs",
    what: "Read the smoothScroll setting at startup",
    edits: [
      {
        find: "        crate::platform::tray::init();",
        replace: "        crate::platform::tray::init();\n        crate::shared::smooth_scroll::init();",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/mod.rs",
    what: "Smooth scroll state for the settings body",
    edits: [
      {
        find: "    body_scroll: ScrollHandle,\n    settings_search: Entity<InputState>,",
        replace: "    body_scroll: ScrollHandle,\n    body_smooth: crate::shared::smooth_scroll::Smooth,\n    settings_search: Entity<InputState>,",
      },
      {
        find: "            body_scroll: ScrollHandle::new(),\n            settings_search,",
        replace: "            body_scroll: ScrollHandle::new(),\n            body_smooth: crate::shared::smooth_scroll::Smooth::new(),\n            settings_search,",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/view.rs",
    what: "Ease the settings body scroll on wheel",
    edits: [
      {
        find: "use crate::shared::{language, ui};",
        replace: "use crate::shared::{language, smooth_scroll, ui};",
      },
      {
        find: "        let compact = compact(window);\n        let page = self.page;",
        replace: "        let compact = compact(window);\n        smooth_scroll::sync_handle(&self.body_scroll, &mut self.body_smooth);\n        if smooth_scroll::step_handle(&self.body_scroll, &mut self.body_smooth) {\n            ui::request_animation_frame(window);\n        }\n        let page = self.page;",
      },
      {
        find: "                                                .size_full()\n                                                .overflow_y_scroll()\n                                                .track_scroll(&self.body_scroll)\n                                                .child(body),",
        replace: "                                                .size_full()\n                                                .overflow_hidden()\n                                                .track_scroll(&self.body_scroll)\n                                                .on_scroll(cx.listener(|this, event: &ScrollEvent, window, _cx| {\n                                                    smooth_scroll::wheel_handle(&this.body_scroll, &mut this.body_smooth, event, window);\n                                                }))\n                                                .child(body),",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/theme.rs",
    what: "Smooth scrolling switch under Appearance › Visual effects",
    edits: [
      {
        find: "        .child(self.panel_borders_row(cx))",
        replace: "        .child(setting(\n            language::text(cx, \"settings.appearance.theme.smooth_scroll\"),\n            Some(language::text(cx, \"settings.appearance.theme.smooth_scroll_hint\").into()),\n            switch(\n                \"smooth-scroll\",\n                crate::shared::smooth_scroll::enabled(),\n                cx.listener(|_, on: &bool, _, cx| {\n                    crate::shared::smooth_scroll::set_enabled(*on);\n                    cx.refresh_windows();\n                }),\n            ),\n        ))\n        .child(self.panel_borders_row(cx))",
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for the smooth scrolling switch",
    edits: [
      {
        find: "  \"settings.appearance.theme.typing_kisses\": \"Typing kisses\",",
        replace: "  \"settings.appearance.theme.smooth_scroll\": \"Smooth scrolling\",\n  \"settings.appearance.theme.smooth_scroll_hint\": \"Ease wheel and trackpad scrolling in the conversation, sidebars, settings, models and the agents panel instead of jumping.\",\n  \"settings.appearance.theme.typing_kisses\": \"Typing kisses\",",
      },
    ],
  },
  {
    file: "crates/app/src/features/workspace/sidebars/keys.rs",
    what: "Smooth scroll state on the sidebar tree list",
    edits: [
      {
        find: "    /// The list's scroll, which its scrollbar in the sidebar tracks too.\n    pub(super) scroll: ScrollHandle,",
        replace: "    /// The list's scroll, which its scrollbar in the sidebar tracks too.\n    pub(in super::super) scroll: ScrollHandle,\n    /// The sidebar tree's eased wheel scroll.\n    pub(in super::super) smooth: crate::shared::smooth_scroll::Smooth,",
      },
      {
        find: "            scroll: ScrollHandle::new(),\n            browsing: None,",
        replace: "            scroll: ScrollHandle::new(),\n            smooth: crate::shared::smooth_scroll::Smooth::new(),\n            browsing: None,",
      },
    ],
  },
  {
    file: "crates/app/src/features/workspace/sidebars/accordion.rs",
    what: "Ease the sidebar tree scroll on wheel",
    edits: [
      {
        find: "            .min_h_0()\n            .overflow_y_scroll()\n            .px_2()\n            .pb_2()\n            .gap_px();",
        replace: "            .min_h_0()\n            .overflow_hidden()\n            .track_scroll(&self.tab_list.scroll)\n            .on_scroll(cx.listener(|this, event: &ScrollEvent, window, _cx| {\n                crate::shared::smooth_scroll::wheel_handle(\n                    &this.tab_list.scroll,\n                    &mut this.tab_list.smooth,\n                    event,\n                    window,\n                );\n            }))\n            .px_2()\n            .pb_2()\n            .gap_px();",
      },
    ],
  },
  {
    file: "crates/app/src/features/workspace/render.rs",
    what: "Step the sidebar tree's smooth scroll each frame",
    edits: [
      {
        find: "        crate::shared::diagnostics::render(\"Workspace\");\n        self.follow_bot_launches(window, cx);",
        replace: "        crate::shared::diagnostics::render(\"Workspace\");\n        crate::shared::smooth_scroll::sync_handle(&self.tab_list.scroll, &mut self.tab_list.smooth);\n        if crate::shared::smooth_scroll::step_handle(&self.tab_list.scroll, &mut self.tab_list.smooth) {\n            crate::shared::ui::request_animation_frame(window);\n        }\n        self.follow_bot_launches(window, cx);",
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view/live.rs",
    what: "Smooth scroll states for the transcript and model list",
    edits: [
      {
        find: "    pub(super) model_scroll: ScrollHandle,",
        replace: "    pub(super) model_scroll: ScrollHandle,\n    /// The eased wheel scroll of the transcript list.\n    pub(super) transcript_smooth: crate::shared::smooth_scroll::Smooth,\n    /// The eased wheel scroll of the model picker's list.\n    pub(super) model_smooth: crate::shared::smooth_scroll::Smooth,",
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view/model_picker.rs",
    what: "Ease the model list scroll on wheel",
    edits: [
      {
        find: "                let mut list = v_flex()\n                    .id(\"model-list\")\n                    .max_h(rems(340. / 16.))\n                    .overflow_y_scroll()\n                    .track_scroll(&scroll)\n                    .px(rems(6. / 16.));",
        replace: "                let mut list = v_flex()\n                    .id(\"model-list\")\n                    .max_h(rems(340. / 16.))\n                    .overflow_hidden()\n                    .track_scroll(&scroll)\n                    .on_scroll({\n                        let weak = content_weak.clone();\n                        move |event: &ScrollEvent, window, cx| {\n                            let _ = weak.update(cx, |this, cx| {\n                                crate::shared::smooth_scroll::wheel_handle(\n                                    &this.live.model_scroll,\n                                    &mut this.live.model_smooth,\n                                    event,\n                                    window,\n                                );\n                                cx.notify();\n                            });\n                        }\n                    })\n                    .px(rems(6. / 16.));",
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view.rs",
    what: "Ease the transcript wheel scroll and step smooth scrolls each frame",
    edits: [
      {
        find: "        self.step_glide(window, cx);",
        replace: "        self.step_glide(window, cx);\n        self.step_smooth_scroll(window, cx);",
      },
      {
        find: "                        .on_scroll(cx.listener(|this, event: &ScrollEvent, window, cx| {\n                            this.on_user_scroll(cx);\n                            this.page_on_scroll(\n                                event.delta.pixel_delta(window.line_height()).y,\n                                cx,\n                            );\n                        }))",
        replace: "                        .on_scroll(cx.listener(|this, event: &ScrollEvent, window, cx| {\n                            this.on_user_scroll(cx);\n                            this.page_on_scroll(\n                                event.delta.pixel_delta(window.line_height()).y,\n                                cx,\n                            );\n                            if crate::shared::smooth_scroll::enabled() {\n                                // The list scrolled natively; undo it and ease there.\n                                let state = this.list.state();\n                                let native = event.delta.pixel_delta(window.line_height()).y;\n                                if native != px(0.) {\n                                    state.scroll_by(native);\n                                    crate::shared::smooth_scroll::wheel_list(\n                                        &state,\n                                        &mut this.live.transcript_smooth,\n                                        -f32::from(native),\n                                    );\n                                }\n                            }\n                        }))",
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view/rail.rs",
    what: "Per-frame step for transcript, model list and agents panel smooth scroll",
    edits: [
      {
        find: "    fn start_rail_drag(&mut self, mouse_y: f32, thumb_top: f32, cx: &mut Context<Self>) {",
        replace: "    /// Step the eased wheel scrolls of the surfaces this view draws.\n    pub(super) fn step_smooth_scroll(&mut self, window: &mut Window, cx: &mut Context<Self>) {\n        if crate::shared::smooth_scroll::step_list(\n            &self.list.state(),\n            &mut self.live.transcript_smooth,\n        ) {\n            cx.notify();\n            ui::request_animation_frame(window);\n        }\n        let handles = [\n            (\n                &self.live.model_scroll,\n                &mut self.live.model_smooth,\n            ),\n            (\n                &self.agents_panel.follow.scroll,\n                &mut self.agents_panel.follow_smooth,\n            ),\n            (\n                &self.agents_panel.detail_scroll,\n                &mut self.agents_panel.detail_smooth,\n            ),\n            (\n                &self.agents_dock.follow.scroll,\n                &mut self.agents_dock.follow_smooth,\n            ),\n        ];\n        let mut any = false;\n        for (handle, smooth) in handles {\n            crate::shared::smooth_scroll::sync_handle(handle, smooth);\n            any |= crate::shared::smooth_scroll::step_handle(handle, smooth);\n        }\n        if any {\n            cx.notify();\n            ui::request_animation_frame(window);\n        }\n    }\n\n    fn start_rail_drag(&mut self, mouse_y: f32, thumb_top: f32, cx: &mut Context<Self>) {",
      },
    ],
  },
  {
    file: "crates/app/src/features/session/agents.rs",
    what: "Smooth scroll state and wheel easing for the agents panel and dock",
    edits: [
      {
        find: "    /// The detail pane's scroll.\n    pub(crate) detail_scroll: ScrollHandle,\n}",
        replace: "    /// The detail pane's scroll.\n    pub(crate) detail_scroll: ScrollHandle,\n    /// The Activity thread's eased wheel scroll.\n    pub(crate) follow_smooth: crate::shared::smooth_scroll::Smooth,\n    /// The detail pane's eased wheel scroll.\n    pub(crate) detail_smooth: crate::shared::smooth_scroll::Smooth,\n}",
      },
      {
        find: "    /// The thread's auto-follow scroll (drawn from `&self`).\n    pub(crate) follow: Follow,\n}\n\npub fn status_color",
        replace: "    /// The thread's auto-follow scroll (drawn from `&self`).\n    pub(crate) follow: Follow,\n    /// The activity thread's eased wheel scroll.\n    pub(crate) follow_smooth: crate::shared::smooth_scroll::Smooth,\n}\n\npub fn status_color",
      },
      {
        find: "                div()\n                    .id(\"agents-left\")\n                    .flex_1()\n                    .min_h_0()\n                    .overflow_y_scroll()\n                    .track_scroll(&self.agents_panel.follow.scroll)\n                    .child(left_body)\n                    .vertical_scrollbar(&self.agents_panel.follow.scroll)",
        replace: "                div()\n                    .id(\"agents-left\")\n                    .flex_1()\n                    .min_h_0()\n                    .overflow_hidden()\n                    .track_scroll(&self.agents_panel.follow.scroll)\n                    .on_scroll(cx.listener(|this, event: &ScrollEvent, window, _cx| {\n                        crate::shared::smooth_scroll::wheel_handle(\n                            &this.agents_panel.follow.scroll,\n                            &mut this.agents_panel.follow_smooth,\n                            event,\n                            window,\n                        );\n                    }))\n                    .child(left_body)\n                    .vertical_scrollbar(&self.agents_panel.follow.scroll)",
      },
      {
        find: "            .overflow_y_scroll()\n            .track_scroll(&self.agents_panel.detail_scroll)\n            .vertical_scrollbar(&self.agents_panel.detail_scroll)",
        replace: "            .overflow_hidden()\n            .track_scroll(&self.agents_panel.detail_scroll)\n            .on_scroll(cx.listener(|this, event: &ScrollEvent, window, _cx| {\n                crate::shared::smooth_scroll::wheel_handle(\n                    &this.agents_panel.detail_scroll,\n                    &mut this.agents_panel.detail_smooth,\n                    event,\n                    window,\n                );\n            }))\n            .vertical_scrollbar(&self.agents_panel.detail_scroll)",
      },
    ],
  },
  {
    file: "crates/app/src/features/session/agents_dock.rs",
    what: "Ease the docked agents thread scroll on wheel",
    edits: [
      {
        find: "                    .overflow_y_scroll()\n                    .track_scroll(&self.agents_dock.follow.scroll)\n                    .px_2()\n                    .pb_2()\n                    .child(body)\n                    .vertical_scrollbar(&self.agents_dock.follow.scroll),",
        replace: "                    .overflow_hidden()\n                    .track_scroll(&self.agents_dock.follow.scroll)\n                    .on_scroll(cx.listener(|this, event: &ScrollEvent, window, _cx| {\n                        crate::shared::smooth_scroll::wheel_handle(\n                            &this.agents_dock.follow.scroll,\n                            &mut this.agents_dock.follow_smooth,\n                            event,\n                            window,\n                        );\n                    }))\n                    .px_2()\n                    .pb_2()\n                    .child(body)\n                    .vertical_scrollbar(&self.agents_dock.follow.scroll),",
      },
    ],
  },
];

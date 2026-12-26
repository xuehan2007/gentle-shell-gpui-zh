// The persona/instructions textarea was wrapped in ui::field(), a fixed 34px
// single-line row, so the multi-line text spilled over the preset buttons and
// save row. Give it a bordered box of its own, as the bots' instructions box is.

export const R25_EDITS = [
  {
    file: "crates/app/src/features/settings/background.rs",
    what: "Give the persona textarea its own multi-line box",
    edits: [
      {
        find: "            .child(ui::field().child(gpui_kit::component::input::Textarea::new(&self.persona_editor).appearance(false)))",
        replace: "            .child(\n                div()\n                    .w_full()\n                    .rounded_lg()\n                    .bg(ui::well())\n                    .border_1()\n                    .border_color(ui::input())\n                    .child(gpui_kit::component::input::Textarea::new(&self.persona_editor).appearance(false)),\n            )",
      },
    ],
  },
];

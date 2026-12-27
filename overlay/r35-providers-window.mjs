// r35: The Providers dialog's add-provider form gets the same logic as the
// Settings › Models one: protocol picker, presets set the protocol, protocol
// detection across all four protocols (pick any that answered), fetch models
// and a one-shot connection test. Helpers are shared from providers_ui.

export const R35_EDITS = [
  {
    file: "crates/app/src/features/settings/mod.rs",
    what: "Share the provider form helpers with the Providers dialog",
    edits: [
      {
        find: "mod models;\nmod music;\nmod providers_ui;",
        replace: "mod models;\nmod music;\npub(crate) mod providers_ui;",
      },
    ],
  },
  {
    file: "crates/app/src/features/providers/mod.rs",
    what: "Add-provider form state: protocol, busy text and notice",
    edits: [
      {
        find: "    add_models: Entity<InputState>,\n    flow: Option<Flow>,",
        replace: "    add_models: Entity<InputState>,\n    /// Protocol picked or detected for the new provider.\n    add_protocol: String,\n    /// A detect/fetch/test request is running.\n    add_busy: Option<String>,\n    /// Outcome of the last detect/fetch/test: (ok, message).\n    add_notice: Option<(bool, String)>,\n    /// Every protocol detection found, so a multi-protocol gateway can be picked.\n    add_choices: Vec<(String, String, Vec<String>)>,\n    flow: Option<Flow>,",
      },
      {
        find: "            add_models,\n            flow: None,",
        replace: "            add_models,\n            add_protocol: \"openai-completions\".to_string(),\n            add_busy: None,\n            add_notice: None,\n            add_choices: Vec::new(),\n            flow: None,",
      },
    ],
  },
];

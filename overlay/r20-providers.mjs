// Providers dialog: "Add custom provider" next to the search field — a form
// with official presets and custom fields, saved to the agent's models.json
// and auth.json, then the provider list reloads.

export const R20_EDITS = [
  {
    file: "crates/app/src/features/providers/mod.rs",
    what: "Add-provider form state in the Providers dialog",
    edits: [
      {
        find: "mod flow_view;\nmod list;\nmod login;\nmod render;",
        replace: "mod add_provider;\nmod flow_view;\nmod list;\nmod login;\nmod render;",
      },
      {
        find: "    filter: Entity<InputState>,\n    answer: Entity<InputState>,\n    secret: Entity<InputState>,",
        replace: "    filter: Entity<InputState>,\n    answer: Entity<InputState>,\n    secret: Entity<InputState>,\n    /// The add-provider form: whether it is open, its fields and last error.\n    add_open: bool,\n    add_error: Option<String>,\n    add_name: Entity<InputState>,\n    add_base_url: Entity<InputState>,\n    add_api_key: Entity<InputState>,\n    add_models: Entity<InputState>,",
      },
      {
        find: "        let answer = cx.new(|cx| InputState::new(window, cx));\n        let secret = cx.new(|cx| InputState::new(window, cx).masked(true));",
        replace: "        let answer = cx.new(|cx| InputState::new(window, cx));\n        let secret = cx.new(|cx| InputState::new(window, cx).masked(true));\n        let add_name = cx.new(|cx| InputState::new(window, cx).placeholder(\"openai\"));\n        let add_base_url = cx.new(|cx| InputState::new(window, cx).placeholder(\"https://api.openai.com/v1\"));\n        let add_api_key = cx.new(|cx| InputState::new(window, cx).masked(true));\n        let add_models = cx.new(|cx| InputState::new(window, cx).placeholder(\"gpt-5, gpt-5-mini\"));",
      },
      {
        find: "            answer,\n            secret,\n            flow: None,",
        replace: "            answer,\n            secret,\n            add_open: false,\n            add_error: None,\n            add_name,\n            add_base_url,\n            add_api_key,\n            add_models,\n            flow: None,",
      },
    ],
  },
  {
    file: "crates/app/src/features/providers/render.rs",
    what: "Show the add-provider form and its button in the Providers dialog",
    edits: [
      {
        find: "        let listing = self.flow.is_none()\n            && self.pending_logout.is_none()\n            && !(self.error.is_some() && self.helper.is_none());",
        replace: "        let listing = self.flow.is_none()\n            && self.pending_logout.is_none()\n            && !self.add_open\n            && !(self.error.is_some() && self.helper.is_none());",
      },
      {
        find: "        let body: AnyElement = if let Some((machine, why)) = refused {",
        replace: "        let body: AnyElement = if self.add_open {\n            self.render_add_form(cx).into_any_element()\n        } else if let Some((machine, why)) = refused {",
      },
      {
        find: "                    .when(listing && !self.providers.is_empty(), |d| {\n                        d.child(\n                            div().px_4().pt_4().pb_1().child(\n                                ui::field()\n                                    .child(\n                                        Icon::new(IconName::Search).small().text_color(ui::faint()),\n                                    )\n                                    .child(Input::new(&self.filter).appearance(false).small()),\n                            ),\n                        )\n                    })",
        replace: "                    .when(listing && !self.providers.is_empty(), |d| {\n                        d.child(\n                            h_flex()\n                                .px_4()\n                                .pt_4()\n                                .pb_1()\n                                .gap_2()\n                                .child(\n                                    div().flex_1().child(\n                                        ui::field()\n                                            .child(\n                                                Icon::new(IconName::Search).small().text_color(ui::faint()),\n                                            )\n                                            .child(Input::new(&self.filter).appearance(false).small()),\n                                    ),\n                                )\n                                .child(\n                                    ActionButton::new(\"providers-add-custom\")\n                                        .primary()\n                                        .small()\n                                        .icon(Icon::new(IconName::Plus))\n                                        .label(language::text(cx, \"providers.add.button\"))\n                                        .on_click(cx.listener(|this, _, _, cx| {\n                                            this.add_open = true;\n                                            this.add_error = None;\n                                            cx.notify();\n                                        })),\n                                ),\n                        )\n                    })",
      },
    ],
  },
  {
    file: "crates/app/src/features/providers/login.rs",
    what: "Expose Helper::request to the add-provider form",
    edits: [
      {
        find: "    fn request(&self, request: &LoginRequest) -> anyhow::Result<()> {",
        replace: "    pub(super) fn request(&self, request: &LoginRequest) -> anyhow::Result<()> {",
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for the Providers add-provider form",
    edits: [
      {
        find: "  \"providers.back\": \"Back\",",
        replace: "  \"providers.back\": \"Back\",\n  \"providers.add.button\": \"Add custom provider\",\n  \"providers.add.title\": \"Add a provider\",\n  \"providers.add.hint\": \"Choose an official preset or fill in the fields. Saved to models.json; the API key goes to auth.json.\",\n  \"providers.add.name\": \"Provider name\",\n  \"providers.add.base_url\": \"Base URL\",\n  \"providers.add.api_key\": \"API key\",\n  \"providers.add.models\": \"Model IDs (comma separated)\",\n  \"providers.add.save\": \"Save provider\",\n  \"providers.add.back\": \"Back to providers\",",
      },
    ],
  },
];

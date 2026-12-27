// r36: custom provider management in Settings › Models: edit in place, delete
// with a confirmation click, per-model parameter overrides, all detected
// protocols listed to pick from, and provider names in the interface language.

export const R36_EDITS = [
  {
    file: "crates/app/src/features/settings/mod.rs",
    what: "Provider form state: editing, delete confirmation, per-model overrides and detected protocols",
    edits: [
      {
        find: "    provider_headers: Entity<InputState>,\n    provider_endpoints: Entity<InputState>,",
        replace: "    provider_headers: Entity<InputState>,\n    provider_endpoints: Entity<InputState>,\n    /// Name of the custom provider being edited; None while adding.\n    provider_editing: Option<String>,\n    /// Custom provider awaiting a second click to delete.\n    provider_confirm_delete: Option<String>,\n    /// Per-model overrides text, one model per line.\n    provider_model_overrides: Entity<InputState>,\n    /// Every protocol that answered detection, so one can be picked.\n    provider_choices: Vec<(String, String, Vec<String>)>,",
      },
      {
        find: "        let provider_endpoints = cx.new(|cx| InputState::new(window, cx).placeholder(\"https://backup.example.com/v1\"));",
        replace: "        let provider_endpoints = cx.new(|cx| InputState::new(window, cx).placeholder(\"https://backup.example.com/v1\"));\n        let provider_model_overrides = cx.new(|cx| {\n            InputState::new(window, cx)\n                .placeholder(\"deepseek-chat, ctx=128000, max=16384, reasoning=n, image=y\")\n        });",
      },
      {
        find: "            provider_headers,\n            provider_endpoints,",
        replace: "            provider_headers,\n            provider_endpoints,\n            provider_editing: None,\n            provider_confirm_delete: None,\n            provider_model_overrides,\n            provider_choices: Vec::new(),",
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for provider editing, deleting and per-model overrides",
    edits: [
      {
        find: "  \"providers.check.test_all_result\": \"Tested all: {} passed, {} failed\",",
        replace: "  \"providers.check.test_all_result\": \"Tested all: {} passed, {} failed\",\n  \"providers.advanced.model_overrides\": \"Per-model overrides\",\n  \"providers.advanced.model_overrides_hint\": \"One model per line: id, ctx=128000, max=16384, reasoning=y, image=n; empty keeps the provider defaults\",\n  \"providers.list.edit\": \"Edit\",\n  \"providers.list.delete\": \"Delete\",\n  \"providers.list.confirm_delete\": \"Confirm delete\",\n  \"providers.add.editing\": \"Editing {}\",\n  \"providers.error.name_required\": \"Provider name is required\",\n  \"providers.error.base_url_required\": \"Base URL is required\",\n  \"providers.error.models_required\": \"Add at least one model ID\",\n  \"providers.error.icon_missing\": \"Icon file not found\",\n  \"providers.error.icon_type\": \"Icon must be PNG, JPG, WebP or SVG\",\n  \"providers.error.not_found\": \"Provider not found\",",
      },
    ],
  },
];

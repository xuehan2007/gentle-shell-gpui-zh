// Rich add-provider form extras: optional icon upload (copied to
// provider-icons/ and shown in the list), advanced fields (context window,
// max output, custom headers, extra endpoints), and per-model connectivity
// testing. All extra data is stored in models.json; existing behaviour is
// unchanged when the new fields are left empty.

export const R31_EDITS = [
  {
    file: "crates/app/src/features/settings/mod.rs",
    what: "Provider form: icon, advanced fields and extra input states",
    edits: [
      {
        find: "    provider_busy: Option<String>,\n    /// The AGENTS.md editor",
        replace: "    provider_busy: Option<String>,\n    provider_icon: Option<String>,\n    provider_advanced_open: bool,\n    provider_context_window: Entity<InputState>,\n    provider_max_tokens: Entity<InputState>,\n    provider_headers: Entity<InputState>,\n    provider_endpoints: Entity<InputState>,\n    /// The AGENTS.md editor",
      },
      {
        find: "        let provider_models = cx.new(|cx| InputState::new(window, cx).placeholder(\"gpt-5, gpt-5-mini\"));\n        let global_instructions = pi_rpc::resolve_homes().agent.join(\"AGENTS.md\");",
        replace: "        let provider_models = cx.new(|cx| InputState::new(window, cx).placeholder(\"gpt-5, gpt-5-mini\"));\n        let provider_context_window = cx.new(|cx| InputState::new(window, cx).placeholder(\"128000\"));\n        let provider_max_tokens = cx.new(|cx| InputState::new(window, cx).placeholder(\"16384\"));\n        let provider_headers = cx.new(|cx| InputState::new(window, cx).placeholder(\"X-Title: Gentle Shell; HTTP-Referer: https://example.com\"));\n        let provider_endpoints = cx.new(|cx| InputState::new(window, cx).placeholder(\"https://backup.example.com/v1\"));\n        let global_instructions = pi_rpc::resolve_homes().agent.join(\"AGENTS.md\");",
      },
      {
        find: "            provider_api: \"openai-completions\".into(),\n            provider_notice: None,\n            provider_busy: None,\n            persona_editor,",
        replace: "            provider_api: \"openai-completions\".into(),\n            provider_notice: None,\n            provider_busy: None,\n            provider_icon: None,\n            provider_advanced_open: false,\n            provider_context_window,\n            provider_max_tokens,\n            provider_headers,\n            provider_endpoints,\n            persona_editor,",
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view.rs",
    what: "Drop cached Markdown/live spans for items the transcript no longer has",
    edits: [
      {
        find: "            let from = dirty.from.min(self.transcript.items.len());\n            self.segment_plans.get_mut().retain(|&(ix, _), _| ix < from);",
        replace: "            let count = self.transcript.items.len();\n            let from = dirty.from.min(count);\n            self.segment_plans.get_mut().retain(|&(ix, _), _| ix < count);\n            // Items removed by compaction/truncation must not leave their\n            // cached Markdown views and live spans in memory.\n            self.markdown.retain(|&(ix, _), _| ix < count);\n            self.live.tools.retain(|&ix, _| ix < count);\n            self.live.thinking.retain(|&(ix, _), _| ix < count);\n            self.live.answer_done.retain(|&ix, _| ix < count);\n            self.live.skills.retain(|&ix, _| ix < count);",
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for provider icon, advanced fields and per-model testing",
    edits: [
      {
        find: "  \"providers.check.failed\": \"Failed: {}\",",
        replace: "  \"providers.check.failed\": \"Failed: {}\",\n  \"providers.icon.label\": \"Icon\",\n  \"providers.icon.choose\": \"Choose image…\",\n  \"providers.icon.clear\": \"Clear\",\n  \"providers.advanced.show\": \"Advanced\",\n  \"providers.advanced.hide\": \"Hide advanced\",\n  \"providers.advanced.context_window\": \"Context window (tokens)\",\n  \"providers.advanced.max_tokens\": \"Max output (tokens)\",\n  \"providers.advanced.headers\": \"Custom headers\",\n  \"providers.advanced.headers_hint\": \"Format: Key: Value; separate several with semicolons\",\n  \"providers.advanced.endpoints\": \"More endpoints\",\n  \"providers.advanced.endpoints_hint\": \"Extra Base URLs tried in order by Detect/Fetch/Test; separated by commas\",\n  \"providers.check.test_all\": \"Test all selected models\",\n  \"providers.check.busy.test_all\": \"Testing all selected models…\",\n  \"providers.check.need_models\": \"Add at least one model ID first\",\n  \"providers.check.test_all_result\": \"Tested all: {} passed, {} failed\",",
      },
    ],
  },
];

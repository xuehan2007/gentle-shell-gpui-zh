// The overlay's source changes, as explicit edits applied to an upstream
// checkout. `scripts/apply.mjs` runs this over a fresh `git archive` of the
// pinned tag; the same list is what the patch in `docs/` describes, so there is
// one definition of "what the Chinese build changes".
//
// Every edit is anchored on text that must still be there: when upstream moves
// the anchor, the edit fails loudly instead of silently doing nothing.

import { SMOOTH_EDITS } from "./smooth-edits.mjs";
import { FOLLOWUP_EDITS } from "./followup-edits.mjs";
import { DEFAULT_MODEL_EDITS } from "./default-model-edits.mjs";
import { MORE_EDITS } from "./more-edits.mjs";
import { PERSONA_EDITS } from "./persona-edits.mjs";
import { SETUP_FIX_EDITS } from "./setup-fix-edits.mjs";
import { R19_EDITS } from "./r19-edits.mjs";
import { R19_UI_EDITS } from "./r19-ui-edits.mjs";
import { R20_EDITS } from "./r20-providers.mjs";
import { R21_EDITS } from "./r21-cloudflare-test.mjs";
import { R22_EDITS } from "./r22-cloudflare.mjs";
import { R23_EDITS } from "./r23-setup.mjs";
import { R24_EDITS } from "./r24-lan.mjs";
import { R33_EDITS } from "./r33-lan.mjs";
import { R34_EDITS } from "./r34-cloudflare-backoff.mjs";
import { R35_EDITS } from "./r35-providers-window.mjs";
import { R36_EDITS } from "./r36-provider-manage.mjs";
import { R25_EDITS } from "./r25-persona-box.mjs";
import { R26_EDITS } from "./r26-pickers.mjs";
import { R27_EDITS } from "./r27-provider-ui.mjs";
import { R28_EDITS } from "./r28.mjs";
import { R29_EDITS } from "./r29.mjs";
import { R30_EDITS } from "./r30.mjs";
import { R31_EDITS } from "./r31.mjs";
import { R32_EDITS } from "./r32.mjs";

export const EDITS = [
  {
    file: "crates/core/src/locale.rs",
    what: "Offer Chinese in the language selector",
    edits: [
      {
        find: `    Language {
        code: "es",
        name: "Español",
        texts: include_str!("../locales/es.json"),
    },
];`,
        replace: `    Language {
        code: "es",
        name: "Español",
        texts: include_str!("../locales/es.json"),
    },
    Language {
        code: "zh-CN",
        name: "简体中文",
        texts: include_str!("../locales/zh-CN.json"),
    },
];`,
      },
      {
        // Upstream keeps only the primary subtag, so a saved `zh-CN` would read
        // back as `zh` and fall to English. Match the whole tag first (any case,
        // either separator), then the primary subtag against each language's own
        // primary, so `zh`, `zh_Hans` and `zh-TW` all reach `zh-CN`.
        find: `pub fn normalize(value: &str) -> String {
    let primary = value
        .split(['-', '_'])
        .next()
        .unwrap_or_default()
        .trim()
        .to_ascii_lowercase();
    LANGUAGES
        .iter()
        .find(|language| language.code() == primary)
        .map_or_else(
            || DEFAULT.to_string(),
            |language| language.code().to_string(),
        )
}`,
        replace: `pub fn normalize(value: &str) -> String {
    let tagged = value.trim().replace('_', "-").to_ascii_lowercase();
    let primary = tagged.split('-').next().unwrap_or_default();
    for language in LANGUAGES {
        let code = language.code().to_ascii_lowercase();
        if code == tagged || code.split('-').next().unwrap_or_default() == primary {
            return language.code().to_string();
        }
    }
    DEFAULT.to_string()
}`,
      },
    ],
  },
  {
    file: "crates/core/src/locale.rs",
    what: "Cover the subtag matching with the catalog's own tests",
    edits: [
      {
        // The upstream test asserts `normalize("fr") == "en"`, which still holds;
        // what it cannot see is that a Chinese tag now resolves instead of
        // falling back to English. This adds that case beside it.
        find: `        assert_eq!(normalize("fr"), "en");
    }`,
        replace: `        assert_eq!(normalize("fr"), "en");
    }

    #[test]
    fn chinese_resolves_in_every_spelling_and_still_falls_back() {
        assert_eq!(normalize("zh-CN"), "zh-CN");
        assert_eq!(normalize("zh_CN"), "zh-CN");
        assert_eq!(normalize("ZH-cn"), "zh-CN");
        assert_eq!(normalize(" zh-CN "), "zh-CN");
        assert_eq!(normalize("zh"), "zh-CN");
        assert_eq!(normalize("zh-Hans"), "zh-CN");
        assert_eq!(normalize("zh_Hans_CN"), "zh-CN");
        assert_eq!(to_json("zh-CN"), serde_json::Value::from("zh-CN"));
        assert_eq!(from_json(&to_json("zh-CN")), "zh-CN");
    }

    #[test]
    fn chinese_really_translates_the_settings_row() {
        let catalog = Catalog::builtin();
        assert_eq!(catalog.text("zh-CN", TITLE), "界面语言");
        assert_eq!(catalog.text("en", TITLE), "Interface language");
        assert_eq!(catalog.text("zh", DESCRIPTION), "应用自身文本的语言。你与 agent 交流所用的语言不受影响。");
    }`,
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/bug_report.rs",
    what: "Use the localized application name instead of a hardcoded Desktop label",
    edits: [{
      find: `.child(format!("Desktop {version}")),`,
      replace: `.child(format!("{} {version}", language::text(cx, "settings.nav.about.app"))),`,
    }],
  },
  {
    file: "scripts/locale-literals.allow.json",
    what: "Remove the now-fixed known untranslated Desktop label",
    edits: [{
      find: `  "known_untranslated": [
    {
      "file": "crates/app/src/features/settings/bug_report.rs",
      "literal": "Desktop {version}"
    }
  ]`,
      replace: `  "known_untranslated": []`,
    }],
  },
  {
    file: "crates/app/src/shared/language.rs",
    what: "Default this separate Chinese build to Chinese without changing English fallback",
    edits: [
      {
        find: `.unwrap_or_else(|| locale::DEFAULT.to_string())`,
        replace: `.unwrap_or_else(|| "zh-CN".to_string())`,
      },
      {
        find: `            locale::DEFAULT,
            "nothing saved yet"`,
        replace: `            "zh-CN",
            "nothing saved yet"`,
      },
    ],
  },
  {
    file: "crates/app/src/features/app_update/network.rs",
    what: "Point the update check at the Chinese repository",
    edits: [
      {
        find: `const RELEASES_API: &str =
    "https://api.github.com/repos/Gentleman-Programming/gentle-shell-gpui/releases";`,
        replace: `const RELEASES_API: &str =
    "https://api.github.com/repos/xuehan2007/gentle-shell-gpui-zh/releases";`,
      },
    ],
  },
  {
    file: "crates/app/src/features/app_update/mod.rs",
    what: "Point the releases page the updater links to at the Chinese repository",
    edits: [
      {
        find: `pub const RELEASES_URL: &str =
    "https://github.com/Gentleman-Programming/gentle-shell-gpui/releases";`,
        replace: `pub const RELEASES_URL: &str =
    "https://github.com/xuehan2007/gentle-shell-gpui-zh/releases";`,
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/pages/about.rs",
    what: "Show this build's own repository, keeping the issues link on upstream",
    edits: [
      {
        // Upstream's tracker stays the place bugs in the shared code go; only the
        // repository link points at this build, so a user can find the source of
        // the Chinese package they are running.
        find: `const REPOSITORY: &str = "https://github.com/Gentleman-Programming/gentle-shell-gpui";`,
        replace: `const REPOSITORY: &str = "https://github.com/xuehan2007/gentle-shell-gpui-zh";`,
      },
    ],
  },
  {
    file: "crates/app/src/main.rs",
    what: "The Go backend extension provides the host tools; no TypeScript extensions are passed",
    edits: [
      {
        find: `    // The generative UI extension (\`gentle_ui\` tool) every agent loads, the
    // \`browser\` and \`screen\` tools, and the canvas tools (active only in an
    // agent opened beside a canvas).
    pi_rpc::set_extensions(
        features::genui::install()
            .into_iter()
            .chain(features::browser::install_extension())
            .chain(features::screen::install_extension())
            .chain(features::canvas::install_extension())
            .collect(),
    );`,
        replace: `    // The Go backend extension (gentle-desktop-go) provides the generative UI,
    // browser, screen and canvas tools; the app passes no TypeScript host
    // extensions to the agent.
    pi_rpc::set_extensions(Vec::new());`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view/model_picker.rs",
    what: "Star models in the picker, saved in settings.json (favoriteModels)",
    edits: [
      {
        find: `use gentle_core::transcript::format_tokens;

impl SessionView {`,
        replace: `use gentle_core::transcript::format_tokens;

/// The models starred in the picker (\`provider/id\`), from the app's settings.json.
fn favorite_models() -> Vec<String> {
    crate::shared::themes::store_path()
        .and_then(|path| crate::shared::themes::read_key(&path, "favoriteModels"))
        .and_then(|value| value.as_array().cloned())
        .map(|items| {
            items
                .iter()
                .filter_map(|item| item.as_str().map(str::to_string))
                .collect()
        })
        .unwrap_or_default()
}

fn model_key(model: &ModelInfo) -> String {
    format!("{}/{}", model.provider, model.id)
}

fn toggle_favorite_model(model: &ModelInfo) -> bool {
    let key = model_key(model);
    let mut favorites = favorite_models();
    let added = if let Some(at) = favorites.iter().position(|item| item == &key) {
        favorites.remove(at);
        false
    } else {
        favorites.push(key);
        true
    };
    if let Some(path) = crate::shared::themes::store_path() {
        let _ = crate::shared::themes::write_key(
            &path,
            "favoriteModels",
            serde_json::json!(favorites),
        );
    }
    added
}

impl SessionView {`,
      },
      {
        find: `    fn filtered_models(&self, cx: &App) -> Vec<ModelInfo> {
        let query = self.model_search.read(cx).value().trim().to_lowercase();
        // One header per provider: the current and default models lead
        // with their provider's whole group instead of splitting it. Grouped
        // before the search, so the providers keep that order in any search.
        gentle_core::profiles::group_by_provider(self.ordered_models(), |m| m.provider.clone())
            .into_iter()
            .filter(|m| {
                query.is_empty()
                    || m.name.to_lowercase().contains(&query)
                    || m.id.to_lowercase().contains(&query)
                    || m.provider.to_lowercase().contains(&query)
            })
            .collect()
    }`,
        replace: `    fn filtered_models(&self, cx: &App) -> Vec<ModelInfo> {
        let query = self.model_search.read(cx).value().trim().to_lowercase();
        let favorites = favorite_models();
        // One header per provider: the current and default models lead
        // with their provider's whole group instead of splitting it. Grouped
        // before the search, so the providers keep that order in any search.
        // Favorites lead the list, keeping their order among themselves.
        let mut models: Vec<ModelInfo> =
            gentle_core::profiles::group_by_provider(self.ordered_models(), |m| m.provider.clone())
                .into_iter()
                .filter(|m| {
                    query.is_empty()
                        || m.name.to_lowercase().contains(&query)
                        || m.id.to_lowercase().contains(&query)
                        || m.provider.to_lowercase().contains(&query)
                })
                .collect();
        models.sort_by_key(|m| !favorites.contains(&model_key(m)));
        models
    }`,
      },
      {
        find: `                let mut provider = "";
                for (i, model) in models.iter().enumerate() {
                    if model.provider != provider {
                        provider = &model.provider;
                        list = list.child(
                            h_flex()
                                .gap_1p5()
                                .px_2()
                                .pt_2()
                                .pb_1()
                                .child(
                                    div()
                                        .size(rems(6. / 16.))
                                        .rounded_full()
                                        .bg(ui::provider_color(provider)),
                                )
                                .child(ui::section_label(provider.to_string())),
                        );
                    }
                    let is_current = current.as_ref() == Some(model);
                    let pick = model.clone();
                    let weak = weak.clone();`,
        replace: `                let favorites = favorite_models();
                let mut provider = "";
                let mut favorites_header = false;
                for (i, model) in models.iter().enumerate() {
                    let key = model_key(model);
                    let is_favorite = favorites.contains(&key);
                    if is_favorite {
                        if !favorites_header {
                            favorites_header = true;
                            provider = "";
                            list = list.child(
                                h_flex()
                                    .gap_1p5()
                                    .px_2()
                                    .pt_2()
                                    .pb_1()
                                    .child(Icon::new(IconName::Star).xsmall().text_color(ui::accent()))
                                    .child(ui::section_label(language::text(
                                        cx,
                                        "session.picker.favorites",
                                    ))),
                            );
                        }
                    } else if model.provider != provider {
                        provider = &model.provider;
                        list = list.child(
                            h_flex()
                                .gap_1p5()
                                .px_2()
                                .pt_2()
                                .pb_1()
                                .child(
                                    div()
                                        .size(rems(6. / 16.))
                                        .rounded_full()
                                        .bg(ui::provider_color(provider)),
                                )
                                .child(ui::section_label(provider.to_string())),
                        );
                    }
                    let is_current = current.as_ref() == Some(model);
                    let pick = model.clone();
                    let weak = weak.clone();
                    let favorite = model.clone();
                    let favorite_weak = weak.clone();
                    let favorite_icon = if is_favorite { ui::accent() } else { ui::faint() };`,
      },
      {
        find: `                            .when(is_current, |this| {
                                this.child(
                                    Icon::new(IconName::Check).xsmall().text_color(ui::accent()),
                                )
                            })
                            .on_click(move |_, window, cx| {`,
        replace: `                            .child(
                                div()
                                    .id(("model-favorite", i))
                                    .cursor_pointer()
                                    .tooltip({
                                        let key = if is_favorite {
                                            "session.picker.favorite_remove"
                                        } else {
                                            "session.picker.favorite_add"
                                        };
                                        move |window, cx| {
                                            gpui_kit::component::tooltip::Tooltip::new(
                                                language::text(cx, key),
                                            )
                                            .build(window, cx)
                                        }
                                    })
                                    .on_click(move |_, _, cx| {
                                        cx.stop_propagation();
                                        toggle_favorite_model(&favorite);
                                        let _ = favorite_weak.update(cx, |_, cx| cx.notify());
                                    })
                                    .child(
                                        Icon::new(IconName::Star)
                                            .xsmall()
                                            .text_color(favorite_icon),
                                    ),
                            )
                            .when(is_current, |this| {
                                this.child(
                                    Icon::new(IconName::Check).xsmall().text_color(ui::accent()),
                                )
                            })
                            .on_click(move |_, window, cx| {`,
      },
    ],
  },
  {
    file: "crates/app/src/features/app_update/network.rs",
    what: "Fetch the upstream project's latest release for the Updates screen",
    edits: [
      {
        find: `pub(super) fn fetch_release(words: &Words) -> Result<Release, Problem> {
    fetch_release_at(&format!("{RELEASES_API}/latest"), words)
}`,
        replace: `const UPSTREAM_RELEASES_API: &str =
    "https://api.github.com/repos/Gentleman-Programming/gentle-shell-gpui/releases";

pub(super) fn fetch_release(words: &Words) -> Result<Release, Problem> {
    fetch_release_at(&format!("{RELEASES_API}/latest"), words)
}

/// The upstream project's latest stable release, for the Updates screen.
pub(super) fn fetch_upstream_release(words: &Words) -> Result<Release, Problem> {
    fetch_release_at(&format!("{UPSTREAM_RELEASES_API}/latest"), words)
}`,
      },
    ],
  },
  {
    file: "crates/app/src/features/app_update/mod.rs",
    what: "Check the upstream project's latest release beside this build's own",
    edits: [
      {
        find: `pub struct AppUpdate {
    pub status: Status,
    _job: Task<()>,
}`,
        replace: `pub struct AppUpdate {
    pub status: Status,
    /// The upstream project's latest release, when the check has answered.
    pub upstream: Option<Result<Release, Problem>>,
    _job: Task<()>,
    _upstream_job: Task<()>,
}`,
      },
      {
        find: `    cx.set_global(AppUpdate {
        status: Status::Idle,
        _job: Task::ready(()),
    });`,
        replace: `    cx.set_global(AppUpdate {
        status: Status::Idle,
        upstream: None,
        _job: Task::ready(()),
        _upstream_job: Task::ready(()),
    });`,
      },
      {
        find: `pub fn status(cx: &App) -> &Status {
    &cx.global::<AppUpdate>().status
}`,
        replace: `pub fn status(cx: &App) -> &Status {
    &cx.global::<AppUpdate>().status
}

/// The upstream project's latest release, when checked.
pub fn upstream(cx: &App) -> Option<&Result<Release, Problem>> {
    cx.try_global::<AppUpdate>()?.upstream.as_ref()
}

/// Check the upstream repository's latest release beside this build's own.
pub fn check_upstream(cx: &mut App) {
    let words = Words::read(cx);
    let job = cx.spawn(async move |cx| {
        let result = cx
            .background_executor()
            .spawn(async move { network::fetch_upstream_release(&words) })
            .await;
        cx.update(|cx| {
            cx.update_global::<AppUpdate, _>(|update, _| update.upstream = Some(result));
        });
    });
    cx.global_mut::<AppUpdate>()._upstream_job = job;
}`,
      },
      {
        find: `            Err(_) => Status::Idle,
        };
        cx.update(|cx| set_status(status, cx));
    });
    cx.global_mut::<AppUpdate>()._job = job;
}`,
        replace: `            Err(_) => Status::Idle,
        };
        cx.update(|cx| set_status(status, cx));
    });
    cx.global_mut::<AppUpdate>()._job = job;
    check_upstream(cx);
}`,
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/app.rs",
    what: "Show the upstream latest release and its releases page in Updates",
    edits: [
      {
        find: `    .child(row(
        language::text(cx, "settings.updates.app.version"),
        version(cx),
    ))
    .child(state)`,
        replace: `    .child(row(
        language::text(cx, "settings.updates.app.version"),
        version(cx),
    ))
    .child(row(
        language::text(cx, "settings.updates.app.upstream"),
        match app_update::upstream(cx) {
            None => "…".to_string(),
            Some(Ok(release)) => format!("v{}", release.version),
            Some(Err(_)) => "—".to_string(),
        },
    ))
    .child(state)`,
      },
      {
        find: `        actions().mt_2().child(
            ActionButton::new("app-update-check")
                .secondary()
                .small()
                .icon(Icon::new(IconName::RefreshCw))
                .label(language::text(cx, "settings.updates.check"))
                .loading(matches!(status, app_update::Status::Checking))
                .disabled(status.busy())
                .on_click(|_, _, cx| app_update::check(true, cx)),
        ),`,
        replace: `        actions()
            .mt_2()
            .child(
                ActionButton::new("app-update-check")
                    .secondary()
                    .small()
                    .icon(Icon::new(IconName::RefreshCw))
                    .label(language::text(cx, "settings.updates.check"))
                    .loading(matches!(status, app_update::Status::Checking))
                    .disabled(status.busy())
                    .on_click(|_, _, cx| app_update::check(true, cx)),
            )
            .child(releases_button(
                "app-upstream-releases",
                "https://github.com/Gentleman-Programming/gentle-shell-gpui/releases".to_string(),
            )),`,
      },
    ],
  },
  {
    file: "crates/server/src/saved.rs",
    what: "Drop host extensions saved by an older build when restoring a session",
    edits: [
      {
        find: `        let launch = match value.get("launch").filter(|launch| !launch.is_null()) {
            None => None,
            // One that can't be read starts as the server chooses.
            Some(launch) => Launch::parse(launch).ok(),
        };`,
        replace: `        let launch = match value.get("launch").filter(|launch| !launch.is_null()) {
            None => None,
            // One that can't be read starts as the server chooses. Host
            // extensions saved by an older build are dropped: the Go backend
            // extension provides those tools and the saved files would only
            // conflict with it.
            Some(launch) => Launch::parse(launch).ok().map(|mut launch| {
                launch.extensions.clear();
                launch
            }),
        };`,
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "Strings for the model picker favorites and the upstream release row",
    edits: [
      {
        find: `  "session.picker.effort.thinking.show": "Show",
  "session.picker.loading": "Loading models…",`,
        replace: `  "session.picker.effort.thinking.show": "Show",
  "session.picker.favorite_add": "Add to favorites",
  "session.picker.favorite_remove": "Remove from favorites",
  "session.picker.favorites": "Favorites",
  "session.picker.loading": "Loading models…",`,
      },
      {
        find: `  "settings.updates.app.version": "Version",
  "settings.updates.app.development_build": "development build",`,
        replace: `  "settings.updates.app.version": "Version",
  "settings.updates.app.upstream": "Upstream latest",
  "settings.updates.app.development_build": "development build",`,
      },
    ],
  },
  {
    file: "crates/pi-rpc/src/remote/relay.rs",
    what: "Phone access: a web message may carry proxy settings, and hosting reports them",
    edits: [
      { find: "    Tailnet {\n        enabled: Option<bool>,\n    },\n    /// Phone access: both `None` asks how it stands.\n    Web {\n        enabled: Option<bool>,\n        port: Option<u16>,\n    },\n    /// Each machine an object with `name`, `host`, `port` and `fingerprint`.\n    MakeHost {", replace: "    Tailnet {\n        enabled: Option<bool>,\n    },\n    /// Phone access: both `None` asks how it stands. `proxy` (only with a\n    /// proxy-capable client) replaces the saved proxy settings when given.\n    Web {\n        enabled: Option<bool>,\n        port: Option<u16>,\n        proxy: Option<Value>,\n    },\n    /// Each machine an object with `name`, `host`, `port` and `fingerprint`.\n    MakeHost {" },
      { find: "    pub port: u16,\n    pub error: Option<String>,\n    pub prefix: String,\n}\n\nimpl WebStatus {\n    pub fn to_json(&self) -> Value {\n        json!({\"on\": self.on, \"port\": self.port, \"error\": self.error, \"prefix\": self.prefix})\n    }\n\n    /// A `hosting` message's `web`; `None` from a server without it.", replace: "    pub port: u16,\n    pub error: Option<String>,\n    pub prefix: String,\n    /// The owner's own reverse proxy settings, default when tailscale serve\n    /// only. A client that does not know them simply ignores the field.\n    pub proxy: Value,\n}\n\nimpl WebStatus {\n    pub fn to_json(&self) -> Value {\n        json!({\"on\": self.on, \"port\": self.port, \"error\": self.error, \"prefix\": self.prefix, \"proxy\": self.proxy})\n    }\n\n    /// A `hosting` message's `web`; `None` from a server without it." },
      { find: "                .and_then(|port| u16::try_from(port).ok())?,\n            error: web[\"error\"].as_str().map(str::to_string),\n            prefix: web[\"prefix\"].as_str().unwrap_or_default().to_string(),\n        })\n    }\n}", replace: "                .and_then(|port| u16::try_from(port).ok())?,\n            error: web[\"error\"].as_str().map(str::to_string),\n            prefix: web[\"prefix\"].as_str().unwrap_or_default().to_string(),\n            proxy: web.get(\"proxy\").cloned().unwrap_or(Value::Null),\n        })\n    }\n}" },
      { find: "                            .ok_or(\"port must be a number from 1 to 65535\")?,\n                    ),\n                },\n            },\n            \"make_host\" => Self::MakeHost {\n                machines: machine_entries(message)?,", replace: "                            .ok_or(\"port must be a number from 1 to 65535\")?,\n                    ),\n                },\n                proxy: message.get(\"proxy\").filter(|proxy| !proxy.is_null()).cloned(),\n            },\n            \"make_host\" => Self::MakeHost {\n                machines: machine_entries(message)?," },
      { find: "            DeviceMessage::parse(&web(None)),\n            Ok(DeviceMessage::Web {\n                enabled: None,\n                port: None\n            })\n        ));\n        assert!(matches!(\n            DeviceMessage::parse(&json!({\"type\": \"web\", \"enabled\": true, \"port\": 8080})),\n            Ok(DeviceMessage::Web {\n                enabled: Some(true),\n                port: Some(8080)\n            })\n        ));\n        for bad in [", replace: "            DeviceMessage::parse(&web(None)),\n            Ok(DeviceMessage::Web {\n                enabled: None,\n                port: None,\n                proxy: None\n            })\n        ));\n        assert!(matches!(\n            DeviceMessage::parse(&json!({\"type\": \"web\", \"enabled\": true, \"port\": 8080})),\n            Ok(DeviceMessage::Web {\n                enabled: Some(true),\n                port: Some(8080),\n                proxy: None\n            })\n        ));\n        for bad in [" },
      { find: "            port: 47472,\n            error: Some(\"this machine isn't the host\".into()),\n            prefix: \"ab\".repeat(32),\n        };\n        let hosting = json!({\"type\": \"hosting\", \"web\": status.to_json()});\n        assert_eq!(WebStatus::parse(&hosting), Some(status));", replace: "            port: 47472,\n            error: Some(\"this machine isn't the host\".into()),\n            prefix: \"ab\".repeat(32),\n            proxy: Value::Null,\n        };\n        let hosting = json!({\"type\": \"hosting\", \"web\": status.to_json()});\n        assert_eq!(WebStatus::parse(&hosting), Some(status));" },
    ],
  },
  {
    file: "crates/server/src/host.rs",
    what: "Phone access behind the owner's own reverse proxy: the options, persistence and switch",
    edits: [
      { find: "    pub web: Option<u16>,\n    /// Serve the phone requests without `Tailscale-User-Login` too.\n    pub web_local: bool,\n}\n\nimpl Options {\n    /// Parse options for `run`, `start` and `install`, in any order.\n    pub fn parse(args: &[String]) -> Result<Self> {\n        let mut options = Self::default();\n        let port = |arg: &str, port: &str| {\n            let port = port.parse::<u16>().ok().filter(|port| *port > 0);\n            port.with_context(|| format!(\"{arg}: not a port\"))", replace: "    pub web: Option<u16>,\n    /// Serve the phone requests without `Tailscale-User-Login` too.\n    pub web_local: bool,\n    /// Phone access behind the owner's own reverse proxy (`--web-identity-header`,\n    /// `--web-owner`, `--web-host`); given, it replaces the saved settings once\n    /// saved.\n    pub proxy: Option<web::WebProxy>,\n}\n\nimpl Options {\n    /// Parse options for `run`, `start` and `install`, in any order.\n    pub fn parse(args: &[String]) -> Result<Self> {\n        let mut options = Self::default();\n        let mut proxy = web::WebProxy::default();\n        let mut proxied = false;\n        let port = |arg: &str, port: &str| {\n            let port = port.parse::<u16>().ok().filter(|port| *port > 0);\n            port.with_context(|| format!(\"{arg}: not a port\"))" },
      { find: "                        options.tailnet = Some(port(other, given)?);\n                    } else if let Some(given) = other.strip_prefix(\"--web=\") {\n                        options.web = Some(port(other, given)?);\n                    } else {\n                        bail!(\"unknown option {other:?}; see gentle-shell-server help\");\n                    }", replace: "                        options.tailnet = Some(port(other, given)?);\n                    } else if let Some(given) = other.strip_prefix(\"--web=\") {\n                        options.web = Some(port(other, given)?);\n                    } else if let Some(given) = other.strip_prefix(\"--web-identity-header=\") {\n                        proxy.identity_header = Some(given.to_string());\n                        proxied = true;\n                    } else if let Some(given) = other.strip_prefix(\"--web-owner=\") {\n                        // The service files the options go to don't quote them.\n                        if !given\n                            .bytes()\n                            .all(|byte| byte.is_ascii_alphanumeric() || b\"@._+-\".contains(&byte))\n                        {\n                            bail!(\"--web-owner: a login has only letters, digits and @ . _ + -\");\n                        }\n                        proxy.owner = Some(given.to_string());\n                        proxied = true;\n                    } else if let Some(given) = other.strip_prefix(\"--web-host=\") {\n                        proxy.host = Some(given.to_ascii_lowercase());\n                        proxied = true;\n                    } else {\n                        bail!(\"unknown option {other:?}; see gentle-shell-server help\");\n                    }" },
      { find: "        if options.allow_identified && options.tailnet.is_none() {\n            bail!(\"--tailnet-allow-identified needs --tailnet\");\n        }\n        Ok(options)\n    }\n", replace: "        if options.allow_identified && options.tailnet.is_none() {\n            bail!(\"--tailnet-allow-identified needs --tailnet\");\n        }\n        if proxied {\n            proxy.validate().map_err(|why| anyhow::anyhow!(\"{why}\"))?;\n            options.proxy = Some(proxy);\n        }\n        Ok(options)\n    }\n" },
      { find: "        if self.web_local {\n            args.push(\"--web-local\".into());\n        }\n        args\n    }\n}", replace: "        if self.web_local {\n            args.push(\"--web-local\".into());\n        }\n        if let Some(proxy) = &self.proxy {\n            if let Some(header) = &proxy.identity_header {\n                args.push(format!(\"--web-identity-header={header}\"));\n            }\n            if let Some(owner) = &proxy.owner {\n                args.push(format!(\"--web-owner={owner}\"));\n            }\n            if let Some(host) = &proxy.host {\n                args.push(format!(\"--web-host={host}\"));\n            }\n        }\n        args\n    }\n}" },
      { find: "    };\n    // With --web it serves the phone while host; else as last switched.\n    let web_file = paths.dir.join(\"web.json\");\n    let mut web_switch = tailnet::Switch::read(&web_file, web::DEFAULT_PORT);\n    if let Some(port) = options.web {\n        web_switch = tailnet::Switch {\n            enabled: true,\n            port,\n        };\n        if let Err(error) = web_switch.write(&web_file) {\n            eprintln!(\"could not save the phone access switch: {error:#}\");\n        }\n    }\n    let listener = local::Listener::bind_checked(paths)?;", replace: "    };\n    // With --web it serves the phone while host; else as last switched.\n    let web_file = paths.dir.join(\"web.json\");\n    let (saved_switch, saved_proxy) = web::read_settings(&web_file, web::DEFAULT_PORT);\n    let mut web_switch = saved_switch;\n    let mut web_proxy = match saved_proxy {\n        Ok(proxy) => proxy,\n        Err(why) => {\n            eprintln!(\"{why}\");\n            web::WebProxy::default()\n        }\n    };\n    if let Some(proxy) = &options.proxy {\n        web_proxy = proxy.clone();\n    }\n    if options.web.is_some() || options.proxy.is_some() {\n        if let Some(port) = options.web {\n            web_switch = tailnet::Switch {\n                enabled: true,\n                port,\n            };\n        }\n        if let Err(error) = web::write_settings(&web_file, web_switch, &web_proxy) {\n            eprintln!(\"could not save the phone access settings: {error:#}\");\n        }\n    }\n    let listener = local::Listener::bind_checked(paths)?;" },
      { find: "        web: Mutex::new(Web {\n            switch: web_switch,\n            local: options.web_local,\n            running: None,\n            error: None,\n            retry: None,", replace: "        web: Mutex::new(Web {\n            switch: web_switch,\n            local: options.web_local,\n            proxy: web_proxy,\n            running: None,\n            error: None,\n            retry: None," },
      { find: "    }\n    server.apply_hosting(None);\n    // Its own endpoint listens: the hub reaches this machine there.\n    server.apply_web(None, None);\n    match tailnet {\n        Some(bound) => {\n            let listening = server.run_tailnet(bound);", replace: "    }\n    server.apply_hosting(None);\n    // Its own endpoint listens: the hub reaches this machine there.\n    server.apply_web(None, None, None);\n    match tailnet {\n        Some(bound) => {\n            let listening = server.run_tailnet(bound);" },
      { find: "    switch: tailnet::Switch,\n    /// `--web-local`.\n    local: bool,\n    running: Option<web::Running>,\n    /// Why it doesn't serve although it is switched on.\n    error: Option<String>,", replace: "    switch: tailnet::Switch,\n    /// `--web-local`.\n    local: bool,\n    /// The owner's own reverse proxy settings (the default: tailscale serve).\n    proxy: web::WebProxy,\n    running: Option<web::Running>,\n    /// Why it doesn't serve although it is switched on.\n    error: Option<String>," },
      { find: "                .as_ref()\n                .map(|running| running.prefix.clone())\n                .unwrap_or_default(),\n        }\n        .to_json();\n        message", replace: "                .as_ref()\n                .map(|running| running.prefix.clone())\n                .unwrap_or_default(),\n            proxy: web.proxy.to_json(),\n        }\n        .to_json();\n        message" },
      { find: "    /// is switched, while this machine is the host. Its hub runs only while\n    /// it serves; failing to (its port taken), it is tried again every\n    /// [`WEB_RETRY`]. Every local client is told how it stands.\n    fn apply_web(self: &Arc<Self>, enabled: Option<bool>, port: Option<u16>) {\n        let stopped = {\n            let mut web = self.web.lock().unwrap();\n            let before = web.switch;\n            if let Some(enabled) = enabled {\n                web.switch.enabled = enabled;\n            }\n            if let Some(port) = port {\n                web.switch.port = port;\n            }\n            if web.switch != before\n                && let Err(error) = web.switch.write(&self.paths.dir.join(\"web.json\"))\n            {\n                eprintln!(\"could not save the phone access switch: {error:#}\");\n            }\n            let (port, local) = (web.switch.port, web.local);\n            let host = self.role.lock().unwrap().list().host;\n            if !(web.switch.enabled && host) {\n                self.apply_role(false);", replace: "    /// is switched, while this machine is the host. Its hub runs only while\n    /// it serves; failing to (its port taken), it is tried again every\n    /// [`WEB_RETRY`]. Every local client is told how it stands.\n    fn apply_web(\n        self: &Arc<Self>,\n        enabled: Option<bool>,\n        port: Option<u16>,\n        proxy: Option<web::WebProxy>,\n    ) {\n        let stopped = {\n            let mut web = self.web.lock().unwrap();\n            let before = web.switch;\n            let proxy_before = web.proxy.clone();\n            if let Some(enabled) = enabled {\n                web.switch.enabled = enabled;\n            }\n            if let Some(port) = port {\n                web.switch.port = port;\n            }\n            if let Some(proxy) = proxy {\n                web.proxy = proxy;\n            }\n            if (web.switch != before || web.proxy != proxy_before)\n                && let Err(error) = web::write_settings(&self.paths.dir.join(\"web.json\"), web.switch, &web.proxy)\n            {\n                eprintln!(\"could not save the phone access settings: {error:#}\");\n            }\n            let (port, local, proxy) = (web.switch.port, web.local, web.proxy.clone());\n            let host = self.role.lock().unwrap().list().host;\n            if !(web.switch.enabled && host) {\n                self.apply_role(false);" },
      { find: "            } else if web\n                .running\n                .as_ref()\n                .is_some_and(|running| running.port == port)\n            {\n                self.apply_role(true);\n                None", replace: "            } else if web\n                .running\n                .as_ref()\n                .is_some_and(|running| running.matches(port, &proxy))\n            {\n                self.apply_role(true);\n                None" },
      { find: "                    let hub = self\n                        .apply_role(true)\n                        .ok_or_else(|| anyhow::anyhow!(NOT_HOST))?;\n                    bound.serve(hub, local)\n                });\n                match started {\n                    Ok(running) => {", replace: "                    let hub = self\n                        .apply_role(true)\n                        .ok_or_else(|| anyhow::anyhow!(NOT_HOST))?;\n                    bound.serve(hub, local, proxy)\n                });\n                match started {\n                    Ok(running) => {" },
      { find: "                    if server.stopping() {\n                        return;\n                    }\n                    server.apply_web(None, None);\n                }\n            });\n        match spawned {", replace: "                    if server.stopping() {\n                        return;\n                    }\n                    server.apply_web(None, None, None);\n                }\n            });\n        match spawned {" },
      { find: "            wire::machine_list(role.list())\n        };\n        self.tell(&list, |via| via != Via::Paired);\n        self.apply_web(None, None);\n        Ok(None)\n    }\n", replace: "            wire::machine_list(role.list())\n        };\n        self.tell(&list, |via| via != Via::Paired);\n        self.apply_web(None, None, None);\n        Ok(None)\n    }\n" },
      { find: "                    None => Ok(Some(self.hosting_message())),\n                }\n            }\n            DeviceMessage::Web { enabled, port } => {\n                only_here(\"switch phone access\")?;\n                if enabled.is_none() && port.is_none() {\n                    return Ok(Some(self.hosting_message()));\n                }\n                // Every local client hears the `hosting` that follows.\n                self.apply_web(enabled, port);\n                Ok(None)\n            }\n            DeviceMessage::MakeHost { machines } => {", replace: "                    None => Ok(Some(self.hosting_message())),\n                }\n            }\n            DeviceMessage::Web {\n                enabled,\n                port,\n                proxy,\n            } => {\n                only_here(\"switch phone access\")?;\n                if enabled.is_none() && port.is_none() && proxy.is_none() {\n                    return Ok(Some(self.hosting_message()));\n                }\n                // Every local client hears the `hosting` that follows.\n                let saved = proxy\n                    .as_ref()\n                    .map(|value| {\n                        web::WebProxy::from_json(value)\n                            .map_err(|why| format!(\"invalid proxy settings: {why}\"))\n                    })\n                    .transpose()?;\n                self.apply_web(enabled, port, saved);\n                Ok(None)\n            }\n            DeviceMessage::MakeHost { machines } => {" },
      { find: "                };\n                if let Some(list) = changed {\n                    self.tell(&list, |via| via != Via::Paired);\n                    self.apply_web(None, None);\n                }\n                let outcome = match outcome {\n                    Ok(crate::role::FirstHostOutcome::Applied) => wire::FirstHostOutcome::Applied,", replace: "                };\n                if let Some(list) = changed {\n                    self.tell(&list, |via| via != Via::Paired);\n                    self.apply_web(None, None, None);\n                }\n                let outcome = match outcome {\n                    Ok(crate::role::FirstHostOutcome::Applied) => wire::FirstHostOutcome::Applied," },
      { find: "            web: Mutex::new(Web {\n                switch: tailnet::Switch::read(&paths.dir.join(\"web.json\"), web::DEFAULT_PORT),\n                local: false,\n                running: None,\n                error: None,\n                retry: None,", replace: "            web: Mutex::new(Web {\n                switch: tailnet::Switch::read(&paths.dir.join(\"web.json\"), web::DEFAULT_PORT),\n                local: false,\n                proxy: Default::default(),\n                running: None,\n                error: None,\n                retry: None," },
    ],
  },
  {
    file: "crates/server/src/main.rs",
    what: "Document the proxy options in the server help",
    edits: [
      { find: "                              machine's owner in Tailscale gets in\n  --web-local                 Also serve requests that don't come through\n                              tailscale serve (testing on this machine)\n\nWithout --tailnet, the server listens on the tailnet when Gentle Shell Desktop\non this machine switched it on (Configuration > Remote access > Reachable from", replace: "                              machine's owner in Tailscale gets in\n  --web-local                 Also serve requests that don't come through\n                              tailscale serve (testing on this machine)\n  --web-identity-header=NAME  Behind your own reverse proxy: the header it\n                              names the signed-in user with, instead of\n                              Tailscale-User-Login (e.g.\n                              Cf-Access-Authenticated-User-Email)\n  --web-owner=LOGIN           With --web-identity-header: the login that\n                              header must carry\n  --web-host=NAME             With the proxy: the public host name it serves\n                              as, let in like this machine's MagicDNS name\n\nWithout --tailnet, the server listens on the tailnet when Gentle Shell Desktop\non this machine switched it on (Configuration > Remote access > Reachable from" },
    ],
  },
  {
    file: "crates/server/src/web.rs",
    what: "Phone access behind the owner's own reverse proxy: identity header, owner and public host",
    edits: [
      { find: "/// The port phone access listens on unless told another.\npub const DEFAULT_PORT: u16 = 47472;\n\n/// How often an idle event stream gets a comment, so proxies keep it and a\n/// phone that left is noticed.\nconst KEEP_ALIVE: Duration = Duration::from_secs(15);", replace: "/// The port phone access listens on unless told another.\npub const DEFAULT_PORT: u16 = 47472;\n\n/// Behind the owner's own reverse proxy (Cloudflare Tunnel, a reverse proxy\n/// with an identity provider): the header the proxy names the signed-in user\n/// with, the login it must carry, and the public host it serves as. All\n/// three empty when phone access is reached through `tailscale serve`.\n///\n/// `bind`/`trusted` are not here: the proxy reaches the loopback listener,\n/// so the peer stays `127.0.0.1` and the address never widens.\n#[derive(Debug, Clone, Default, PartialEq, Eq)]\npub struct WebProxy {\n    /// The header the proxy names who is behind it with, instead of\n    /// `Tailscale-User-Login`.\n    pub identity_header: Option<String>,\n    /// The login that header must name.\n    pub owner: Option<String>,\n    /// The name the proxy serves it as, let in as `Host` like the machine's\n    /// own MagicDNS name; lowercase, without a port.\n    pub host: Option<String>,\n}\n\nimpl WebProxy {\n    /// Why these settings can't be used together; none when they can.\n    pub fn validate(&self) -> Result<(), String> {\n        if let Some(header) = &self.identity_header\n            && (header.is_empty()\n                || !header\n                    .bytes()\n                    .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-'))\n        {\n            return Err(\"the identity header must be a header name (letters, digits and -)\".into());\n        }\n        if self\n            .owner\n            .as_ref()\n            .is_some_and(|owner| owner.trim().is_empty())\n        {\n            return Err(\"the owner can't be empty\".into());\n        }\n        if self.identity_header.is_some() != self.owner.is_some() {\n            return Err(\"an identity header and an owner go together\".into());\n        }\n        if let Some(host) = &self.host\n            && !is_host_name(host)\n        {\n            return Err(\"the public host must be a host name, without scheme or port\".into());\n        }\n        Ok(())\n    }\n\n    /// As `web.json`, the `web` message and `hosting`'s `web` carry it.\n    pub fn to_json(&self) -> Value {\n        json!({\n            \"identityHeader\": self.identity_header,\n            \"owner\": self.owner,\n            \"host\": self.host,\n        })\n    }\n\n    /// Settings from `value` ([`Self::to_json`]), checked ([`Self::validate`]);\n    /// a missing or `null` field is its default, and an empty string is no value.\n    pub fn from_json(value: &Value) -> Result<Self, String> {\n        if !value.is_object() {\n            return Err(\"proxy must be an object\".into());\n        }\n        let text = |field: &str| -> Result<Option<String>, String> {\n            match &value[field] {\n                Value::Null => Ok(None),\n                Value::String(text) if text.trim().is_empty() => Ok(None),\n                Value::String(text) => Ok(Some(text.trim().to_string())),\n                _ => Err(format!(\"{field} must be text\")),\n            }\n        };\n        let proxy = Self {\n            identity_header: text(\"identityHeader\")?,\n            owner: text(\"owner\")?,\n            host: text(\"host\")?.map(|host| host.to_ascii_lowercase()),\n        };\n        proxy.validate()?;\n        Ok(proxy)\n    }\n}\n\n/// Whether `host` is a host name: labels of letters, digits and `-`, at most\n/// 253 characters. Lowercase (`host_name` already is).\nfn is_host_name(host: &str) -> bool {\n    !host.is_empty()\n        && host.len() <= 253\n        && host.split('.').all(|label| {\n            !label.is_empty()\n                && label.len() <= 63\n                && label\n                    .bytes()\n                    .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')\n        })\n}\n\n/// How often an idle event stream gets a comment, so proxies keep it and a\n/// phone that left is noticed.\nconst KEEP_ALIVE: Duration = Duration::from_secs(15);" },
      { find: "    pub port: u16,\n    /// The secret first path segment it serves under.\n    pub prefix: String,\n    stop: Arc<AtomicBool>,\n    threads: Vec<std::thread::JoinHandle<()>>,\n}", replace: "    pub port: u16,\n    /// The secret first path segment it serves under.\n    pub prefix: String,\n    /// The proxy settings it was started with: changing them restarts it.\n    proxy: WebProxy,\n    stop: Arc<AtomicBool>,\n    threads: Vec<std::thread::JoinHandle<()>>,\n}" },
      { find: "            let _ = thread.join();\n        }\n    }\n}\n\n/// Phone access bound to its port, not serving yet.", replace: "            let _ = thread.join();\n        }\n    }\n\n    /// Whether this run was started with `port` and `proxy`, so it still serves\n    /// what the current switch and proxy settings ask for.\n    pub fn matches(&self, port: u16, proxy: &WebProxy) -> bool {\n        self.port == port && self.proxy == *proxy\n    }\n}\n\n/// Phone access bound to its port, not serving yet." },
      { find: "impl Bound {\n    /// Serve `hub`'s machines; `local`: without `Tailscale-User-Login` too\n    /// (`--web-local`). Failing, nothing it started is left listening.\n    pub fn serve(self, hub: Arc<Hub>, local: bool) -> Result<Running> {\n        // Notifications: a phone that subscribed hears of what needs its\n        // owner while phone access serves; one sender per hub, however\n        // often serving starts again.\n        let push = notifications(&hub, &self.state);\n        let auth = Arc::new(Auth {\n            local,\n            prefix: self.prefix.clone(),\n            machine: Mutex::default(),\n            push,", replace: "impl Bound {\n    /// Serve `hub`'s machines; `local`: without `Tailscale-User-Login` too\n    /// (`--web-local`). Failing, nothing it started is left listening.\n    pub fn serve(self, hub: Arc<Hub>, local: bool, proxy: WebProxy) -> Result<Running> {\n        // Notifications: a phone that subscribed hears of what needs its\n        // owner while phone access serves; one sender per hub, however\n        // often serving starts again.\n        let push = notifications(&hub, &self.state);\n        let auth = Arc::new(Auth {\n            local,\n            proxy: proxy.clone(),\n            prefix: self.prefix.clone(),\n            machine: Mutex::default(),\n            push," },
      { find: "        let mut running = Running {\n            port: self.port,\n            prefix: self.prefix,\n            stop: Arc::new(AtomicBool::new(false)),\n            threads: Vec::new(),\n        };", replace: "        let mut running = Running {\n            port: self.port,\n            prefix: self.prefix,\n            proxy,\n            stop: Arc::new(AtomicBool::new(false)),\n            threads: Vec::new(),\n        };" },
      { find: "struct Auth {\n    /// `--web-local`: requests without `Tailscale-User-Login` too.\n    local: bool,\n    prefix: String,\n    /// What Tailscale says of this machine, and when it was read.\n    machine: Mutex<Option<(Instant, Machine)>>,", replace: "struct Auth {\n    /// `--web-local`: requests without `Tailscale-User-Login` too.\n    local: bool,\n    /// Behind the owner's own reverse proxy; the default without.\n    proxy: WebProxy,\n    prefix: String,\n    /// What Tailscale says of this machine, and when it was read.\n    machine: Mutex<Option<(Instant, Machine)>>," },
      { find: "    }\n}\n\n/// The secret path prefix, 64 hex digits, owner-only in `<state>/web-prefix`;\n/// made on first use, and again once that file is deleted.\nfn prefix(state: &Path) -> Result<String> {", replace: "    }\n}\n\n/// The phone access switch and the proxy settings saved in `file`.\n///\n/// The switch is the same file `tailnet::Switch::read` reads (`enabled`,\n/// `port`); the proxy is read from the same object's extra fields. A file\n/// that cannot be read or whose proxy fields are invalid is `Err(why)` for\n/// the proxy, never a silently different setting.\npub fn read_settings(file: &Path, default_port: u16) -> (crate::tailnet::Switch, Result<WebProxy, String>) {\n    let switch = crate::tailnet::Switch::read(file, default_port);\n    let proxy = match std::fs::read_to_string(file) {\n        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(WebProxy::default()),\n        Err(error) => Err(error.to_string()),\n        Ok(text) => serde_json::from_str::<Value>(&text)\n            .map_err(|error| error.to_string())\n            .and_then(|saved| WebProxy::from_json(&saved)),\n    };\n    let proxy = proxy.map_err(|why| {\n        format!(\"the saved proxy settings are invalid: {why}; save them again or remove web.json\")\n    });\n    (switch, proxy)\n}\n\n/// Keep `switch` and `proxy` in `file`, owner only: `{\"enabled\",\"port\"}`, and\n/// the proxy's fields when it isn't the default.\npub fn write_settings(file: &Path, switch: crate::tailnet::Switch, proxy: &WebProxy) -> Result<()> {\n    let mut text = json!({\"enabled\": switch.enabled, \"port\": switch.port});\n    if *proxy != WebProxy::default()\n        && let (Some(text), Value::Object(fields)) = (text.as_object_mut(), proxy.to_json())\n    {\n        text.extend(fields);\n    }\n    crate::saved::write_private(file, &text.to_string())\n}\n\n/// The secret path prefix, 64 hex digits, owner-only in `<state>/web-prefix`;\n/// made on first use, and again once that file is deleted.\nfn prefix(state: &Path) -> Result<String> {" },
      { find: "    (secret && rest.starts_with('/')).then_some(rest)\n}\n\n/// Whether a request from `peer` naming `host`, with the\n/// `Tailscale-User-Login` `login`, is served; why not. `machine` reads this\n/// machine as Tailscale says it.\nfn admit(\n    peer: IpAddr,\n    host: Option<&str>,\n    login: Option<&str>,\n    local: bool,\n    machine: impl Fn() -> Result<Machine, String>,\n) -> Result<(), String> {\n    if !peer.is_loopback() {", replace: "    (secret && rest.starts_with('/')).then_some(rest)\n}\n\n/// Whether a request from `peer` naming `host`, whose headers `header`\n/// reads (every value of one), is served; why not. A login header sent\n/// twice names nobody. `machine` reads this machine as Tailscale says it,\n/// and is not asked when `proxy` names the owner's login header.\nfn admit<'a>(\n    peer: IpAddr,\n    host: Option<&str>,\n    header: impl Fn(&str) -> Vec<&'a str>,\n    local: bool,\n    proxy: &WebProxy,\n    machine: impl Fn() -> Result<Machine, String>,\n) -> Result<(), String> {\n    if !peer.is_loopback() {" },
      { find: "    let named = match name.as_str() {\n        \"127.0.0.1\" | \"localhost\" | \"::1\" => true,\n        \"\" => false,\n        name => machine().is_ok_and(|machine| {\n            machine\n                .name", replace: "    let named = match name.as_str() {\n        \"127.0.0.1\" | \"localhost\" | \"::1\" => true,\n        \"\" => false,\n        // The owner's own proxy serves it under this name.\n        name if proxy.host.as_deref().is_some_and(|own| own == name) => true,\n        name => machine().is_ok_and(|machine| {\n            machine\n                .name" },
      { find: "    if !named {\n        return Err(\"phone access answers only as this machine or its own tailnet name\".into());\n    }\n    match login {\n        Some(login) => {\n            let owner = machine()?.owner;\n            if owner.is_empty() {\n                Err(\"this machine is tagged in Tailscale, so it has no owner to let in\".into())\n            } else if owner == login {\n                Ok(())\n            } else {\n                Err(format!(\"{login} is not this machine's owner in Tailscale\"))\n            }\n        }\n        None if local => Ok(()),\n        None => Err(\"phone access answers through tailscale serve, to this machine's owner\".into()),\n    }\n}\n", replace: "    if !named {\n        return Err(\"phone access answers only as this machine or its own tailnet name\".into());\n    }\n    // With the proxy's header, a request without it is refused from every\n    // peer, this machine included: `--web-local` doesn't open it.\n    if let (Some(name), Some(owner)) = (&proxy.identity_header, &proxy.owner) {\n        return match header(name).as_slice() {\n            [login] if login.trim().eq_ignore_ascii_case(owner.trim()) => Ok(()),\n            [login] => Err(format!(\"{} is not phone access's owner\", login.trim())),\n            _ => Err(\"phone access answers through your proxy, to its owner\".into()),\n        };\n    }\n    match header(\"tailscale-user-login\").as_slice() {\n        [login] => {\n            let owner = machine()?.owner;\n            if owner.is_empty() {\n                Err(\"this machine is tagged in Tailscale, so it has no owner to let in\".into())\n            } else if owner == *login {\n                Ok(())\n            } else {\n                Err(format!(\"{login} is not this machine's owner in Tailscale\"))\n            }\n        }\n        [] if local => Ok(()),\n        _ => Err(\"phone access answers through tailscale serve, to this machine's owner\".into()),\n    }\n}\n" },
      { find: "            .map(|(_, value)| value.as_str())\n    }\n\n    fn query(&self, name: &str) -> Option<&str> {\n        self.query.get(name).map(String::as_str)\n    }", replace: "            .map(|(_, value)| value.as_str())\n    }\n\n    fn header_values(&self, name: &str) -> Vec<&str> {\n        self.headers\n            .iter()\n            .filter(|(key, _)| key.eq_ignore_ascii_case(name))\n            .map(|(_, value)| value.as_str())\n            .collect()\n    }\n\n    fn query(&self, name: &str) -> Option<&str> {\n        self.query.get(name).map(String::as_str)\n    }" },
      { find: "    let admitted = admit(\n        peer.ip(),\n        request.header(\"host\"),\n        request.header(\"tailscale-user-login\"),\n        auth.local,\n        || auth.machine(),\n    )\n    // Only what changes something needs to come from its own pages: a GET", replace: "    let admitted = admit(\n        peer.ip(),\n        request.header(\"host\"),\n        |name| request.header_values(name),\n        auth.local,\n        &auth.proxy,\n        || auth.machine(),\n    )\n    // Only what changes something needs to come from its own pages: a GET" },
      { find: "        })\n    }\n\n    #[test]\n    fn only_this_machine_named_as_itself_or_its_own_tailnet_name_gets_in() {\n        let loopback: IpAddr = \"127.0.0.1\".parse().unwrap();", replace: "        })\n    }\n\n    /// `admit` for the tailscale-serve path: one login header value, no proxy.\n    fn admit_login(\n        peer: IpAddr,\n        host: Option<&str>,\n        login: Option<&str>,\n        local: bool,\n        machine: impl Fn() -> Result<Machine, String>,\n    ) -> Result<(), String> {\n        admit(\n            peer,\n            host,\n            |name| {\n                if name.eq_ignore_ascii_case(\"tailscale-user-login\") {\n                    login.into_iter().collect()\n                } else {\n                    Vec::new()\n                }\n            },\n            local,\n            &WebProxy::default(),\n            machine,\n        )\n    }\n\n    #[test]\n    fn only_this_machine_named_as_itself_or_its_own_tailnet_name_gets_in() {\n        let loopback: IpAddr = \"127.0.0.1\".parse().unwrap();" },
      { find: "        let local = Some(\"127.0.0.1:47472\");\n        // The owner through tailscale serve.\n        assert!(\n            admit(\n                loopback,\n                Some(\"Box.Tail1.ts.net\"),\n                Some(\"me@example.com\"),", replace: "        let local = Some(\"127.0.0.1:47472\");\n        // The owner through tailscale serve.\n        assert!(\n            admit_login(\n                loopback,\n                Some(\"Box.Tail1.ts.net\"),\n                Some(\"me@example.com\")," },
      { find: "            .is_ok()\n        );\n        assert!(\n            admit(\n                \"::1\".parse().unwrap(),\n                Some(\"[::1]:47472\"),\n                Some(\"me@example.com\"),", replace: "            .is_ok()\n        );\n        assert!(\n            admit_login(\n                \"::1\".parse().unwrap(),\n                Some(\"[::1]:47472\"),\n                Some(\"me@example.com\")," },
      { find: "        );\n        // Another machine of the tailnet is not this one.\n        assert_eq!(\n            admit(\n                loopback,\n                Some(\"other.tail1.ts.net\"),\n                Some(\"me@example.com\"),", replace: "        );\n        // Another machine of the tailnet is not this one.\n        assert_eq!(\n            admit_login(\n                loopback,\n                Some(\"other.tail1.ts.net\"),\n                Some(\"me@example.com\")," },
      { find: "        );\n        // Someone else, or nobody without --web-local.\n        assert_eq!(\n            admit(loopback, local, Some(\"you@example.com\"), true, owner),\n            Err(\"you@example.com is not this machine's owner in Tailscale\".into())\n        );\n        assert!(admit(loopback, local, None, false, owner).is_err());\n        assert!(admit(loopback, Some(\"localhost:47472\"), None, true, owner).is_ok());\n        // Not from this machine, or a page renamed to loopback.\n        assert!(admit(\"100.64.0.2\".parse().unwrap(), local, None, true, owner).is_err());\n        assert!(admit(loopback, Some(\"evil.example:47472\"), None, true, owner).is_err());\n        assert!(admit(loopback, None, None, true, owner).is_err());\n        // Tailscale can't say who owns the machine, or it is tagged: nobody.\n        let unknown = || Err(\"tailscale is not running\".to_string());\n        assert!(admit(loopback, local, Some(\"me@example.com\"), false, unknown).is_err());\n        assert!(admit(loopback, Some(\"box.tail1.ts.net\"), None, true, unknown).is_err());\n        let tagged = || machine(\"\");\n        assert!(admit(loopback, local, Some(\"\"), false, tagged).is_err());\n    }\n\n    #[test]\n    fn what_tailscale_says_of_this_machine_is_read_again_after_five_minutes() {\n        let auth = Auth {\n            local: false,\n            prefix: String::new(),\n            machine: Mutex::default(),\n            push: None,", replace: "        );\n        // Someone else, or nobody without --web-local.\n        assert_eq!(\n            admit_login(loopback, local, Some(\"you@example.com\"), true, owner),\n            Err(\"you@example.com is not this machine's owner in Tailscale\".into())\n        );\n        assert!(admit_login(loopback, local, None, false, owner).is_err());\n        assert!(admit_login(loopback, Some(\"localhost:47472\"), None, true, owner).is_ok());\n        // Not from this machine, or a page renamed to loopback.\n        assert!(admit_login(\"100.64.0.2\".parse().unwrap(), local, None, true, owner).is_err());\n        assert!(admit_login(loopback, Some(\"evil.example:47472\"), None, true, owner).is_err());\n        assert!(admit_login(loopback, None, None, true, owner).is_err());\n        // Tailscale can't say who owns the machine, or it is tagged: nobody.\n        let unknown = || Err(\"tailscale is not running\".to_string());\n        assert!(admit_login(loopback, local, Some(\"me@example.com\"), false, unknown).is_err());\n        assert!(admit_login(loopback, Some(\"box.tail1.ts.net\"), None, true, unknown).is_err());\n        let tagged = || machine(\"\");\n        assert!(admit_login(loopback, local, Some(\"\"), false, tagged).is_err());\n    }\n\n    /// A proxy config like the one Cloudflare Access needs: an identity\n    /// header, the owner's login, and the public host name.\n    fn cloudflare_proxy() -> WebProxy {\n        WebProxy {\n            identity_header: Some(\"Cf-Access-Authenticated-User-Email\".into()),\n            owner: Some(\"me@example.com\".into()),\n            host: Some(\"shell.example.com\".into()),\n        }\n    }\n\n    fn admit_proxy(\n        host: Option<&str>,\n        headers: &[(&str, &str)],\n        local: bool,\n        proxy: &WebProxy,\n    ) -> Result<(), String> {\n        admit(\n            \"127.0.0.1\".parse().unwrap(),\n            host,\n            |name| {\n                headers\n                    .iter()\n                    .filter(|(key, _)| key.eq_ignore_ascii_case(name))\n                    .map(|(_, value)| *value)\n                    .collect()\n            },\n            local,\n            proxy,\n            || machine(\"me@example.com\"),\n        )\n    }\n\n    #[test]\n    fn a_proxy_identity_header_and_public_host_are_admitted() {\n        let proxy = cloudflare_proxy();\n        let header = \"Cf-Access-Authenticated-User-Email\";\n        // The owner behind the proxy, on the proxy's public host.\n        assert!(admit_proxy(Some(\"shell.example.com\"), &[(header, \"me@example.com\")], false, &proxy).is_ok());\n        // A header naming someone else is refused.\n        assert_eq!(\n            admit_proxy(Some(\"shell.example.com\"), &[(header, \"you@example.com\")], false, &proxy),\n            Err(\"you@example.com is not phone access's owner\".into())\n        );\n        // No header, or the header twice, names nobody.\n        assert!(admit_proxy(Some(\"shell.example.com\"), &[], true, &proxy).is_err());\n        assert!(admit_proxy(Some(\"shell.example.com\"), &[(header, \"me@example.com\"), (header, \"me@example.com\")], false, &proxy).is_err());\n        // The public host is accepted, another one is not.\n        assert!(admit_proxy(Some(\"evil.example.com\"), &[(header, \"me@example.com\")], false, &proxy).is_err());\n    }\n\n    #[test]\n    fn proxy_settings_round_trip_and_reject_bad_values() {\n        let proxy = cloudflare_proxy();\n        assert_eq!(WebProxy::from_json(&proxy.to_json()).unwrap(), proxy);\n        // An identity header needs the owner, and the reverse.\n        let only_header = WebProxy { identity_header: Some(\"X-Auth\".into()), ..Default::default() };\n        assert!(only_header.validate().is_err());\n        let only_owner = WebProxy { owner: Some(\"me@example.com\".into()), ..Default::default() };\n        assert!(only_owner.validate().is_err());\n        // A header must be a header name; a host must be a host name.\n        for bad in [\"X Auth\", \"X:Auth\", \"\"] {\n            assert!(WebProxy { identity_header: Some(bad.into()), owner: Some(\"me@x\".into()), ..Default::default() }.validate().is_err(), \"{bad}\");\n        }\n        for bad in [\"https://x.com\", \"x.com/path\", \"a b\", \"\"] {\n            assert!(WebProxy { host: Some(bad.into()), ..Default::default() }.validate().is_err(), \"{bad}\");\n        }\n        // Settings are still saved as tailscale serve when the object is empty.\n        assert_eq!(WebProxy::from_json(&json!({})).unwrap(), WebProxy::default());\n        assert_eq!(WebProxy::from_json(&json!({\"identityHeader\": null, \"owner\": null, \"host\": null})).unwrap(), WebProxy::default());\n    }\n\n    #[test]\n    fn what_tailscale_says_of_this_machine_is_read_again_after_five_minutes() {\n        let auth = Auth {\n            local: false,\n            proxy: WebProxy::default(),\n            prefix: String::new(),\n            machine: Mutex::default(),\n            push: None," },
    ],
  },
  {
    file: "crates/core/src/transcript.rs",
    what: "Remember when each message was sent and how fast each answer streamed",
    edits: [
      {
        find: `use serde_json::Value;

pub mod steps;`,
        replace: `use std::collections::HashMap;
use std::time::Instant;

use serde_json::Value;

pub mod steps;

/// How a finished answer performed: wall time and output speed.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct AnswerStats {
    pub duration_ms: u64,
    pub tok_per_sec: f64,
}`,
      },
      {
        find: `pub struct Transcript {
    pub items: Vec<Item>,
    /// Index into \`items\` of the assistant message being streamed.
    streaming: Option<usize>,
    pub running: bool,
    pub last_usage: Option<Usage>,`,
        replace: `pub struct Transcript {
    pub items: Vec<Item>,
    /// Index into \`items\` of the assistant message being streamed.
    streaming: Option<usize>,
    pub running: bool,
    pub last_usage: Option<Usage>,
    /// When each user message was sent (Unix ms), by item index.
    pub user_times: HashMap<usize, u64>,
    /// How each finished answer performed, by item index.
    pub answer_stats: HashMap<usize, AnswerStats>,
    /// When the answer being streamed started.
    stream_started: Option<Instant>,`,
      },
      {
        find: `            last_usage: None,
            dirty: Some(Dirty {`,
        replace: `            last_usage: None,
            user_times: HashMap::new(),
            answer_stats: HashMap::new(),
            stream_started: None,
            dirty: Some(Dirty {`,
      },
      {
        find: `    pub fn streaming_item(&self) -> Option<usize> {
        self.streaming
    }`,
        replace: `    pub fn streaming_item(&self) -> Option<usize> {
        self.streaming
    }

    /// When user message \`ix\` was sent, in Unix milliseconds.
    pub fn user_time(&self, ix: usize) -> Option<u64> {
        self.user_times.get(&ix).copied()
    }

    /// How answer \`ix\` performed once it finished.
    pub fn answer_stats(&self, ix: usize) -> Option<AnswerStats> {
        self.answer_stats.get(&ix).copied()
    }`,
      },
      {
        find: `    pub fn replace_history(&mut self, old_len: usize, mut history: Transcript) {
        let start = old_len.min(self.items.len());
        self.streaming = self
            .streaming
            .and_then(|ix| ix.checked_sub(start))
            .map(|ix| history.items.len() + ix);
        history.items.extend(self.items.drain(start..));
        self.items = history.items;
        self.dirty = Some(Dirty {
            from: 0,
            reset: true,
        });
    }`,
        replace: `    pub fn replace_history(&mut self, old_len: usize, mut history: Transcript) {
        let start = old_len.min(self.items.len());
        self.streaming = self
            .streaming
            .and_then(|ix| ix.checked_sub(start))
            .map(|ix| history.items.len() + ix);
        let offset = history.items.len();
        let moved_times: Vec<(usize, u64)> = self
            .user_times
            .iter()
            .filter(|(ix, _)| **ix >= start)
            .map(|(ix, at)| (offset + (ix - start), *at))
            .collect();
        let moved_stats: Vec<(usize, AnswerStats)> = self
            .answer_stats
            .iter()
            .filter(|(ix, _)| **ix >= start)
            .map(|(ix, stats)| (offset + (ix - start), *stats))
            .collect();
        history.items.extend(self.items.drain(start..));
        self.items = history.items;
        self.user_times = history.user_times;
        self.user_times.extend(moved_times);
        self.answer_stats = history.answer_stats;
        self.answer_stats.extend(moved_stats);
        self.stream_started = None;
        self.dirty = Some(Dirty {
            from: 0,
            reset: true,
        });
    }`,
      },
      {
        find: `    pub fn load_window(&mut self, messages: &[Value], paged: bool) {
        self.items.clear();
        self.streaming = None;`,
        replace: `    pub fn load_window(&mut self, messages: &[Value], paged: bool) {
        self.items.clear();
        self.streaming = None;
        self.user_times.clear();
        self.answer_stats.clear();
        self.stream_started = None;`,
      },
      {
        find: `                if images.is_empty() && is_agent_wake(&text) {
                    return;
                }
                self.push(Item::User { text, images });`,
        replace: `                if images.is_empty() && is_agent_wake(&text) {
                    return;
                }
                let at = message["timestamp"].as_u64().unwrap_or_else(|| {
                    std::time::SystemTime::now()
                        .duration_since(std::time::UNIX_EPOCH)
                        .map_or(0, |d| d.as_millis() as u64)
                });
                let index = self.items.len();
                self.user_times.insert(index, at);
                self.push(Item::User { text, images });`,
      },
      {
        find: `                self.streaming = Some(self.items.len() - 1);
            }
            _ => {}`,
        replace: `                self.streaming = Some(self.items.len() - 1);
                self.stream_started = Some(Instant::now());
            }
            _ => {}`,
      },
      {
        find: `        if let Some(usage) = parse_usage(&message["usage"]) {
            self.last_usage = Some(usage);
        }
    }

    fn push_custom`,
        replace: `        if let Some(usage) = parse_usage(&message["usage"]) {
            self.last_usage = Some(usage);
        }
        if let Some(started) = self.stream_started.take() {
            let elapsed = started.elapsed();
            if elapsed.as_millis() >= 50 {
                let output = parse_usage(&message["usage"]).map_or(0, |u| u.output);
                let secs = elapsed.as_secs_f64();
                self.answer_stats.insert(
                    index,
                    AnswerStats {
                        duration_ms: elapsed.as_millis() as u64,
                        tok_per_sec: if secs > 0.0 { output as f64 / secs } else { 0.0 },
                    },
                );
            }
        }
    }

    fn push_custom`,
      },
      {
        find: `    fn close_stream(&mut self) {
        if let Some(index) = self.streaming.take()`,
        replace: `    fn close_stream(&mut self) {
        self.stream_started = None;
        if let Some(index) = self.streaming.take()`,
      },
    ],
  },
  {
    file: "crates/app/src/features/usage/mod.rs",
    what: "Share the local UTC offset helper with the session view",
    edits: [
      {
        find: "mod stats;",
        replace: "pub(crate) mod stats;",
      },
    ],
  },
  {
    file: "crates/app/Cargo.toml",
    what: "Read the Windows time zone for local message times",
    edits: [
      {
        find: `    "Win32_System_Threading",
    "Win32_System_Variant",`,
        replace: `    "Win32_System_Threading",
    "Win32_System_Time",
    "Win32_System_Variant",`,
      },
    ],
  },
  {
    file: "crates/app/src/features/usage/stats.rs",
    what: "Probe the local UTC offset on Windows",
    edits: [
      {
        find: `                return Some(if t[0] == b'-' { -secs } else { secs });
            }
        }
    }
    None
}`,
        replace: `                return Some(if t[0] == b'-' { -secs } else { secs });
            }
        }
    }
    #[cfg(windows)]
    {
        use windows::Win32::System::Time::{GetTimeZoneInformation, TIME_ZONE_INFORMATION};
        // SAFETY: the call fills a plain output struct of ours.
        unsafe {
            let mut zone = std::mem::zeroed::<TIME_ZONE_INFORMATION>();
            let id = GetTimeZoneInformation(&mut zone);
            if id != u32::MAX {
                let bias = zone.Bias
                    + if id == 2 {
                        zone.DaylightBias
                    } else {
                        zone.StandardBias
                    };
                return Some(-i64::from(bias) * 60);
            }
        }
    }
    None
}`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view.rs",
    what: "Show when a message was sent and how fast each answer ran",
    edits: [
      {
        find: `                v_flex()
                    .w_full()
                    .group("user")
                    .child(bubble)
                    .child(self.render_message_actions(ix, cx))
                    .into_any_element()`,
        replace: `                let sent = self.transcript.user_time(ix).map(local_hhmm);
                v_flex()
                    .w_full()
                    .group("user")
                    .child(bubble)
                    .when_some(sent, |this, sent| {
                        this.child(
                            div()
                                .w_full()
                                .pt(px(2.))
                                .text_right()
                                .text_size(rems(10. / 16.))
                                .text_color(ui::faint())
                                .child(sent),
                        )
                    })
                    .child(self.render_message_actions(ix, cx))
                    .into_any_element()`,
      },
      {
        find: `                if let Some(hint) = self.balance_hint(ix, cx) {
                    column = column.child(hint);
                }
                if !*streaming && has_text {`,
        replace: `                if let Some(hint) = self.balance_hint(ix, cx) {
                    column = column.child(hint);
                }
                if let Some(stats) = self.transcript.answer_stats(ix) {
                    column = column.child(
                        div()
                            .text_size(rems(10.5 / 16.))
                            .text_color(ui::faint())
                            .child(format!(
                                "{} · {:.1} tok/s",
                                ui::format_duration(stats.duration_ms),
                                stats.tok_per_sec
                            )),
                    );
                }
                if !*streaming && has_text {`,
      },
      {
        find: `fn clock(elapsed: Duration) -> String {
    let secs = elapsed.as_secs();
    if secs < 60 {
        format!("{secs}s")
    } else {
        format!("{}m {}s", secs / 60, secs % 60)
    }
}`,
        replace: `fn clock(elapsed: Duration) -> String {
    let secs = elapsed.as_secs();
    if secs < 60 {
        format!("{secs}s")
    } else {
        format!("{}m {}s", secs / 60, secs % 60)
    }
}

/// \`HH:MM\` in the computer's own time for a Unix-ms timestamp.
fn local_hhmm(ms: u64) -> String {
    let secs = (ms / 1000) as i64 + crate::features::usage::stats::local_offset_secs();
    let day = secs.rem_euclid(86_400);
    format!("{:02}:{:02}", day / 3_600, (day % 3_600) / 60)
}`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view/activity.rs",
    what: "Show a live token rate beside the turn clock",
    edits: [
      {
        find: `                this.when_some(since, |this, since| {
                    this.child(
                        div()
                            .font_family(ui::mono())
                            .text_size(ui::code_rems(11.))
                            .text_color(ui::muted())
                            .child(clock(since.elapsed())),
                    )
                    .child(ui::each_second())
                })`,
        replace: `                this.when_some(since, |this, since| {
                    let elapsed = since.elapsed();
                    let streamed: u64 = self
                        .transcript
                        .streaming_item()
                        .and_then(|ix| self.transcript.items.get(ix))
                        .map(|item| match item {
                            Item::Assistant { blocks, .. } => blocks
                                .iter()
                                .map(|block| match block {
                                    gentle_core::transcript::Block::Text(text)
                                    | gentle_core::transcript::Block::Thinking(text) => {
                                        text.chars().count() as u64
                                    }
                                    _ => 0,
                                })
                                .sum(),
                            _ => 0,
                        })
                        .unwrap_or(0);
                    let tokens = self
                        .transcript
                        .last_usage
                        .as_ref()
                        .map(|usage| usage.output)
                        .unwrap_or(0)
                        .max(streamed / 4);
                    let rate = (tokens > 0 && elapsed.as_secs_f64() > 0.5)
                        .then(|| tokens as f64 / elapsed.as_secs_f64());
                    this.child(
                        div()
                            .font_family(ui::mono())
                            .text_size(ui::code_rems(11.))
                            .text_color(ui::muted())
                            .child(clock(elapsed)),
                    )
                    .when_some(rate, |this, rate| {
                        this.child(
                            div()
                                .font_family(ui::mono())
                                .text_size(ui::code_rems(11.))
                                .text_color(ui::muted())
                                .child(format!("{rate:.1} tok/s")),
                        )
                    })
                    .child(ui::each_second())
                })`,
      },
    ],
  },
  {
    file: "crates/pi-rpc/src/remote/relay.rs",
    what: "Send the phone access proxy settings to the server",
    edits: [
      {
        find: `pub fn web(enabled: Option<bool>) -> Value {
    match enabled {
        Some(enabled) => json!({"type": "web", "enabled": enabled}),
        None => json!({"type": "web"}),
    }
}`,
        replace: `pub fn web(enabled: Option<bool>) -> Value {
    match enabled {
        Some(enabled) => json!({"type": "web", "enabled": enabled}),
        None => json!({"type": "web"}),
    }
}

/// \`web\` with the reverse proxy's host settings alongside.
pub fn web_proxy(enabled: Option<bool>, proxy: Value) -> Value {
    let mut message = json!({"type": "web"});
    if let Some(enabled) = enabled {
        message["enabled"] = json!(enabled);
    }
    message["proxy"] = proxy;
    message
}`,
      },
    ],
  },
  {
    file: "crates/server/src/web.rs",
    what: "Admit a quick tunnel's public host on the secret path prefix",
    edits: [
      {
        find: `    // With the proxy's header, a request without it is refused from every
    // peer, this machine included: \`--web-local\` doesn't open it.
    if let (Some(name), Some(owner)) = (&proxy.identity_header, &proxy.owner) {`,
        replace: `    // A public host set without an identity header (a quick Cloudflare
    // tunnel): the secret path prefix is the bearer token.
    if proxy.identity_header.is_none()
        && proxy.host.as_deref().is_some_and(|own| own == name.as_str())
    {
        return Ok(());
    }
    // With the proxy's header, a request without it is refused from every
    // peer, this machine included: \`--web-local\` doesn't open it.
    if let (Some(name), Some(owner)) = (&proxy.identity_header, &proxy.owner) {`,
      },
    ],
  },
  {
    file: "crates/app/src/features/remote/mod.rs",
    what: "Run a Cloudflare Tunnel beside this machine's phone access",
    edits: [
      {
        find: `pub fn init(cx: &mut App) {
    load(
        themes::store_path(),
        data_dir::app().map(|dir| dir.join("remote")),
        true,
        cx,
    );
}`,
        replace: `pub fn init(cx: &mut App) {
    load(
        themes::store_path(),
        data_dir::app().map(|dir| dir.join("remote")),
        true,
        cx,
    );
    cloudflare::init(cx);
}`,
      },
      {
        find: `pub fn set_web(on: bool, cx: &mut App) {
    let _ = machines::tell_this_machine(&wire::web(Some(on)), cx);
}`,
        replace: `pub fn set_web(on: bool, cx: &mut App) {
    let _ = machines::tell_this_machine(&wire::web(Some(on)), cx);
}

/// Phone access behind the owner's own reverse proxy (Cloudflare Tunnel):
/// the server admits requests naming \`proxy\`'s public host.
pub fn set_web_proxy(enabled: Option<bool>, proxy: Value, cx: &mut App) {
    let _ = machines::tell_this_machine(&wire::web_proxy(enabled, proxy), cx);
}`,
      },
      {
        find: `    if let Err(error) = machines::tell_this_machine(&wire::revoke(key), cx) {
        cx.global_mut::<Remote>().devices_error = Some(error);
    }
    cx.refresh_windows();
}`,
        replace: `    if let Err(error) = machines::tell_this_machine(&wire::revoke(key), cx) {
        cx.global_mut::<Remote>().devices_error = Some(error);
    }
    cx.refresh_windows();
}

/// Cloudflare Tunnel for phone access: the switch is saved in the app's
/// settings and the tunnel starts with the app while it is on. A token and
/// public hostname run a named tunnel on the owner's own domain; without
/// them a free quick tunnel on a random trycloudflare.com address runs.
pub mod cloudflare {
    use std::path::PathBuf;
    use std::process::{Child, Command, Stdio};
    use std::sync::{Arc, Mutex};

    use gpui_kit::{App, BorrowAppContext as _, Global, Task};
    use serde_json::json;

    use crate::shared::{data_dir, themes};

    const KEY: &str = "cloudflareTunnel";

    #[derive(Clone, Debug, Default)]
    pub struct Settings {
        pub enabled: bool,
        pub hostname: String,
        pub token: String,
    }

    #[derive(Clone, Debug, Default, PartialEq, Eq)]
    pub enum Status {
        #[default]
        Off,
        Missing,
        Installing,
        Starting,
        Running(String),
        Exited,
        Failed(String),
    }

    pub struct Cloudflare {
        pub settings: Settings,
        pub status: Status,
        store: Option<PathBuf>,
        child: Arc<Mutex<Option<Child>>>,
        task: Option<Task<()>>,
    }
    impl Global for Cloudflare {}

    pub fn get(cx: &App) -> Option<&Cloudflare> {
        cx.try_global::<Cloudflare>()
    }

    pub fn init(cx: &mut App) {
        let store = themes::store_path();
        let saved = store.as_deref().and_then(|path| themes::read_key(path, KEY));
        let settings = Settings {
            enabled: saved
                .as_ref()
                .and_then(|v| v["enabled"].as_bool())
                .unwrap_or(false),
            hostname: saved
                .as_ref()
                .and_then(|v| v["hostname"].as_str())
                .unwrap_or_default()
                .to_string(),
            token: saved
                .as_ref()
                .and_then(|v| v["token"].as_str())
                .unwrap_or_default()
                .to_string(),
        };
        let enabled = settings.enabled;
        cx.set_global(Cloudflare {
            settings,
            status: Status::Off,
            store,
            child: Arc::new(Mutex::new(None)),
            task: None,
        });
        if enabled {
            start(cx);
        }
    }

    fn set_status(status: Status, cx: &mut App) {
        if cx.has_global::<Cloudflare>() {
            cx.update_global::<Cloudflare, _>(|state, _| state.status = status);
            cx.refresh_windows();
        }
    }

    fn save(cx: &App) {
        if let Some(state) = get(cx)
            && let Some(path) = &state.store
        {
            let value = json!({
                "enabled": state.settings.enabled,
                "hostname": state.settings.hostname,
                "token": state.settings.token,
            });
            if let Err(error) = themes::write_key(path, KEY, value) {
                eprintln!("could not save the Cloudflare Tunnel setting: {error}");
            }
        }
    }

    pub fn set_enabled(on: bool, cx: &mut App) {
        if !cx.has_global::<Cloudflare>() {
            return;
        }
        cx.update_global::<Cloudflare, _>(|state, _| state.settings.enabled = on);
        save(cx);
        if on {
            start(cx);
        } else {
            stop(cx);
        }
        cx.refresh_windows();
    }

    pub fn set_fields(hostname: String, token: String, cx: &mut App) {
        if !cx.has_global::<Cloudflare>() {
            return;
        }
        let changed = get(cx)
            .is_some_and(|state| state.settings.hostname != hostname || state.settings.token != token);
        if !changed {
            return;
        }
        cx.update_global::<Cloudflare, _>(|state, _| {
            state.settings.hostname = hostname;
            state.settings.token = token;
        });
        save(cx);
        if get(cx).is_some_and(|state| state.settings.enabled) {
            stop_process(cx);
            start(cx);
        }
        cx.refresh_windows();
    }

    fn binary() -> Option<PathBuf> {
        let name = if cfg!(windows) { "cloudflared.exe" } else { "cloudflared" };
        if let Some(dir) = data_dir::app() {
            let path = dir.join("cloudflared").join(name);
            if path.is_file() {
                return Some(path);
            }
        }
        pi_rpc::find_program("cloudflared")
    }

    pub fn install(cx: &mut App) {
        if get(cx).is_none() || get(cx).is_some_and(|state| state.status == Status::Installing) {
            return;
        }
        set_status(Status::Installing, cx);
        let Some(dir) = data_dir::app().map(|dir| dir.join("cloudflared")) else {
            set_status(Status::Failed("no data folder".into()), cx);
            return;
        };
        let name = if cfg!(windows) { "cloudflared.exe" } else { "cloudflared" };
        let url = if cfg!(windows) {
            "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
        } else if cfg!(target_os = "macos") {
            "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-amd64.tgz"
        } else {
            "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64"
        };
        let path = dir.join(name);
        let task = cx.spawn(async move |cx| {
            let result = cx
                .background_executor()
                .spawn(async move {
                    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
                    let agent: ureq::Agent = crate::shared::http::config()
                        .timeout_global(Some(std::time::Duration::from_secs(300)))
                        .build()
                        .into();
                    let mut response = agent.get(url).call().map_err(|e| e.to_string())?;
                    let bytes = response.body_mut().with_config().limit(300 * 1024 * 1024).read_to_vec().map_err(|e| e.to_string())?;
                    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
                    #[cfg(unix)]
                    {
                        use std::os::unix::fs::PermissionsExt as _;
                        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755));
                    }
                    Ok::<(), String>(())
                })
                .await;
            cx.update(|cx| match result {
                Ok(()) => {
                    set_status(Status::Off, cx);
                    if get(cx).is_some_and(|state| state.settings.enabled) {
                        start(cx);
                    }
                }
                Err(error) => set_status(Status::Failed(error), cx),
            });
        });
        cx.update_global::<Cloudflare, _>(|state, _| state.task = Some(task));
    }

    pub fn start(cx: &mut App) {
        if !cx.has_global::<Cloudflare>() {
            return;
        }
        stop_process(cx);
        let Some(program) = binary() else {
            set_status(Status::Missing, cx);
            return;
        };
        let settings = get(cx).map(|state| state.settings.clone()).unwrap_or_default();
        let port = crate::features::remote::get(cx)
            .and_then(|remote| remote.web().map(|web| web.port))
            .unwrap_or(47472);
        let mut command = Command::new(&program);
        if settings.token.trim().is_empty() {
            command.args(["tunnel", "--url", &format!("http://127.0.0.1:{port}"), "--no-autoupdate"]);
        } else {
            command.args(["tunnel", "run"]).env("TUNNEL_TOKEN", settings.token.trim());
        }
        command
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt as _;
            command.creation_flags(0x0800_0000);
        }
        let mut child = match command.spawn() {
            Ok(child) => child,
            Err(error) => {
                set_status(Status::Failed(error.to_string()), cx);
                return;
            }
        };
        let stderr = child.stderr.take();
        cx.update_global::<Cloudflare, _>(|state, _| {
            *state.child.lock().unwrap() = Some(child);
            state.status = Status::Starting;
        });
        cx.refresh_windows();
        if !settings.token.trim().is_empty() && !settings.hostname.trim().is_empty() {
            on_host(settings.hostname.trim().to_ascii_lowercase(), cx);
        }
        let (tx, rx) = async_channel::unbounded::<String>();
        if let Some(stderr) = stderr {
            std::thread::spawn(move || {
                use std::io::{BufRead as _, BufReader};
                let reader = BufReader::new(stderr);
                for line in reader.lines().map_while(Result::ok) {
                    let _ = tx.send_blocking(line);
                }
            });
        }
        let task = cx.spawn(async move |cx| {
            while let Ok(line) = rx.recv().await {
                if settings.token.trim().is_empty() && let Some(host) = cloudflare_host(&line) {
                    cx.update(|cx| on_host(host, cx));
                }
            }
            cx.update(|cx| set_status(Status::Exited, cx));
        });
        cx.update_global::<Cloudflare, _>(|state, _| state.task = Some(task));
    }

    fn cloudflare_host(line: &str) -> Option<String> {
        for word in line.split_whitespace() {
            if let Some(rest) = word.strip_prefix("https://") {
                let host = rest
                    .trim_end_matches(|c: char| !c.is_ascii_alphanumeric() && c != '.' && c != '-');
                if host.ends_with(".trycloudflare.com") {
                    return Some(host.to_string());
                }
            }
        }
        None
    }

    fn on_host(host: String, cx: &mut App) {
        // Starting the connector is not consent to enable the phone server.
        set_status(Status::Running(host), cx);
    }

    pub fn activate(cx: &mut App) {
        let Some(Status::Running(host)) = get(cx).map(|s| s.status.clone()) else { return };
        let Some(web) = super::get(cx).and_then(|remote| remote.web()) else { return };
        if !web.proxy["identityHeader"].is_null() || !web.proxy["owner"].is_null() { return; }
        super::set_web_proxy(Some(true), json!({"host":host}), cx);
    }

    // Derive this on each hosting response, never cache the bearer URL.
    pub fn public_url(cx: &App) -> Option<String> {
        let Status::Running(host) = &get(cx)?.status else { return None };
        let web = super::get(cx)?.web()?;
        let prefix = &web.prefix;
        (web.on && web.error.is_none() && web.proxy["host"].as_str() == Some(host.as_str())
            && prefix.len() == 64 && prefix.bytes().all(|b| b.is_ascii_hexdigit()))
            .then(|| format!("https://{host}/{prefix}/"))
    }

    pub fn stop(cx: &mut App) {
        if !cx.has_global::<Cloudflare>() {
            return;
        }
        stop_process(cx);
        cx.update_global::<Cloudflare, _>(|state, _| {
            state.status = Status::Off;
        });
        crate::features::remote::set_web_proxy(
            Some(false),
            json!({"identityHeader": null, "owner": null, "host": null}),
            cx,
        );
        cx.refresh_windows();
    }

    fn stop_process(cx: &mut App) {
        if !cx.has_global::<Cloudflare>() {
            return;
        }
        cx.update_global::<Cloudflare, _>(|state, _| {
            state.task = None;
            if let Some(mut child) = state.child.lock().unwrap().take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        });
    }
}`,
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/remote.rs",
    what: "Show a Cloudflare Tunnel card on the Remote access page",
    edits: [
      {
        find: `    /// ntfy's URL as the server last said it: a new one fills \`ntfy_url\`.
    seen_ntfy_url: Option<String>,
    _inputs: Vec<Subscription>,`,
        replace: `    /// ntfy's URL as the server last said it: a new one fills \`ntfy_url\`.
    seen_ntfy_url: Option<String>,
    /// Cloudflare Tunnel's own public hostname and tunnel token, as typed.
    cloudflare_hostname: Entity<InputState>,
    cloudflare_token: Entity<InputState>,
    _inputs: Vec<Subscription>,`,
      },
      {
        find: `        for input in [&ntfy_url, &ntfy_token] {
            subscriptions.push(cx.subscribe_in(
                input,
                window,
                |this, _, event: &InputEvent, window, cx| {
                    if matches!(event, InputEvent::PressEnter { .. } | InputEvent::Blur) {
                        this.apply_ntfy(false, window, cx);
                    }
                },
            ));
        }`,
        replace: `        for input in [&ntfy_url, &ntfy_token] {
            subscriptions.push(cx.subscribe_in(
                input,
                window,
                |this, _, event: &InputEvent, window, cx| {
                    if matches!(event, InputEvent::PressEnter { .. } | InputEvent::Blur) {
                        this.apply_ntfy(false, window, cx);
                    }
                },
            ));
        }
        let cloudflare = remote::cloudflare::get(cx)
            .map(|state| state.settings.clone())
            .unwrap_or_default();
        let cloudflare_hostname = cx.new(|cx| {
            let mut state = InputState::new(window, cx).placeholder(language::text(
                cx,
                "settings.remote.cloudflare.hostname_placeholder",
            ));
            state.set_value(cloudflare.hostname.clone(), window, cx);
            state
        });
        let cloudflare_token = cx.new(|cx| {
            let mut state = InputState::new(window, cx).masked(true).placeholder(language::text(
                cx,
                "settings.remote.cloudflare.token_placeholder",
            ));
            state.set_value(cloudflare.token.clone(), window, cx);
            state
        });
        for input in [&cloudflare_hostname, &cloudflare_token] {
            subscriptions.push(cx.subscribe_in(
                input,
                window,
                |this, _, event: &InputEvent, _window, cx| {
                    if matches!(event, InputEvent::PressEnter { .. } | InputEvent::Blur) {
                        let hostname = this
                            .remote
                            .cloudflare_hostname
                            .read(cx)
                            .value()
                            .trim()
                            .to_string();
                        let token = this
                            .remote
                            .cloudflare_token
                            .read(cx)
                            .value()
                            .trim()
                            .to_string();
                        remote::cloudflare::set_fields(hostname, token, cx);
                    }
                },
            ));
        }
        subscriptions.push(cx.observe_global_in::<remote::cloudflare::Cloudflare>(
            window,
            |_, _, cx| cx.notify(),
        ));`,
      },
      {
        find: `            ntfy_url,
            ntfy_token,
            ntfy_refused: None,
            seen_ntfy_url: None,
            phone_checks: PhoneChecks::default(),`,
        replace: `            ntfy_url,
            ntfy_token,
            ntfy_refused: None,
            seen_ntfy_url: None,
            cloudflare_hostname,
            cloudflare_token,
            phone_checks: PhoneChecks::default(),`,
      },
      {
        find: `    /// A field over the page's width (in a row of its own, an input
    /// shrinks to nothing), its refusal under it.
    fn remote_field(&self, which: Field, cx: &App) -> Div {`,
        replace: `    /// Cloudflare Tunnel: the switch, how it stands, a one-click install
    /// of cloudflared when it is missing, the own-domain fields and, while
    /// the tunnel runs, the public link as a QR for the phone.
    pub(super) fn remote_cloudflare_section(&self, cx: &mut Context<Self>) -> Div {
        let Some(state) = remote::cloudflare::get(cx) else {
            return section(
                IconName::Cloud,
                language::text(cx, "settings.remote.cloudflare.section"),
            );
        };
        let enabled = state.settings.enabled;
        let status = state.status.clone();
        let public_url = remote::cloudflare::public_url(cx);
        let web = remote::get(cx).and_then(|remote| remote.web());
        let port = web.map_or(47472, |w| w.port);
        let can_activate = web.is_some_and(|w| w.proxy["identityHeader"].is_null() && w.proxy["owner"].is_null());
        let switch = cx.listener(|_, index: &usize, _, cx| {
            remote::cloudflare::set_enabled(*index == 1, cx);
            cx.notify();
        });
        let section = section(
            IconName::Cloud,
            language::text(cx, "settings.remote.cloudflare.section"),
        )
        .child(control(
            language::text(cx, "settings.remote.cloudflare.switch"),
            false,
            ui::segmented(
                "remote-cloudflare",
                language::text(cx, "settings.remote.cloudflare.section"),
                &[
                    language::text(cx, "settings.toggle.off"),
                    language::text(cx, "settings.toggle.on"),
                ],
                Some(usize::from(enabled)),
                switch,
            ),
        ));
        let section = match &status {
            remote::cloudflare::Status::Off => section,
            remote::cloudflare::Status::Missing => section.child(
                h_flex()
                    .gap_2()
                    .flex_wrap()
                    .items_center()
                    .child(
                        div()
                            .text_xs()
                            .text_color(ui::muted())
                            .child(language::text(cx, "settings.remote.cloudflare.missing")),
                    )
                    .child(
                        Button::new("remote-cloudflare-install")
                            .ghost()
                            .small()
                            .icon(Icon::new(IconName::ArrowDown))
                            .label(language::text(cx, "settings.remote.cloudflare.install"))
                            .on_click(|_, _, cx| remote::cloudflare::install(cx)),
                    ),
            ),
            remote::cloudflare::Status::Installing => section.child(status_line(
                IconName::ArrowDown,
                ui::muted(),
                language::text(cx, "settings.remote.cloudflare.installing"),
            )),
            remote::cloudflare::Status::Starting => section.child(status_line(
                IconName::Cloud,
                ui::muted(),
                language::text(cx, "settings.remote.cloudflare.starting"),
            )),
            remote::cloudflare::Status::Running(url) => section.child(status_line(
                IconName::CircleCheck,
                ui::success(),
                language::text(cx, "settings.remote.cloudflare.process").replace("{}", url),
            )),
            remote::cloudflare::Status::Exited => section.child(error_notice(
                language::text(cx, "settings.remote.cloudflare.exited"),
            )),
            remote::cloudflare::Status::Failed(error) => section.child(error_notice(
                language::text(cx, "settings.remote.cloudflare.failed").replace("{}", error),
            )),
        };
        let section = section
            .child(stacked(
                language::text(cx, "settings.remote.cloudflare.hostname"),
                None,
                field(
                    Input::new(&self.remote.cloudflare_hostname)
                        .appearance(false)
                        .small(),
                    false,
                ),
            ))
            .child(stacked(
                language::text(cx, "settings.remote.cloudflare.token"),
                None,
                field(
                    Input::new(&self.remote.cloudflare_token)
                        .appearance(false)
                        .small(),
                    false,
                ),
            ));
        let section = match public_url {
            Some(url) => {
                let copied = language::text(cx, "session.view.copied");
                let link = url.clone();
                section.child(
                    h_flex()
                        .gap_4()
                        .flex_wrap()
                        .items_start()
                        .children(
                            qr::Qr::new(&url)
                                .map(|code| qr::view(std::rc::Rc::new(code), rems(184. / 16.))),
                        )
                        .child(
                            v_flex()
                                .flex_1()
                                .min_w(rems(200. / 16.))
                                .gap_2()
                                .child(
                                    div()
                                        .text_xs()
                                        .text_color(ui::muted())
                                        .child(language::text(
                                            cx,
                                            "settings.remote.cloudflare.qr_hint",
                                        )),
                                )
                                .child(
                                    div()
                                        .p_2()
                                        .rounded_md()
                                        .bg(ui::well())
                                        .text_size(ui::code_rems(12.))
                                        .font_family(ui::mono())
                                        .text_color(ui::fg())
                                        .child(url),
                                )
                                .child(
                                    h_flex().child(
                                        Button::new("remote-cloudflare-copy")
                                            .ghost()
                                            .small()
                                            .icon(Icon::new(IconName::Copy))
                                            .label(language::text(
                                                cx,
                                                "settings.remote.cloudflare.copy",
                                            ))
                                            .on_click(move |_, window, cx| {
                                                cx.write_to_clipboard(ClipboardItem::new_string(
                                                    link.clone(),
                                                ));
                                                window.push_notification(
                                                    Notification::success(copied.clone()),
                                                    cx,
                                                );
                                            }),
                                    ),
                                ),
                        ),
                )
            }
            None if matches!(status, remote::cloudflare::Status::Running(_)) => section
                .child(div().text_xs().text_color(ui::muted()).child(
                    language::text(cx, "settings.remote.cloudflare.pending").replace("{}", &port.to_string())))
                .when(can_activate, |section| section.child(
                    Button::new("activate-cloudflare-phone").small()
                        .label(language::text(cx, "settings.remote.cloudflare.activate"))
                        .on_click(|_, _, cx| remote::cloudflare::activate(cx)))),
            None => section,
        };
        section.child(
            div()
                .pt_2()
                .text_xs()
                .text_color(ui::faint())
                .child(language::text(cx, "settings.remote.cloudflare.hint")),
        )
    }

    /// A field over the page's width (in a row of its own, an input
    /// shrinks to nothing), its refusal under it.
    fn remote_field(&self, which: Field, cx: &App) -> Div {`,
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/pages/remote_access.rs",
    what: "Place the Cloudflare Tunnel card under this machine's host card",
    edits: [
      {
        find: `        .child(view.remote_host_section(cx))
        .child(view.remote_pairing_section(cx))`,
        replace: `        .child(view.remote_host_section(cx))
        .child(view.remote_cloudflare_section(cx))
        .child(view.remote_pairing_section(cx))`,
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "Strings for the Cloudflare Tunnel card",
    edits: [
      {
        find: `  "settings.remote.tailnet.not_listening": "Not listening on the tailnet: {}",
  "settings.remote.web.switch": "Phone access",`,
        replace: `  "settings.remote.tailnet.not_listening": "Not listening on the tailnet: {}",
  "settings.remote.cloudflare.section": "Cloudflare Tunnel",
  "settings.remote.cloudflare.pending": "No link yet. Enable phone access on this host. For a named tunnel, point Cloudflare to http://127.0.0.1:{} and keep the public Host header. Keep the QR code private.",
  "settings.remote.cloudflare.activate": "Enable phone access for this tunnel",
  "settings.remote.cloudflare.process": "Tunnel process started for {} (public connection not verified)",
  "settings.remote.cloudflare.exited": "The tunnel process exited. Check the hostname and token.",
  "settings.remote.cloudflare.switch": "Tunnel",
  "settings.remote.cloudflare.hostname": "Public hostname",
  "settings.remote.cloudflare.hostname_placeholder": "shell.example.com",
  "settings.remote.cloudflare.token": "Tunnel token",
  "settings.remote.cloudflare.token_placeholder": "Paste the tunnel token",
  "settings.remote.cloudflare.install": "Install cloudflared",
  "settings.remote.cloudflare.missing": "cloudflared is not installed.",
  "settings.remote.cloudflare.installing": "Installing cloudflared…",
  "settings.remote.cloudflare.starting": "Starting the tunnel…",
  "settings.remote.cloudflare.running": "Listening at {}",
  "settings.remote.cloudflare.failed": "The tunnel could not start: {}",
  "settings.remote.cloudflare.qr_hint": "Scan on the phone to open Gentle Shell's web client.",
  "settings.remote.cloudflare.copy": "Copy link",
  "settings.remote.cloudflare.hint": "With a token and public hostname a named tunnel uses your own domain; without them a free random trycloudflare.com address is used. The tunnel starts with the app while it is on.",
  "settings.remote.web.switch": "Phone access",`,
      },
    ],
  },

  {
    file: "crates/core/src/transcript.rs",
    what: "Measure the streaming token rate over the last few seconds, not the whole turn",
    edits: [
      {
        find: `use std::collections::HashMap;
use std::time::Instant;`,
        replace: `use std::collections::HashMap;
use std::time::{Duration, Instant};`,
      },
      {
        find: `    /// When the answer being streamed started.
    stream_started: Option<Instant>,`,
        replace: `    /// When the answer being streamed started.
    stream_started: Option<Instant>,
    /// Recent (time, output tokens) samples of the answer being streamed.
    stream_samples: Vec<(Instant, u64)>,`,
      },
      {
        find: `            answer_stats: HashMap::new(),
            stream_started: None,`,
        replace: `            answer_stats: HashMap::new(),
            stream_started: None,
            stream_samples: Vec::new(),`,
      },
      {
        find: `    /// How answer \`ix\` performed once it finished.
    pub fn answer_stats(&self, ix: usize) -> Option<AnswerStats> {
        self.answer_stats.get(&ix).copied()
    }`,
        replace: `    /// How answer \`ix\` performed once it finished.
    pub fn answer_stats(&self, ix: usize) -> Option<AnswerStats> {
        self.answer_stats.get(&ix).copied()
    }

    /// Output speed over the last few seconds of the streaming answer.
    pub fn live_tok_per_sec(&self) -> Option<f64> {
        self.streaming?;
        let (last_at, last_tokens) = *self.stream_samples.last()?;
        if last_at.elapsed() > Duration::from_secs(3) {
            return None;
        }
        let (base_at, base_tokens) = self
            .stream_samples
            .iter()
            .find(|(at, _)| last_at.duration_since(*at) <= Duration::from_secs(3))
            .copied()
            .unwrap_or((last_at, 0));
        let secs = last_at.duration_since(base_at).as_secs_f64();
        if secs < 0.2 {
            return None;
        }
        Some(last_tokens.saturating_sub(base_tokens) as f64 / secs)
    }`,
      },
      {
        find: `                if let Some(usage) = parse_usage(&event["usage"]).filter(|u| u.output > 0) {
                    self.last_usage = Some(usage);
                }
                self.message_update(&event["assistantMessageEvent"]);
            }`,
        replace: `                let usage = parse_usage(&event["usage"]).filter(|u| u.output > 0);
                if let Some(usage) = usage {
                    self.last_usage = Some(usage);
                }
                self.message_update(&event["assistantMessageEvent"]);
                self.record_stream_sample(usage.map(|u| u.output));
            }`,
      },
      {
        find: `        self.answer_stats = history.answer_stats;
        self.answer_stats.extend(moved_stats);
        self.stream_started = None;`,
        replace: `        self.answer_stats = history.answer_stats;
        self.answer_stats.extend(moved_stats);
        self.stream_started = None;
        self.stream_samples.clear();`,
      },
      {
        find: `        self.user_times.clear();
        self.answer_stats.clear();
        self.stream_started = None;`,
        replace: `        self.user_times.clear();
        self.answer_stats.clear();
        self.stream_started = None;
        self.stream_samples.clear();`,
      },
      {
        find: `                self.streaming = Some(self.items.len() - 1);
                self.stream_started = Some(Instant::now());`,
        replace: `                self.streaming = Some(self.items.len() - 1);
                self.stream_started = Some(Instant::now());
                self.stream_samples.clear();`,
      },
      {
        find: `        if let Some(usage) = parse_usage(&message["usage"]) {
            self.last_usage = Some(usage);
        }
        if let Some(started) = self.stream_started.take() {`,
        replace: `        if let Some(usage) = parse_usage(&message["usage"]) {
            self.last_usage = Some(usage);
        }
        self.stream_samples.clear();
        if let Some(started) = self.stream_started.take() {`,
      },
      {
        find: `    fn close_stream(&mut self) {
        self.stream_started = None;`,
        replace: `    fn close_stream(&mut self) {
        self.stream_started = None;
        self.stream_samples.clear();`,
      },
      {
        find: `    fn push_custom(&mut self, message: &Value) {`,
        replace: `    fn record_stream_sample(&mut self, usage_output: Option<u64>) {
        let Some(ix) = self.streaming else {
            return;
        };
        let chars: usize = match self.items.get(ix) {
            Some(Item::Assistant { blocks, .. }) => blocks
                .iter()
                .map(|block| match block {
                    Block::Text(text) | Block::Thinking(text) => text.chars().count(),
                    Block::ToolCall => 0,
                })
                .sum(),
            _ => 0,
        };
        let tokens = usage_output.unwrap_or((chars / 4) as u64);
        let now = Instant::now();
        self.stream_samples.push((now, tokens));
        while self.stream_samples.len() > 64
            && self.stream_samples[0].0.elapsed() > Duration::from_secs(8)
        {
            self.stream_samples.remove(0);
        }
    }

    fn push_custom(&mut self, message: &Value) {`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view/activity.rs",
    what: "Show the live token rate with a separator, only while the answer streams",
    edits: [
      {
        find: `                this.when_some(since, |this, since| {
                    let elapsed = since.elapsed();
                    let streamed: u64 = self
                        .transcript
                        .streaming_item()
                        .and_then(|ix| self.transcript.items.get(ix))
                        .map(|item| match item {
                            Item::Assistant { blocks, .. } => blocks
                                .iter()
                                .map(|block| match block {
                                    gentle_core::transcript::Block::Text(text)
                                    | gentle_core::transcript::Block::Thinking(text) => {
                                        text.chars().count() as u64
                                    }
                                    _ => 0,
                                })
                                .sum(),
                            _ => 0,
                        })
                        .unwrap_or(0);
                    let tokens = self
                        .transcript
                        .last_usage
                        .as_ref()
                        .map(|usage| usage.output)
                        .unwrap_or(0)
                        .max(streamed / 4);
                    let rate = (tokens > 0 && elapsed.as_secs_f64() > 0.5)
                        .then(|| tokens as f64 / elapsed.as_secs_f64());
                    this.child(
                        div()
                            .font_family(ui::mono())
                            .text_size(ui::code_rems(11.))
                            .text_color(ui::muted())
                            .child(clock(elapsed)),
                    )
                    .when_some(rate, |this, rate| {
                        this.child(
                            div()
                                .font_family(ui::mono())
                                .text_size(ui::code_rems(11.))
                                .text_color(ui::muted())
                                .child(format!("{rate:.1} tok/s")),
                        )
                    })
                    .child(ui::each_second())
                })`,
        replace: `                this.when_some(since, |this, since| {
                    let elapsed = since.elapsed();
                    let rate = self.transcript.live_tok_per_sec();
                    this.child(
                        div()
                            .font_family(ui::mono())
                            .text_size(ui::code_rems(11.))
                            .text_color(ui::muted())
                            .child(clock(elapsed)),
                    )
                    .when_some(rate, |this, rate| {
                        this.child(div().h(rems(10. / 16.)).w(px(1.)).bg(ui::border_strong()))
                            .child(
                                div()
                                    .font_family(ui::mono())
                                    .text_size(ui::code_rems(11.))
                                    .text_color(ui::muted())
                                    .child(format!("{rate:.1} tok/s")),
                            )
                    })
                    .child(ui::each_second())
                })`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view.rs",
    what: "Show answer stats only under the final answer, and preview clicked pictures",
    edits: [
      {
        find: `                if let Some(stats) = self.transcript.answer_stats(ix) {`,
        replace: `                if has_text && let Some(stats) = self.transcript.answer_stats(ix) {`,
      },
      {
        find: `                let bubble =
                    user_bubble(ix, shown, images, open, toggle, skill, &self.bubble_images);`,
        replace: `                let view = cx.entity();
                let bubble = user_bubble_with(
                    ix,
                    shown,
                    images,
                    open,
                    toggle,
                    skill,
                    &self.bubble_images,
                    move |image, _, cx| {
                        view.update(cx, |this, cx| {
                            this.image_preview = Some(image);
                            cx.notify();
                        });
                    },
                );`,
      },
      {
        find: `                let bubble = user_bubble(
                    base,
                    shown,
                    pending.images.iter().cloned().map(Some).collect(),
                    open,
                    toggle,
                    skill,
                    &self.bubble_images,
                );`,
        replace: `                let view = cx.entity();
                let bubble = user_bubble_with(
                    base,
                    shown,
                    pending.images.iter().cloned().map(Some).collect(),
                    open,
                    toggle,
                    skill,
                    &self.bubble_images,
                    move |image, _, cx| {
                        view.update(cx, |this, cx| {
                            this.image_preview = Some(image);
                            cx.notify();
                        });
                    },
                );`,
      },
      {
        find: `fn user_bubble(
    ix: usize,
    shown: &BubbleText,
    images: Vec<Option<Arc<Image>>>,
    open: bool,
    toggle: Option<Stateful<Div>>,
    skill: Option<(bool, Stateful<Div>)>,
    embedded: &Arc<crate::features::files::EmbeddedImages>,
) -> Div {`,
        replace: `fn user_bubble(
    ix: usize,
    shown: &BubbleText,
    images: Vec<Option<Arc<Image>>>,
    open: bool,
    toggle: Option<Stateful<Div>>,
    skill: Option<(bool, Stateful<Div>)>,
    embedded: &Arc<crate::features::files::EmbeddedImages>,
) -> Div {
    user_bubble_with(ix, shown, images, open, toggle, skill, embedded, |_, _, _| {})
}

fn user_bubble_with(
    ix: usize,
    shown: &BubbleText,
    images: Vec<Option<Arc<Image>>>,
    open: bool,
    toggle: Option<Stateful<Div>>,
    skill: Option<(bool, Stateful<Div>)>,
    embedded: &Arc<crate::features::files::EmbeddedImages>,
    on_image: impl Fn(Arc<Image>, &mut Window, &mut App) + Clone + 'static,
) -> Div {`,
      },
      {
        find: `                        .children(images.into_iter().enumerate().map(|(n, image)| {
                            image_tile(image, rems(160. / 16.), rems(120. / 16.))
                                .debug_selector(move || format!("user-image-{ix}-{n}"))
                                .child(number_badge(n + 1))
                        }))`,
        replace: `                        .children(images.into_iter().enumerate().map(|(n, image)| {
                            let tile = image_tile(image.clone(), rems(160. / 16.), rems(120. / 16.))
                                .debug_selector(move || format!("user-image-{ix}-{n}"))
                                .child(number_badge(n + 1));
                            match image {
                                Some(shown) => {
                                    let on_image = on_image.clone();
                                    tile.id(("user-image-preview", ix * 16 + n))
                                        .cursor_pointer()
                                        .on_click(move |_, window, cx| {
                                            on_image(shown.clone(), window, cx)
                                        })
                                        .into_any_element()
                                }
                                None => tile.into_any_element(),
                            }
                        }))`,
      },
      {
        find: `                            match self.image_cache.get(image) {
                                Some(image) => div()
                                    .w_full()
                                    .rounded_lg()
                                    .overflow_hidden()
                                    .border_1()
                                    .border_color(ui::border_strong())
                                    .child(
                                        img(image)
                                            .w_full()
                                            .max_h(rems(360. / 16.))
                                            .object_fit(ObjectFit::Contain),
                                    ),
                                None => image_tile(None, rems(160. / 16.), rems(100. / 16.)),
                            }`,
        replace: `                            match self.image_cache.get(image) {
                                Some(image) => {
                                    let shown = image.clone();
                                    div().w_full().child(
                                        div()
                                            .id(("tool-image-preview", ix))
                                            .w_full()
                                            .rounded_lg()
                                            .overflow_hidden()
                                            .border_1()
                                            .border_color(ui::border_strong())
                                            .cursor_pointer()
                                            .on_click(cx.listener(move |this, _, _, cx| {
                                                this.image_preview = Some(shown.clone());
                                                cx.notify();
                                            }))
                                            .child(
                                                img(image)
                                                    .w_full()
                                                    .max_h(rems(360. / 16.))
                                                    .object_fit(ObjectFit::Contain),
                                            ),
                                    )
                                }
                                None => image_tile(None, rems(160. / 16.), rems(100. / 16.)),
                            }`,
      },
      {
        find: `            .children(self.render_link_menu())
    }
}`,
        replace: `            .children(self.render_link_menu())
            .children(self.render_image_preview(cx))
    }
}`,
      },
      {
        find: `    /// "Press ⌃C again to close" in the conversation's corner, above the
    /// composer, while a second Ctrl+C would close the pane; "Press Esc again
    /// to stop" there while a second Esc would stop the turn.
    fn render_close_hint(&self, cx: &App) -> Option<AnyElement> {`,
        replace: `    /// A picture the user clicked: shown whole over the tab until clicked
    /// again or Esc.
    fn render_image_preview(&self, cx: &mut Context<Self>) -> Option<AnyElement> {
        let image = self.image_preview.clone()?;
        Some(
            div()
                .id("image-preview")
                .absolute()
                .inset_0()
                .occlude()
                .flex()
                .items_center()
                .justify_center()
                .bg(ui::popover_bg().opacity(0.94))
                .cursor_pointer()
                .on_click(cx.listener(|this, _, _, cx| {
                    this.image_preview = None;
                    cx.notify();
                }))
                .child(
                    img(image)
                        .max_w(rems(1400. / 16.))
                        .max_h(rems(900. / 16.))
                        .object_fit(ObjectFit::Contain),
                )
                .into_any_element(),
        )
    }

    /// "Press ⌃C again to close" in the conversation's corner, above the
    /// composer, while a second Ctrl+C would close the pane; "Press Esc again
    /// to stop" there while a second Esc would stop the turn.
    fn render_close_hint(&self, cx: &App) -> Option<AnyElement> {`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view/composer.rs",
    what: "Open an attached image preview when its thumbnail is clicked",
    edits: [
      {
        find: `                image_tile(
                    Some(attachment.image.clone()),
                    rems(64. / 16.),
                    rems(64. / 16.),
                )
                .debug_selector(move || format!("composer-image-{ix}"))
                .child(number_badge(ix + 1))`,
        replace: `                image_tile(
                    Some(attachment.image.clone()),
                    rems(64. / 16.),
                    rems(64. / 16.),
                )
                .debug_selector(move || format!("composer-image-{ix}"))
                .id(("composer-image-preview", ix))
                .cursor_pointer()
                .on_click({
                    let image = attachment.image.clone();
                    cx.listener(move |this, _, _, cx| {
                        this.image_preview = Some(image.clone());
                        cx.notify();
                    })
                })
                .child(number_badge(ix + 1))`,
      },
      {
        find: `        .on_click(on_click)
        .child(Icon::new(IconName::X).xsmall().text_color(ui::fg()))`,
        replace: `        .on_click(move |event, window, cx| {
            cx.stop_propagation();
            on_click(event, window, cx);
        })
        .child(Icon::new(IconName::X).xsmall().text_color(ui::fg()))`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view/dialogs.rs",
    what: "Close the picture preview with Esc",
    edits: [
      {
        find: `        if !self.focus_handle.is_focused(window) {
            return;
        }
        let m = &event.keystroke.modifiers;`,
        replace: `        if event.keystroke.key == "escape" && self.image_preview.is_some() {
            self.image_preview = None;
            cx.stop_propagation();
            cx.notify();
            return;
        }
        if !self.focus_handle.is_focused(window) {
            return;
        }
        let m = &event.keystroke.modifiers;`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/mod.rs",
    what: "Hold the picture opened for preview on the session tab",
    edits: [
      {
        find: `    /// The conversation's Mermaid diagrams, drawn by the diagram renderer.
    diagrams: std::sync::Arc<crate::features::files::MermaidDiagrams>,`,
        replace: `    /// The conversation's Mermaid diagrams, drawn by the diagram renderer.
    diagrams: std::sync::Arc<crate::features::files::MermaidDiagrams>,
    /// A picture opened for a full view over the tab.
    image_preview: Option<std::sync::Arc<gpui_kit::Image>>,`,
      },
      {
        find: `            diagrams: Default::default(),
            bubble_images: Default::default(),`,
        replace: `            diagrams: Default::default(),
            image_preview: None,
            bubble_images: Default::default(),`,
      },
    ],
  },

  {
    file: "crates/server/src/hub.rs",
    what: "Expose this server's state folder to the phone access relay bridge",
    edits: [
      {
        find: `    /// Every machine, as \`/api/events\`' \`machines\` says them.
    pub fn machines(&self) -> Value {`,
        replace: `    /// Where this server keeps its state (its own endpoint included).
    pub fn paths(&self) -> &Paths {
        &self.paths
    }

    /// Every machine, as \`/api/events\`' \`machines\` says them.
    pub fn machines(&self) -> Value {`,
      },
    ],
  },
  {
    file: "crates/server/src/web.rs",
    what: "Serve the session relay over WebSocket on the phone access prefix for the mobile app",
    edits: [
      {
        find: `        ("GET", "/api/events") => {
            events(stream, hub, stop);
            return;
        }
        ("GET", "/api/session") => {`,
        replace: `        ("GET", "/api/events") => {
            events(stream, hub, stop);
            return;
        }
        ("GET", "/ws") => {
            match ws::handshake(&mut stream, &request) {
                Ok(()) => ws::bridge(stream, hub, stop),
                Err((status, why)) => {
                    let _ = reply(&mut stream, status, &json!({"error": why}));
                }
            }
            return;
        }
        ("GET", "/api/session") => {`,
      },
      {
        find: `#[cfg(test)]
mod tests {`,
        replace: `mod ws {
    //! The session relay over WebSocket: the mobile app, through a Cloudflare
    //! Tunnel (or any reverse proxy) on the phone access prefix, speaks the
    //! relay protocol in text frames. Each frame is bridged to this machine's
    //! own relay socket, so the phone has the access of a program here.

    use super::*;
    use base64::Engine as _;
    use std::net::Shutdown;

    const GUID: &str = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    const MAX_FRAME: usize = 48 * 1024 * 1024;

    /// Answer the opening handshake (RFC 6455); the caller then bridges.
    pub fn handshake(stream: &mut TcpStream, request: &Request) -> Result<(), (u16, String)> {
        let key = request
            .header("sec-websocket-key")
            .filter(|key| !key.trim().is_empty())
            .ok_or((400, "a websocket handshake needs Sec-WebSocket-Key".to_string()))?;
        if !request
            .header("upgrade")
            .unwrap_or_default()
            .trim()
            .eq_ignore_ascii_case("websocket")
        {
            return Err((400, "not a websocket upgrade".to_string()));
        }
        let mut input = key.trim().as_bytes().to_vec();
        input.extend_from_slice(GUID.as_bytes());
        let digest = ring::digest::digest(&ring::digest::SHA1_FOR_LEGACY_USE_ONLY, &input);
        let accept = base64::engine::general_purpose::STANDARD.encode(digest.as_ref());
        stream
            .write_all(
                format!(
                    "HTTP/1.1 101 Switching Protocols\\r\\nUpgrade: websocket\\r\\nConnection: Upgrade\\r\\nSec-WebSocket-Accept: {accept}\\r\\n\\r\\n"
                )
                .as_bytes(),
            )
            .map_err(|error| (500, error.to_string()))?;
        stream.flush().ok();
        Ok(())
    }

    /// One frame: \`(fin | opcode, payload)\`; \`None\` on end of stream or a
    /// frame past the bound.
    fn read_frame(stream: &mut TcpStream) -> Option<(u8, Vec<u8>)> {
        let mut head = [0u8; 2];
        stream.read_exact(&mut head).ok()?;
        let opcode = head[0] & 0x0f;
        let fin = head[0] & 0x80;
        let masked = head[1] & 0x80 != 0;
        let mut len = u64::from(head[1] & 0x7f);
        if len == 126 {
            let mut b = [0u8; 2];
            stream.read_exact(&mut b).ok()?;
            len = u64::from(u16::from_be_bytes(b));
        } else if len == 127 {
            let mut b = [0u8; 8];
            stream.read_exact(&mut b).ok()?;
            len = u64::from_be_bytes(b);
        }
        if len as usize > MAX_FRAME {
            return None;
        }
        let mask = if masked {
            let mut m = [0u8; 4];
            stream.read_exact(&mut m).ok()?;
            Some(m)
        } else {
            None
        };
        let mut payload = vec![0u8; len as usize];
        stream.read_exact(&mut payload).ok()?;
        if let Some(mask) = mask {
            for (i, byte) in payload.iter_mut().enumerate() {
                *byte ^= mask[i % 4];
            }
        }
        Some((fin | opcode, payload))
    }

    fn send_frame(stream: &mut TcpStream, opcode: u8, payload: &[u8]) -> std::io::Result<()> {
        let mut head = Vec::with_capacity(10);
        head.push(0x80 | opcode);
        let len = payload.len();
        if len < 126 {
            head.push(len as u8);
        } else if len <= 0xffff {
            head.push(126);
            head.extend_from_slice(&(len as u16).to_be_bytes());
        } else {
            head.push(127);
            head.extend_from_slice(&(len as u64).to_be_bytes());
        }
        stream.write_all(&head)?;
        stream.write_all(payload)?;
        stream.flush()
    }

    /// Bridge frames on \`stream\` to this machine's own relay socket.
    pub fn bridge(stream: TcpStream, hub: &Hub, stop: &AtomicBool) {
        let socket = match crate::local::connect(hub.paths()) {
            Ok(socket) => socket,
            Err(error) => {
                eprintln!("phone access: relay over websocket: {error}");
                return;
            }
        };
        let connection = match pi_rpc::remote::Connection::plain(
            crate::local::relay_stream(socket),
            "web socket".into(),
        ) {
            Ok(connection) => connection,
            Err(error) => {
                eprintln!("phone access: relay over websocket: {error:#}");
                return;
            }
        };
        // Transparent: the client's first frame is its \`hello\`, which the
        // server here answers as it would for any local client.
        let Ok(mut writer) = stream.try_clone() else {
            connection.finish();
            return;
        };
        let incoming = connection.incoming();
        let closing = AtomicBool::new(false);
        let mut reader = stream;
        std::thread::scope(|scope| {
            scope.spawn(|| {
                let mut buffer = Vec::new();
                while let Ok(message) = incoming.recv_blocking() {
                    if stop.load(Ordering::SeqCst) {
                        break;
                    }
                    buffer.clear();
                    if serde_json::to_writer(&mut buffer, &message).is_err() {
                        continue;
                    }
                    if send_frame(&mut writer, 0x1, &buffer).is_err() {
                        break;
                    }
                    if stop.load(Ordering::SeqCst) {
                        break;
                    }
                }
                let _ = send_frame(&mut writer, 0x8, &[]);
                let _ = writer.shutdown(Shutdown::Write);
                closing.store(true, Ordering::SeqCst);
            });
            let mut pending: Vec<u8> = Vec::new();
            while !stop.load(Ordering::SeqCst) && !closing.load(Ordering::SeqCst) {
                let Some((head, payload)) = read_frame(&mut reader) else {
                    break;
                };
                match head & 0x0f {
                    0x0 => pending.extend_from_slice(&payload),
                    0x1 | 0x2 => pending = payload,
                    0x8 => break,
                    0x9 => {
                        let _ = send_frame(&mut reader, 0xa, &payload);
                        continue;
                    }
                    0xa => continue,
                    _ => break,
                }
                if head & 0x80 == 0 {
                    continue;
                }
                let Ok(value) = serde_json::from_slice::<Value>(&pending) else {
                    break;
                };
                if !value.is_object() || connection.send(&value).is_err() {
                    break;
                }
                pending.clear();
            }
            connection.finish();
            let _ = reader.shutdown(Shutdown::Both);
        });
    }
}
#[cfg(test)]
mod tests {`,
      },
    ],
  },

  {
    file: "crates/core/src/transcript.rs",
    what: "Keep answer stats across a history reload by the assistant message timestamp",
    edits: [
      {
        find: `    /// How each finished answer performed, by item index.
    pub answer_stats: HashMap<usize, AnswerStats>,`,
        replace: `    /// How each finished answer performed, by item index.
    pub answer_stats: HashMap<usize, AnswerStats>,
    /// The same stats by the assistant message's own timestamp (Unix ms), so a
    /// conversation reloaded from stored messages keeps them.
    answer_stamps: HashMap<u64, AnswerStats>,`,
      },
      {
        find: `            answer_stats: HashMap::new(),
            stream_started: None,`,
        replace: `            answer_stats: HashMap::new(),
            answer_stamps: HashMap::new(),
            stream_started: None,`,
      },
      {
        find: `        self.answer_stats = history.answer_stats;
        self.answer_stats.extend(moved_stats);`,
        replace: `        self.answer_stats = history.answer_stats;
        self.answer_stats.extend(moved_stats);
        self.answer_stamps = history.answer_stamps;`,
      },
      {
        find: `                Some("assistant") => {
                    self.message_start(message);
                    self.message_end(message);`,
        replace: `                Some("assistant") => {
                    self.message_start(message);
                    self.message_end(message);
                    if let Some(stamp) = message["timestamp"].as_u64()
                        && let Some(stats) = self.answer_stamps.get(&stamp).copied()
                    {
                        let index = self.items.len().saturating_sub(1);
                        self.answer_stats.insert(index, stats);
                    }`,
      },
      {
        find: `        if let Some(started) = self.stream_started.take() {
            let elapsed = started.elapsed();
            if elapsed.as_millis() >= 50 {
                let output = parse_usage(&message["usage"]).map_or(0, |u| u.output);
                let secs = elapsed.as_secs_f64();
                self.answer_stats.insert(
                    index,
                    AnswerStats {
                        duration_ms: elapsed.as_millis() as u64,
                        tok_per_sec: if secs > 0.0 { output as f64 / secs } else { 0.0 },
                    },
                );
            }
        }`,
        replace: `        if let Some(started) = self.stream_started.take() {
            let elapsed = started.elapsed();
            if elapsed.as_millis() >= 50 {
                let output = parse_usage(&message["usage"]).map_or(0, |u| u.output);
                let secs = elapsed.as_secs_f64();
                let stats = AnswerStats {
                    duration_ms: elapsed.as_millis() as u64,
                    tok_per_sec: if secs > 0.0 { output as f64 / secs } else { 0.0 },
                };
                self.answer_stats.insert(index, stats);
                if let Some(stamp) = message["timestamp"].as_u64() {
                    self.answer_stamps.insert(stamp, stats);
                }
            }
        }`,
      },
    ],
  },

  {
    file: "crates/app/src/features/session/view/model_picker.rs",
    what: "Hide the model picker sign-in row (no Pi package for the Go backend; Providers page signs in)",
    edits: [
      {
        find: `        let (empty_key, show_sign_in) = model_picker_empty_state(loading, has_any);`,
        replace: `        // This build's backend has no Pi package for the sign-in helper, so the
        // picker's row would only error. Providers still sign in from their page.
        let (empty_key, _) = model_picker_empty_state(loading, has_any);
        let show_sign_in = false;`,
      },
    ],
  },

  {
    file: "crates/app/src/platform/mod.rs",
    what: "System tray icon (Windows): message-only window, Shell_NotifyIconW, right-click menu, hide/show the window",
    edits: [
      { find: "pub mod video;", replace: "pub mod video;\n\n/// A system tray icon (Windows). With the setting on, closing the window\n/// hides it to the tray instead of quitting; the icon's menu shows it again\n/// or quits.\npub mod tray {\n    use std::sync::atomic::{AtomicBool, Ordering};\n\n    /// The setting's key in the app's `settings.json`.\n    pub const KEY: &str = \"closeToTray\";\n\n    /// What the tray icon raises, polled by the app.\n    #[derive(Clone, Copy, PartialEq, Eq)]\n    pub enum Event {\n        Show,\n        Quit,\n    }\n\n    static ON: AtomicBool = AtomicBool::new(false);\n\n    /// Whether closing the window hides it to the tray.\n    pub fn enabled() -> bool {\n        ON.load(Ordering::Relaxed)\n    }\n\n    /// Read the saved choice; start the icon when it is on.\n    pub fn init() {\n        let on = crate::shared::themes::store_path()\n            .and_then(|path| crate::shared::themes::read_key(&path, KEY))\n            .and_then(|value| value.as_bool())\n            .unwrap_or(false);\n        ON.store(on, Ordering::Relaxed);\n        if on {\n            imp::start();\n        }\n    }\n\n    /// Turn the setting on or off and remember it.\n    pub fn set_enabled(on: bool) {\n        ON.store(on, Ordering::Relaxed);\n        if let Some(path) = crate::shared::themes::store_path()\n            && let Err(err) = crate::shared::themes::write_key(\n                &path,\n                KEY,\n                serde_json::Value::Bool(on),\n            )\n        {\n            eprintln!(\"gentle-shell-gpui: could not save the tray setting: {err}\");\n        }\n        if on {\n            imp::start();\n        } else {\n            imp::stop();\n        }\n    }\n\n    /// One queued tray event, if any.\n    pub fn next_event() -> Option<Event> {\n        imp::next_event()\n    }\n\n    /// Hide the window: the app keeps running in the tray.\n    pub fn hide(window: &gpui_kit::Window) {\n        imp::show_window(window, false);\n    }\n\n    /// Show the window again from the tray.\n    pub fn show(window: &gpui_kit::Window) {\n        imp::show_window(window, true);\n    }\n\n    #[cfg(windows)]\n    mod imp {\n        use super::Event;\n        use std::sync::{Mutex, OnceLock};\n        use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};\n        use windows::Win32::System::LibraryLoader::GetModuleHandleW;\n        use windows::Win32::UI::Shell::{\n            NIF_ICON, NIF_MESSAGE, NIF_TIP, NIM_ADD, NIM_DELETE, NOTIFYICONDATAW, Shell_NotifyIconW,\n        };\n        use windows::Win32::UI::WindowsAndMessaging::{\n            AppendMenuW, CreatePopupMenu, CreateWindowExW, DefWindowProcW, DestroyMenu,\n            DispatchMessageW, GetCursorPos, GetMessageW, LoadIconW, MF_STRING, MSG, PostMessageW,\n            RegisterClassW, SetForegroundWindow, TPM_RETURNCMD, TPM_RIGHTBUTTON, TrackPopupMenu,\n            TranslateMessage, WINDOW_EX_STYLE, WM_APP, WM_DESTROY, WM_LBUTTONDBLCLK, WM_LBUTTONUP,\n            WM_NULL, WM_RBUTTONUP, WNDCLASSW, WS_OVERLAPPED,\n        };\n        use windows::core::w;\n\n        const CALLBACK: u32 = WM_APP + 1;\n        const CMD_SHOW: usize = 1;\n        const CMD_QUIT: usize = 2;\n        const HWND_MESSAGE: HWND = HWND(-3isize as *mut core::ffi::c_void);\n\n        static QUEUE: OnceLock<Mutex<Vec<Event>>> = OnceLock::new();\n        static ICON: Mutex<Option<usize>> = Mutex::new(None);\n\n        fn queue() -> &'static Mutex<Vec<Event>> {\n            QUEUE.get_or_init(|| Mutex::new(Vec::new()))\n        }\n\n        fn push(event: Event) {\n            if let Ok(mut q) = queue().lock() {\n                q.push(event);\n            }\n        }\n\n        pub(super) fn next_event() -> Option<Event> {\n            queue().lock().ok().and_then(|mut q| q.pop())\n        }\n\n        pub(super) fn show_window(window: &gpui_kit::Window, show: bool) {\n            use raw_window_handle::{HasWindowHandle as _, RawWindowHandle};\n            let Ok(handle) = raw_window_handle::HasWindowHandle::window_handle(window) else {\n                return;\n            };\n            let RawWindowHandle::Win32(win32) = handle.as_raw() else { return };\n            let hwnd = HWND(win32.hwnd.get() as *mut core::ffi::c_void);\n            // SAFETY: our own window handle, shown or hidden on the UI thread.\n            unsafe {\n                let _ = windows::Win32::UI::WindowsAndMessaging::ShowWindow(\n                    hwnd,\n                    if show {\n                        windows::Win32::UI::WindowsAndMessaging::SW_SHOW\n                    } else {\n                        windows::Win32::UI::WindowsAndMessaging::SW_HIDE\n                    },\n                );\n                if show {\n                    let _ = SetForegroundWindow(hwnd);\n                }\n            }\n        }\n\n        fn show_menu(hwnd: HWND) {\n            // SAFETY: plain Win32 menu calls on our own hidden window.\n            unsafe {\n                let Ok(menu) = CreatePopupMenu() else { return };\n                let _ = AppendMenuW(menu, MF_STRING, CMD_SHOW, w!(\"显示 Gentle Shell\"));\n                let _ = AppendMenuW(menu, MF_STRING, CMD_QUIT, w!(\"退出\"));\n                let mut point = windows::Win32::Foundation::POINT::default();\n                let _ = GetCursorPos(&mut point);\n                let _ = SetForegroundWindow(hwnd);\n                let cmd = TrackPopupMenu(\n                    menu,\n                    TPM_RIGHTBUTTON | TPM_RETURNCMD,\n                    point.x,\n                    point.y,\n                    Some(0),\n                    hwnd,\n                    None,\n                );\n                let _ = PostMessageW(Some(hwnd), WM_NULL, WPARAM(0), LPARAM(0));\n                let _ = DestroyMenu(menu);\n                match cmd.0 as usize {\n                    CMD_SHOW => push(Event::Show),\n                    CMD_QUIT => push(Event::Quit),\n                    _ => {}\n                }\n            }\n        }\n\n        unsafe extern \"system\" fn wndproc(\n            hwnd: HWND,\n            msg: u32,\n            wparam: WPARAM,\n            lparam: LPARAM,\n        ) -> LRESULT {\n            match msg {\n                CALLBACK => {\n                    let what = lparam.0 as u32;\n                    if what == WM_LBUTTONUP || what == WM_LBUTTONDBLCLK {\n                        push(Event::Show);\n                    } else if what == WM_RBUTTONUP {\n                        show_menu(hwnd);\n                    }\n                    LRESULT(0)\n                }\n                WM_DESTROY => {\n                    LRESULT(0)\n                }\n                _ => unsafe { DefWindowProcW(hwnd, msg, wparam, lparam) },\n            }\n        }\n\n        pub(super) fn start() {\n            if ICON.lock().map(|g| g.is_some()).unwrap_or(false) {\n                return;\n            }\n            std::thread::spawn(|| {\n                // SAFETY: creating a message-only window and pumping its\n                // messages on this thread.\n                unsafe {\n                    let Ok(instance) = GetModuleHandleW(None) else { return };\n                    let class = WNDCLASSW {\n                        lpfnWndProc: Some(wndproc),\n                        hInstance: instance.into(),\n                        lpszClassName: w!(\"GentleShellTray\"),\n                        ..Default::default()\n                    };\n                    RegisterClassW(&class);\n                    let Ok(hwnd) = CreateWindowExW(\n                        WINDOW_EX_STYLE(0),\n                        w!(\"GentleShellTray\"),\n                        w!(\"Gentle Shell\"),\n                        WS_OVERLAPPED,\n                        0,\n                        0,\n                        0,\n                        0,\n                        Some(HWND_MESSAGE),\n                        None,\n                        Some(instance.into()),\n                        None,\n                    ) else {\n                        return;\n                    };\n                    let icon = LoadIconW(None, windows::Win32::UI::WindowsAndMessaging::IDI_APPLICATION);\n                    let mut data = NOTIFYICONDATAW {\n                        cbSize: std::mem::size_of::<NOTIFYICONDATAW>() as u32,\n                        hWnd: hwnd,\n                        uID: 1,\n                        uFlags: NIF_MESSAGE | NIF_ICON | NIF_TIP,\n                        uCallbackMessage: CALLBACK,\n                        hIcon: icon.unwrap_or_default(),\n                        ..Default::default()\n                    };\n                    let tip: Vec<u16> = \"Gentle Shell\".encode_utf16().collect();\n                    for (i, unit) in tip.iter().enumerate().take(127) {\n                        data.szTip[i] = *unit;\n                    }\n                    if Shell_NotifyIconW(NIM_ADD, &data).as_bool() {\n                        if let Ok(mut slot) = ICON.lock() {\n                            *slot = Some(hwnd.0 as usize);\n                        }\n                    }\n                    let mut msg = MSG::default();\n                    while GetMessageW(&mut msg, None, 0, 0).as_bool() {\n                        let _ = TranslateMessage(&msg);\n                        DispatchMessageW(&msg);\n                    }\n                }\n            });\n        }\n\n        pub(super) fn stop() {\n            let hwnd = ICON.lock().ok().and_then(|mut slot| slot.take());\n            let Some(hwnd) = hwnd else { return };\n            // SAFETY: removing our own icon from a window that still exists.\n            unsafe {\n                let hwnd = HWND(hwnd as *mut core::ffi::c_void);\n                let data = NOTIFYICONDATAW {\n                    cbSize: std::mem::size_of::<NOTIFYICONDATAW>() as u32,\n                    hWnd: hwnd,\n                    uID: 1,\n                    ..Default::default()\n                };\n                let _ = Shell_NotifyIconW(NIM_DELETE, &data);\n                let _ = windows::Win32::UI::WindowsAndMessaging::PostMessageW(\n                    Some(hwnd),\n                    windows::Win32::UI::WindowsAndMessaging::WM_CLOSE,\n                    WPARAM(0),\n                    LPARAM(0),\n                );\n            }\n        }\n    }\n\n    #[cfg(not(windows))]\n    mod imp {\n        use super::Event;\n        pub(super) fn show_window(_window: &gpui_kit::Window, _show: bool) {}\n        pub(super) fn start() {}\n        pub(super) fn stop() {}\n        pub(super) fn next_event() -> Option<Event> {\n            None\n        }\n    }\n}" },
    ],
  },
  {
    file: "crates/app/src/app/mod.rs",
    what: "Tray setting startup, close-to-tray on the window close, and the tray event loop",
    edits: [
      { find: "        crate::features::diagnostics::report::init(cx);", replace: "        crate::features::diagnostics::report::init(cx);\n        crate::platform::tray::init();" },
      { find: "                window.on_window_should_close(cx, move |window, cx| {\n                    closing\n                        .update(cx, |w, cx| w.may_close(window, cx))\n                        .unwrap_or(true)\n                });", replace: "                window.on_window_should_close(cx, move |window, cx| {\n                    // With \"close to tray\" on, X hides the window instead of quitting.\n                    if crate::platform::tray::enabled() {\n                        crate::platform::tray::hide(window);\n                        return false;\n                    }\n                    closing\n                        .update(cx, |w, cx| w.may_close(window, cx))\n                        .unwrap_or(true)\n                });" },
      { find: "            // Requests from later launches: bring this window forward and act on them.", replace: "            // The tray icon: its menu shows the window again or quits.\n            let tray_window = handle;\n            cx.spawn(async move |cx| loop {\n                cx.background_executor()\n                    .timer(std::time::Duration::from_millis(150))\n                    .await;\n                while let Some(event) = crate::platform::tray::next_event() {\n                    match event {\n                        crate::platform::tray::Event::Show => {\n                            let _ = tray_window.update(cx, |_, window, cx| {\n                                crate::platform::tray::show(window);\n                                cx.activate(true);\n                            });\n                        }\n                        crate::platform::tray::Event::Quit => {\n                            cx.update(|cx| cx.quit());\n                        }\n                    }\n                }\n            })\n            .detach();\n            // Requests from later launches: bring this window forward and act on them." },
    ],
  },
  {
    file: "crates/app/src/features/settings/navigation.rs",
    what: "Configuration › General › Tray page",
    edits: [
      { find: "    GeneralFeedback,\n    AppearanceWorkspace,", replace: "    GeneralFeedback,\n    GeneralTray,\n    AppearanceWorkspace," },
      { find: "        Self::GeneralFeedback,\n        Self::AppearanceWorkspace,", replace: "        Self::GeneralFeedback,\n        Self::GeneralTray,\n        Self::AppearanceWorkspace," },
      { find: "    pub const ALL: [Self; 33] = [", replace: "    pub const ALL: [Self; 34] = [" },
      { find: "            Self::GeneralFeedback => (\n                C::General,\n                \"settings-nav-general-feedback\",\n                \"settings.nav.general.feedback\",\n                \"settings.nav.general.feedback.description\",\n                \"report bug feedback issue\",\n            ),", replace: "            Self::GeneralFeedback => (\n                C::General,\n                \"settings-nav-general-feedback\",\n                \"settings.nav.general.feedback\",\n                \"settings.nav.general.feedback.description\",\n                \"report bug feedback issue\",\n            ),\n            Self::GeneralTray => (\n                C::General,\n                \"settings-nav-general-tray\",\n                \"settings.nav.general.tray\",\n                \"settings.nav.general.tray.description\",\n                \"tray system tray background close window minimize hide quit\",\n            )," },
    ],
  },
  {
    file: "crates/app/src/features/settings/pages/mod.rs",
    what: "Render the Tray page",
    edits: [
      { find: "            SettingsPage::GeneralFeedback => Some(page_.child(self.bug_report_section(cx))),", replace: "            SettingsPage::GeneralFeedback => Some(page_.child(self.bug_report_section(cx))),\n            SettingsPage::GeneralTray => Some(page_.child(general::tray(cx)))," },
    ],
  },
  {
    file: "crates/app/src/features/settings/pages/general.rs",
    what: "The Tray page: the close-to-tray switch",
    edits: [
      { find: "    layout::{actions, pending_row, row, section},", replace: "    layout::{actions, pending_row, row, section, section_described, setting, switch}," },
      { find: "pub(super) fn shell(", replace: "/// Configuration › General › Tray: closing the window keeps the app in the\n/// system tray while the setting is on.\npub(super) fn tray(cx: &mut Context<SettingsView>) -> Div {\n    v_flex().gap_3().child(\n        section_described(\n            IconName::Bell,\n            language::text(cx, \"settings.nav.general.tray\"),\n            language::text(cx, \"settings.nav.general.tray.description\"),\n        )\n        .child(setting(\n            language::text(cx, \"settings.tray.close_to_tray\"),\n            Some(language::text(cx, \"settings.tray.close_to_tray.hint\").into()),\n            switch(\n                \"tray-close-to-tray\",\n                crate::platform::tray::enabled(),\n                cx.listener(|_, on: &bool, _, cx| {\n                    crate::platform::tray::set_enabled(*on);\n                    cx.refresh_windows();\n                }),\n            ),\n        )),\n    )\n}\n\npub(super) fn shell(" },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for the Tray page",
    edits: [
      { find: "  \"settings.nav.general.feedback.description\": \"Send a report with what helps fix it\",", replace: "  \"settings.nav.general.feedback.description\": \"Send a report with what helps fix it\",\n  \"settings.nav.general.tray\": \"Tray\",\n  \"settings.nav.general.tray.description\": \"Keep the app in the system tray when the window closes, and show it or quit from the tray menu\",\n  \"settings.tray.close_to_tray\": \"Close the window to the tray\",\n  \"settings.tray.close_to_tray.hint\": \"With this on, X hides the window and the app keeps running. Right-click the tray icon to show the window again or quit.\"," },
    ],
  },
  {
    file: "crates/app/src/features/backend/mod.rs",
    what: "A dataDir in the app settings becomes the backend's PIG_HOME and PIG_CODING_AGENT_DIR",
    edits: [
      { find: "    let Some(mut launch) = choice.launch(&folder) else {\n        let mut spec = pi_rpc::resolve_backend(cwd)?;\n        spec.env\n            .extend(env.iter().map(|(k, v)| (k.clone(), v.into())));", replace: "    let Some(mut launch) = choice.launch(&folder) else {\n        let mut spec = pi_rpc::resolve_backend(cwd)?;\n        // A data folder set in settings.json (dataDir): the backend keeps its\n        // config root and agent directory under it.\n        if let Some(dir) = crate::shared::themes::store_path()\n            .and_then(|path| crate::shared::themes::read_key(&path, \"dataDir\"))\n            .and_then(|value| value.as_str().map(str::to_owned))\n            .filter(|dir| !dir.trim().is_empty())\n        {\n            let root = std::path::PathBuf::from(dir.trim());\n            spec.env.push((\"PIG_HOME\".into(), root.join(\"pig-home\").into_os_string()));\n            spec.env\n                .push((\"PIG_CODING_AGENT_DIR\".into(), root.join(\"agent\").into_os_string()));\n        }\n        spec.env\n            .extend(env.iter().map(|(k, v)| (k.clone(), v.into())));" },
    ],
  },
  {
    file: "crates/app/src/features/session/view.rs",
    what: "Notice card icon centred; the Aborted stop reason localized",
    edits: [
      { find: "        .items_start()\n        .gap_2()\n        .px_3()\n        .py_2()", replace: "        .items_center()\n        .gap_2()\n        .px_3()\n        .py_2()" },
      { find: "        .child(\n            div()\n                .pt(px(2.))\n                .child(Icon::new(icon).xsmall().text_color(color)),\n        )", replace: "        .child(Icon::new(icon).xsmall().text_color(color))" },
      { find: "                if let Some(error) = error {\n                    column = column.child(\n                        self.expired_login_card(ix, error, cx)\n                            .unwrap_or_else(|| notice_card(NoticeLevel::Error, error)),\n                    );\n                }", replace: "                if let Some(error) = error {\n                    // The transcript keeps Pi's English stop reason; the card speaks the app's language.\n                    let localized = if error == \"Aborted\" {\n                        language::text(cx, \"session.view.aborted\")\n                    } else {\n                        error.clone()\n                    };\n                    column = column.child(\n                        self.expired_login_card(ix, error, cx)\n                            .unwrap_or_else(|| notice_card(NoticeLevel::Error, &localized)),\n                    );\n                }" },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English key for the localized Aborted stop reason",
    edits: [
      { find: "  \"session.view.click_to_collapse\": \"Click to collapse\",", replace: "  \"session.view.aborted\": \"Aborted\",\n  \"session.view.click_to_collapse\": \"Click to collapse\"," },
    ],
  },

  {
    file: "crates/app/src/features/settings/mod.rs",
    what: "Configuration › General › Data directory: an input that saves dataDir on Enter or blur",
    edits: [
      {
        find: `    settings_search: Entity<InputState>,
    _settings_search: Subscription,
    shortcut_search: Entity<InputState>,`,
        replace: `    settings_search: Entity<InputState>,
    _settings_search: Subscription,
    /// The data folder typed in Configuration › General › Data directory
    /// (\`dataDir\` in the app's settings.json).
    data_dir: Entity<InputState>,
    _data_dir: Subscription,
    shortcut_search: Entity<InputState>,`,
      },
      {
        find: `        let theme_search = cx.new(|cx| {
            InputState::new(window, cx).placeholder(crate::shared::language::text(
                cx,
                "settings.appearance.themes.search",
            ))
        });`,
        replace: `        // The data folder (settings.json \`dataDir\`): Enter or leaving the
        // field saves it; the backend reads it when it next starts.
        let stored_data_dir = crate::shared::themes::store_path()
            .and_then(|path| crate::shared::themes::read_key(&path, "dataDir"))
            .and_then(|value| value.as_str().map(str::to_owned))
            .unwrap_or_default();
        let data_dir = cx.new(|cx| {
            let mut state = InputState::new(window, cx)
                .placeholder(crate::shared::language::text(cx, "settings.data.dir"));
            state.set_value(stored_data_dir, window, cx);
            state
        });
        let data_dir_subscription = cx.subscribe(&data_dir, |_, input, event: &InputEvent, cx| {
            if matches!(event, InputEvent::PressEnter { .. } | InputEvent::Blur) {
                let value = input.read(cx).value().trim().to_string();
                let saved = if value.is_empty() {
                    serde_json::Value::Null
                } else {
                    serde_json::Value::String(value)
                };
                if let Some(path) = crate::shared::themes::store_path()
                    && let Err(err) = crate::shared::themes::write_key(&path, "dataDir", saved)
                {
                    eprintln!("gentle-shell-gpui: could not save dataDir: {err}");
                }
            }
        });
        let theme_search = cx.new(|cx| {
            InputState::new(window, cx).placeholder(crate::shared::language::text(
                cx,
                "settings.appearance.themes.search",
            ))
        });`,
      },
      {
        find: `            settings_search,
            _settings_search: settings_search_subscription,
            shortcut_search,`,
        replace: `            settings_search,
            _settings_search: settings_search_subscription,
            data_dir,
            _data_dir: data_dir_subscription,
            shortcut_search,`,
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/navigation.rs",
    what: "Configuration › General › Data directory page in the rail (34 → 35 pages)",
    edits: [
      { find: "    GeneralFeedback,\n    GeneralTray,\n    AppearanceWorkspace,", replace: "    GeneralFeedback,\n    GeneralTray,\n    GeneralData,\n    AppearanceWorkspace," },
      { find: "    pub const ALL: [Self; 34] = [", replace: "    pub const ALL: [Self; 35] = [" },
      { find: "        Self::GeneralFeedback,\n        Self::GeneralTray,\n        Self::AppearanceWorkspace,", replace: "        Self::GeneralFeedback,\n        Self::GeneralTray,\n        Self::GeneralData,\n        Self::AppearanceWorkspace," },
      { find: "            Self::GeneralTray => (\n                C::General,\n                \"settings-nav-general-tray\",\n                \"settings.nav.general.tray\",\n                \"settings.nav.general.tray.description\",\n                \"tray system tray background close window minimize hide quit\",\n            ),", replace: "            Self::GeneralTray => (\n                C::General,\n                \"settings-nav-general-tray\",\n                \"settings.nav.general.tray\",\n                \"settings.nav.general.tray.description\",\n                \"tray system tray background close window minimize hide quit\",\n            ),\n            Self::GeneralData => (\n                C::General,\n                \"settings-nav-general-data\",\n                \"settings.nav.general.data\",\n                \"settings.nav.general.data.description\",\n                \"data directory dir folder dataDir storage pig home agent sessions config path location\",\n            )," },
    ],
  },
  {
    file: "crates/app/src/features/settings/pages/mod.rs",
    what: "Render the Data directory page",
    edits: [
      { find: "            SettingsPage::GeneralTray => Some(page_.child(general::tray(cx))),", replace: "            SettingsPage::GeneralTray => Some(page_.child(general::tray(cx))),\n            SettingsPage::GeneralData => Some(page_.child(general::data(self, cx)))," },
    ],
  },
  {
    file: "crates/app/src/features/settings/pages/general.rs",
    what: "The Data directory page: the dataDir input",
    edits: [
      { find: "use gpui_kit::component::{Icon, h_flex, v_flex};", replace: "use gpui_kit::component::input::Input;\nuse gpui_kit::component::{Icon, h_flex, v_flex};" },
      { find: "    layout::{actions, pending_row, row, section, section_described, setting, switch},", replace: "    layout::{actions, field, pending_row, row, section, section_described, setting, stacked, switch}," },
      { find: "pub(super) fn shell(", replace: "/// Configuration › General › Data directory: where the backend keeps its\n/// pig-home and agent folders under \`dataDir\` in settings.json.\npub(super) fn data(view: &SettingsView, cx: &mut Context<SettingsView>) -> Div {\n    v_flex().gap_3().child(\n        section_described(\n            IconName::FolderOpen,\n            language::text(cx, \"settings.nav.general.data\"),\n            language::text(cx, \"settings.nav.general.data.description\"),\n        )\n        .child(stacked(\n            language::text(cx, \"settings.data.dir\"),\n            Some(language::text(cx, \"settings.data.dir.hint\").into()),\n            field(Input::new(&view.data_dir).appearance(false), false),\n        )),\n    )\n}\n\npub(super) fn shell(" },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for the Data directory page",
    edits: [
      {
        find: `  "settings.nav.general.tray.description": "Keep the app in the system tray when the window closes, and show it or quit from the tray menu",`,
        replace: `  "settings.nav.general.tray.description": "Keep the app in the system tray when the window closes, and show it or quit from the tray menu",
  "settings.nav.general.data": "Data directory",
  "settings.nav.general.data.description": "Where the backend keeps its data: the dataDir folder's pig-home and agent folders",
  "settings.data.dir": "Data directory",
  "settings.data.dir.hint": "Leave empty for the default. The backend reads dataDir when it starts; restart the app after changing it.",`,
      },
    ],
  },

  {
    file: "crates/core/src/transcript.rs",
    what: "Measure the whole turn's stats once it settles (not each assistant message)",
    edits: [
      {
        find: `/// How a finished answer performed: wall time and output speed.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct AnswerStats {
    pub duration_ms: u64,
    pub tok_per_sec: f64,
}`,
        replace: `/// How a finished answer performed: wall time and output speed.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct AnswerStats {
    /// When the turn's last assistant message arrived (Unix ms).
    pub at: Option<u64>,
    pub duration_ms: u64,
    pub tok_per_sec: f64,
}`,
      },
      {
        find: `    /// When the answer being streamed started.
    stream_started: Option<Instant>,
    /// Recent (time, output tokens) samples of the answer being streamed.
    stream_samples: Vec<(Instant, u64)>,`,
        replace: `    /// When the current turn started, the output tokens its assistant
    /// messages reported so far, and its last assistant item and timestamp.
    turn_started: Option<Instant>,
    turn_output: u64,
    turn_last: Option<(usize, Option<u64>)>,
    /// Recent (time, output tokens) samples of the answer being streamed.
    stream_samples: Vec<(Instant, u64)>,`,
      },
      {
        find: `            answer_stats: HashMap::new(),
            answer_stamps: HashMap::new(),
            stream_started: None,
            stream_samples: Vec::new(),`,
        replace: `            answer_stats: HashMap::new(),
            answer_stamps: HashMap::new(),
            turn_started: None,
            turn_output: 0,
            turn_last: None,
            stream_samples: Vec::new(),`,
      },
      {
        find: `            "agent_start" => self.running = true,
            "agent_settled" => {
                self.running = false;
                self.close_stream();`,
        replace: `            "agent_start" => {
                self.running = true;
                self.turn_started = Some(Instant::now());
                self.turn_output = 0;
                self.turn_last = None;
            }
            "agent_settled" => {
                self.running = false;
                self.close_stream();
                self.finish_turn();`,
      },
      {
        find: `        self.answer_stamps = history.answer_stamps;
        self.stream_started = None;
        self.stream_samples.clear();`,
        replace: `        self.answer_stamps = history.answer_stamps;
        self.turn_started = None;
        self.turn_output = 0;
        self.turn_last = None;
        self.stream_samples.clear();`,
      },
      {
        find: `        self.user_times.clear();
        self.answer_stats.clear();
        self.stream_started = None;
        self.stream_samples.clear();`,
        replace: `        self.user_times.clear();
        self.answer_stats.clear();
        self.turn_started = None;
        self.turn_output = 0;
        self.turn_last = None;
        self.stream_samples.clear();`,
      },
      {
        find: `                self.streaming = Some(self.items.len() - 1);
                self.stream_started = Some(Instant::now());
                self.stream_samples.clear();`,
        replace: `                self.streaming = Some(self.items.len() - 1);
                self.stream_samples.clear();`,
      },
      {
        find: `        self.stream_samples.clear();
        if let Some(started) = self.stream_started.take() {
            let elapsed = started.elapsed();
            if elapsed.as_millis() >= 50 {
                let output = parse_usage(&message["usage"]).map_or(0, |u| u.output);
                let secs = elapsed.as_secs_f64();
                let stats = AnswerStats {
                    duration_ms: elapsed.as_millis() as u64,
                    tok_per_sec: if secs > 0.0 { output as f64 / secs } else { 0.0 },
                };
                self.answer_stats.insert(index, stats);
                if let Some(stamp) = message["timestamp"].as_u64() {
                    self.answer_stamps.insert(stamp, stats);
                }
            }
        }
    }

    fn record_stream_sample`,
        replace: `        self.stream_samples.clear();
        // The turn's stats cover every assistant message in it; they are
        // written when the turn settles.
        if self.turn_started.is_some() {
            self.turn_output += parse_usage(&message["usage"]).map_or(0, |u| u.output);
            self.turn_last = Some((index, message["timestamp"].as_u64()));
        }
    }

    /// Close the turn: its wall time and average output speed go on its
    /// last assistant message.
    fn finish_turn(&mut self) {
        let Some(started) = self.turn_started.take() else {
            self.turn_output = 0;
            self.turn_last = None;
            return;
        };
        let output = std::mem::take(&mut self.turn_output);
        let last = self.turn_last.take();
        let elapsed = started.elapsed();
        if elapsed.as_millis() < 50 {
            return;
        }
        let secs = elapsed.as_secs_f64();
        let stats = AnswerStats {
            at: last.and_then(|(_, stamp)| stamp),
            duration_ms: elapsed.as_millis() as u64,
            tok_per_sec: if secs > 0.0 { output as f64 / secs } else { 0.0 },
        };
        if let Some((index, stamp)) = last {
            self.answer_stats.insert(index, stats);
            if let Some(stamp) = stamp {
                self.answer_stamps.insert(stamp, stats);
            }
            self.touch(index);
        }
    }

    fn record_stream_sample`,
      },
      {
        find: `    fn close_stream(&mut self) {
        self.stream_started = None;
        self.stream_samples.clear();`,
        replace: `    fn close_stream(&mut self) {
        self.stream_samples.clear();`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view.rs",
    what: "Show the answer's time before its turn stats",
    edits: [
      {
        find: `                if has_text && let Some(stats) = self.transcript.answer_stats(ix) {
                    column = column.child(
                        div()
                            .text_size(rems(10.5 / 16.))
                            .text_color(ui::faint())
                            .child(format!(
                                "{} · {:.1} tok/s",
                                ui::format_duration(stats.duration_ms),
                                stats.tok_per_sec
                            )),
                    );
                }`,
        replace: `                if has_text && let Some(stats) = self.transcript.answer_stats(ix) {
                    let body = format!(
                        "{} · {:.1} tok/s",
                        ui::format_duration(stats.duration_ms),
                        stats.tok_per_sec
                    );
                    let label = match stats.at {
                        Some(at) => format!("{} · {body}", local_hhmm(at)),
                        None => body,
                    };
                    column = column.child(
                        div()
                            .text_size(rems(10.5 / 16.))
                            .text_color(ui::faint())
                            .child(label),
                    );
                }`,
      },
    ],
  },
  ...SMOOTH_EDITS,
  ...FOLLOWUP_EDITS,
  ...DEFAULT_MODEL_EDITS,
  ...MORE_EDITS,
  ...PERSONA_EDITS,
  ...SETUP_FIX_EDITS,
  ...R19_EDITS,
  ...R19_UI_EDITS,
  ...R20_EDITS,
  ...R21_EDITS,
  ...R22_EDITS,
  ...R23_EDITS,
  ...R24_EDITS,
    ...R33_EDITS,
    ...R34_EDITS,
  ...R25_EDITS,
  ...R26_EDITS,
  {
    file: "crates/app/src/main.rs",
    what: "A gentle-shell.json beside the exe supplies unset env vars (data dir, backend, PIG_HOME, GOGC)",
    edits: [
      { find: "fn main() {\n    // First, while this is the only thread: it may set `XAUTHORITY`.", replace: "/// Reads `gentle-shell.json` beside the exe: keys not already set in the\n/// environment (GENTLE_SHELL_GPUI_DATA_DIR, GENTLE_SHELL_BIN, PIG_HOME,\n/// PIG_CODING_AGENT_DIR, GOGC, GOMEMLIMIT) become environment variables, so\n/// double-clicking the exe runs the setup a .cmd launcher would.\nfn apply_beside_config() {\n    let Some(exe) = std::env::current_exe().ok() else { return };\n    let Some(dir) = exe.parent() else { return };\n    let path = dir.join(\"gentle-shell.json\");\n    let Ok(text) = std::fs::read_to_string(&path) else { return };\n    let Ok(value) = serde_json::from_str::<serde_json::Value>(&text) else { return };\n    let Some(map) = value.as_object() else { return };\n    for (key, value) in map {\n        let Some(text) = value.as_str() else { continue };\n        if std::env::var_os(key).is_some_and(|v| !v.is_empty()) {\n            continue;\n        }\n        // SAFETY: called first in main, before any other thread starts.\n        unsafe { std::env::set_var(key, text) };\n    }\n}\n\nfn main() {\n    // A `gentle-shell.json` beside the exe (data dir, backend, PIG_HOME, …)\n    // sets what the environment does not: double-clicking the exe works.\n    apply_beside_config();\n    // First, while this is the only thread: it may set `XAUTHORITY`." },
    ],
  },

  ...R27_EDITS,
  ...R28_EDITS,
  ...R29_EDITS,
  ...R30_EDITS,
  ...R31_EDITS,
  ...R32_EDITS,
  ...R35_EDITS,
  ...R36_EDITS,
];

// Files the overlay adds on top of the upstream tree, relative to the repo root.
export const ADDED = ["crates/core/locales/zh-CN.json"];

// The version this build reports: `patch * 1000 + revision`, per
// `overlay.config.json`. `stable_parts` (the updater's own parser) requires
// exactly three numeric parts, no leading zeros and no suffix.
export function chineseVersion(tag, revision) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(tag.trim());
  if (!match) throw new Error(`not a stable vX.Y.Z tag: ${tag}`);
  const [, major, minor, patch] = match.map(Number);
  if (!Number.isInteger(revision) || revision < 0 || revision > 999) {
    throw new Error(`revision must be 0..999, got ${revision}`);
  }
  return `${major}.${minor}.${patch * 1000 + revision}`;
}

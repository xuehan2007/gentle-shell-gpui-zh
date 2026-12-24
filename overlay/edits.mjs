// The overlay's source changes, as explicit edits applied to an upstream
// checkout. `scripts/apply.mjs` runs this over a fresh `git archive` of the
// pinned tag; the same list is what the patch in `docs/` describes, so there is
// one definition of "what the Chinese build changes".
//
// Every edit is anchored on text that must still be there: when upstream moves
// the anchor, the edit fails loudly instead of silently doing nothing.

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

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

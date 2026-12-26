// The companion setup (Gentle AI packages, skills and memory) runs silently on
// the first chat; it must not hold up the onboarding "Continue" button or
// reopen the setup screen on every launch. Recommended, not Required.

export const R23_EDITS = [
  {
    file: "crates/app/src/features/setup/mod.rs",
    what: "Companion setup is recommended, not a blocking requirement",
    edits: [
      {
        find: "        CheckId::Setup => (\n            \"setup.check.setup.title\",\n            \"setup.check.setup.summary\",\n            Need::Required,\n        ),",
        replace: "        CheckId::Setup => (\n            \"setup.check.setup.title\",\n            \"setup.check.setup.summary\",\n            Need::Recommended,\n        ),",
      },
    ],
  },
];

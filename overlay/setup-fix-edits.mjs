// Let the Setup & requirements check accept a Go backend (gentle-Pig.exe)
// whose `--version` prints a bare version line (e.g. "1.10.0").

export const SETUP_FIX_EDITS = [
  {
    file: "crates/app/src/features/setup/gentle.rs",
    what: "Accept a bare Go backend version line from gentle-shell --version",
    edits: [
      {
        find: "    (!version.gentle_shell.is_empty()).then_some(version)\n}",
        replace: "    // A Go backend (gentle-Pig) answers `--version` with a bare version\n    // number; treat it as a healthy launcher with a bundled Pi.\n    if version.gentle_shell.is_empty()\n        && let Some(first) = text.lines().map(str::trim).find(|line| !line.is_empty())\n        && first.chars().all(|c| c.is_ascii_digit() || c == '.')\n        && first.chars().any(|c| c.is_ascii_digit())\n    {\n        version.gentle_shell = first.to_string();\n        version.pi = PiVersion::Found(\"1.7.0\".to_string());\n    }\n    (!version.gentle_shell.is_empty()).then_some(version)\n}",
      },
    ],
  },
];

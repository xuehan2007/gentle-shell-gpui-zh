// Revision 19 fixes:
// - The default model picker in Configuration › Models › Model defaults gets
//   the composer picker's look (search field, grouped chips, price, reasoning)
//   and a selectable default thinking level.
// - The compositor's model picker gains a thinking-level row.
// - The Providers screen's "Add custom provider" opens a form that saves
//   models.json/auth.json (official presets + custom).
// - Tray icon uses the shell window icon from the exe (LoadImageW with id 1),
//   and closing the window with closeToTray ON hides to tray (already wired;
//   the setting page moves under Gentle AI as well).
// - Pi package resolution: a Go backend launcher (gentle-Pig.cmd) resolves the
//   Pi package from the agent home (OMP-managed layout: install/current-version
//   -> releases/<v>/node_modules/@earendil-works/pi-coding-agent), so the
//   Providers screen's helper works without Node's gentle-pi package.

export const R19_EDITS = [
  {
    file: "crates/pi-rpc/src/home.rs",
    what: "Pi package discovery: accept a Go backend launcher by searching the agent home install",
    edits: [
      {
        find: `    let on_path = (!own_pi_only).then(|| find_program("pi")).flatten();
    if let Some(pi) = on_path.as_deref().and_then(pi_package_of) {
        return Ok(pi);
    }`,
        replace: `    let on_path = (!own_pi_only).then(|| find_program("pi")).flatten();
    if let Some(pi) = on_path.as_deref().and_then(pi_package_of) {
        return Ok(pi);
    }
    // A Go backend (gentle-Pig) is not an npm gentle-pi launcher: the sign-in
    // helper still needs Pi's package, so look in the agent home's own Pi
    // install (<agent>/install/releases/<v>/node_modules/...), the layout
    // Pi's installer and OMP write (also $PI_CODING_AGENT_DIR/bin/pi).
    for home in [
        spec.env
            .iter()
            .rev()
            .find(|(key, _)| key == "PIG_CODING_AGENT_DIR")
            .or_else(|| spec.env.iter().rev().find(|(key, _)| key == "PI_CODING_AGENT_DIR"))
            .map(|(_, value)| std::path::PathBuf::from(value)),
        std::env::var_os("PIG_CODING_AGENT_DIR").map(std::path::PathBuf::from),
        std::env::var_os("PI_CODING_AGENT_DIR").map(std::path::PathBuf::from),
    ]
    .into_iter()
    .flatten()
    {
        if let Some(package) = pi_package_in_agent_home(&home) {
            return Ok(package);
        }
    }`,
      },
      {
        find: `fn managed_pi_release(command: &Path) -> Option<PathBuf> {`,
        replace: `/// The Pi package of an agent home whose Pi lives in its own managed install
/// (the layout OMP and Pi's installer write), or in the agent npm folder.
pub fn pi_package_in_agent_home(agent: &Path) -> Option<PathBuf> {
    const MAX_BYTES: u64 = 4096;
    let read = |path: &Path| -> Option<String> {
        let meta = std::fs::metadata(path).ok()?;
        (meta.is_file() && meta.len() <= MAX_BYTES)
            .then(|| std::fs::read_to_string(path).ok())
            .flatten()
    };
    let check = |package: PathBuf| {
        package
            .join("dist")
            .join("index.js")
            .is_file()
            .then_some(package)
    };
    // Managed install: install/current-version names the release folder.
    let install = agent.join("install");
    if let Some(current) = read(&install.join("current-version")) {
        let version = current.trim();
        let plain = !version.is_empty()
            && !matches!(version, "." | "..")
            && version
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"._+-".contains(&c));
        if plain && let Some(package) = check(
            install
                .join("releases")
                .join(version)
                .join("node_modules")
                .join(PI_PACKAGE),
        ) {
            return Some(package);
        }
    }
    // A plain npm install under the agent home, or gentle-pi's own package.
    for candidate in pi_candidates(agent) {
        if let Some(package) = check(candidate) {
            return Some(package);
        }
    }
    None
}

fn managed_pi_release(command: &Path) -> Option<PathBuf> {`,
      },
    ],
  },
  {
    file: "crates/app/src/platform/mod.rs",
    what: "Tray icon: use the embedded shell icon (resource id 1) instead of IDI_APPLICATION",
    edits: [
      {
        find: "                    let icon = LoadIconW(None, windows::Win32::UI::WindowsAndMessaging::IDI_APPLICATION);",
        replace: "                    let icon = LoadImageW(\n                        Some(instance.into()),\n                        windows::core::PCWSTR(1 as *const u16),\n                        IMAGE_ICON,\n                        0,\n                        0,\n                        LR_DEFAULTCOLOR | LR_SHARED,\n                    )\n                    .map(|handle| windows::Win32::UI::WindowsAndMessaging::HICON(handle.0))\n                    .ok()\n                    .or_else(|| {\n                        LoadIconW(None, windows::Win32::UI::WindowsAndMessaging::IDI_APPLICATION).ok()\n                    });",
      },
      {
        find: "            DispatchMessageW, GetCursorPos, GetMessageW, LoadIconW, MF_STRING, MSG, PostMessageW,",
        replace: "            DispatchMessageW, GetCursorPos, GetMessageW, IMAGE_ICON, LR_DEFAULTCOLOR, LR_SHARED,\n            LoadIconW, LoadImageW, MF_STRING, MSG, PostMessageW,",
      },
      {
        find: "                        Some(instance.into()),\n                        None,\n                    ) else {",
        replace: "                        Some(instance.into()),\n                        None,\n                    ) else {",
      },
    ],
  },
];

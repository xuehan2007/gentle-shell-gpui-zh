// Cloudflare card: a "Test link" button that requests the public link (with
// its private prefix) and reports whether the phone page answers.

export const R21_EDITS = [
  {
    file: "crates/app/src/features/settings/remote.rs",
    what: "Cloudflare link test state",
    edits: [
      {
        find: "    /// Cloudflare Tunnel's own public hostname and tunnel token, as typed.\n    cloudflare_hostname: Entity<InputState>,\n    cloudflare_token: Entity<InputState>,",
        replace: "    /// Cloudflare Tunnel's own public hostname and tunnel token, as typed.\n    cloudflare_hostname: Entity<InputState>,\n    cloudflare_token: Entity<InputState>,\n    /// The public link last tested and how it answered (None while checking).\n    cloudflare_check: Option<(String, Option<Result<String, String>>)>,",
      },
      {
        find: "            cloudflare_hostname,\n            cloudflare_token,\n            phone_checks: PhoneChecks::default(),",
        replace: "            cloudflare_hostname,\n            cloudflare_token,\n            cloudflare_check: None,\n            phone_checks: PhoneChecks::default(),",
      },
      {
        find: "                let copied = language::text(cx, \"session.view.copied\");\n                let link = url.clone();",
        replace: "                let copied = language::text(cx, \"session.view.copied\");\n                let link = url.clone();\n                let test_url = url.clone();\n                let check = match self.remote.cloudflare_check.as_ref() {\n                    Some((tested, outcome)) if *tested == url => Some(match outcome {\n                        None => status_line(\n                            IconName::Loader,\n                            ui::muted(),\n                            language::text(cx, \"settings.remote.cloudflare.checking\"),\n                        ),\n                        Some(Ok(code)) if code == \"200\" => status_line(\n                            IconName::CircleCheck,\n                            ui::success(),\n                            language::text(cx, \"settings.remote.cloudflare.check_ok\")\n                                .replace(\"{}\", code),\n                        ),\n                        Some(Ok(code)) => error_notice(\n                            language::text(cx, \"settings.remote.cloudflare.check_bad\")\n                                .replace(\"{}\", code),\n                        ),\n                        Some(Err(why)) => error_notice(\n                            language::text(cx, \"settings.remote.cloudflare.check_failed\")\n                                .replace(\"{}\", why),\n                        ),\n                    }),\n                    _ => None,\n                };",
      },
      {
        find: "                                        .text_color(ui::fg())\n                                        .child(url),",
        replace: "                                        .text_color(ui::fg())\n                                        .child(url.clone()),",
      },
      {
        find: "                                    h_flex().child(\n                                        Button::new(\"remote-cloudflare-copy\")\n                                            .ghost()\n                                            .small()\n                                            .icon(Icon::new(IconName::Copy))\n                                            .label(language::text(\n                                                cx,\n                                                \"settings.remote.cloudflare.copy\",\n                                            ))\n                                            .on_click(move |_, window, cx| {\n                                                cx.write_to_clipboard(ClipboardItem::new_string(\n                                                    link.clone(),\n                                                ));\n                                                window.push_notification(\n                                                    Notification::success(copied.clone()),\n                                                    cx,\n                                                );\n                                            }),\n                                    ),\n                                ),",
        replace: "                                    h_flex()\n                                        .gap_2()\n                                        .flex_wrap()\n                                        .child(\n                                            Button::new(\"remote-cloudflare-copy\")\n                                                .ghost()\n                                                .small()\n                                                .icon(Icon::new(IconName::Copy))\n                                                .label(language::text(\n                                                    cx,\n                                                    \"settings.remote.cloudflare.copy\",\n                                                ))\n                                                .on_click(move |_, window, cx| {\n                                                    cx.write_to_clipboard(ClipboardItem::new_string(\n                                                        link.clone(),\n                                                    ));\n                                                    window.push_notification(\n                                                        Notification::success(copied.clone()),\n                                                        cx,\n                                                    );\n                                                }),\n                                        )\n                                        .child(\n                                            Button::new(\"remote-cloudflare-test\")\n                                                .ghost()\n                                                .small()\n                                                .icon(Icon::new(IconName::Globe))\n                                                .label(language::text(\n                                                    cx,\n                                                    \"settings.remote.cloudflare.test\",\n                                                ))\n                                                .on_click(cx.listener(move |this, _, _, cx| {\n                                                    this.check_cloudflare_link(\n                                                        test_url.clone(),\n                                                        cx,\n                                                    );\n                                                })),\n                                        ),\n                                )\n                                .children(check),",
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/remote.rs",
    what: "The Cloudflare link test request",
    edits: [
      {
        find: "    fn check_phone_connection(&mut self, cx: &mut Context<Self>) {",
        replace: "    /// Requests the public phone link from this computer and reports the\n    /// HTTP status the phone page answered with.\n    fn check_cloudflare_link(&mut self, url: String, cx: &mut Context<Self>) {\n        if self\n            .remote\n            .cloudflare_check\n            .as_ref()\n            .is_some_and(|(tested, outcome)| *tested == url && outcome.is_none())\n        {\n            return;\n        }\n        self.remote.cloudflare_check = Some((url.clone(), None));\n        cx.spawn(async move |this, cx| {\n            let target = url.clone();\n            let outcome = cx\n                .background_executor()\n                .spawn(async move {\n                    let agent: ureq::Agent = crate::shared::http::config()\n                        .timeout_global(Some(std::time::Duration::from_secs(20)))\n                        .build()\n                        .into();\n                    match agent.get(&target).call() {\n                        Ok(response) => Ok(response.status().as_u16().to_string()),\n                        Err(ureq::Error::StatusCode(code)) => Ok(code.to_string()),\n                        Err(error) => Err(error.to_string()),\n                    }\n                })\n                .await;\n            let _ = this.update(cx, |this, cx| {\n                this.remote.cloudflare_check = Some((url, Some(outcome)));\n                cx.notify();\n            });\n        })\n        .detach();\n        cx.notify();\n    }\n\n    fn check_phone_connection(&mut self, cx: &mut Context<Self>) {",
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for the Cloudflare link test",
    edits: [
      {
        find: "  \"settings.remote.cloudflare.copy\": \"Copy link\",",
        replace: "  \"settings.remote.cloudflare.copy\": \"Copy link\",\n  \"settings.remote.cloudflare.test\": \"Test link\",\n  \"settings.remote.cloudflare.checking\": \"Testing the public link…\",\n  \"settings.remote.cloudflare.check_ok\": \"The public link works (HTTP {}).\",\n  \"settings.remote.cloudflare.check_bad\": \"The link answered HTTP {}. For a named tunnel, point Cloudflare's service at the phone-access port.\",\n  \"settings.remote.cloudflare.check_failed\": \"Could not reach the public link: {}\",",
      },
    ],
  },
];

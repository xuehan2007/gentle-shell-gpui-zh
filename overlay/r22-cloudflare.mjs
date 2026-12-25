// Cloudflare Tunnel stability: talk HTTP/2 to the edge (QUIC/UDP 7844 is
// often blocked or unstable), and bring the connector back when it exits on
// its own while the switch is still on.

export const R22_EDITS = [
  {
    file: "crates/app/src/features/remote/mod.rs",
    what: "Cloudflare Tunnel: HTTP/2 to the edge and restart on unexpected exit",
    edits: [
      {
        find: "        store: Option<PathBuf>,\n        child: Arc<Mutex<Option<Child>>>,\n        task: Option<Task<()>>,\n    }",
        replace: "        store: Option<PathBuf>,\n        child: Arc<Mutex<Option<Child>>>,\n        task: Option<Task<()>>,\n        /// Counts starts, so an old connector's exit does not restart a newer one.\n        generation: u64,\n    }",
      },
      {
        find: "            child: Arc::new(Mutex::new(None)),\n            task: None,\n        });",
        replace: "            child: Arc::new(Mutex::new(None)),\n            task: None,\n            generation: 0,\n        });",
      },
      {
        find: "        if settings.token.trim().is_empty() {\n            command.args([\"tunnel\", \"--url\", &format!(\"http://127.0.0.1:{port}\"), \"--no-autoupdate\"]);\n        } else {\n            command.args([\"tunnel\", \"run\"]).env(\"TUNNEL_TOKEN\", settings.token.trim());\n        }",
        replace: "        if settings.token.trim().is_empty() {\n            command.args([\n                \"tunnel\",\n                \"--protocol\",\n                \"http2\",\n                \"--url\",\n                &format!(\"http://127.0.0.1:{port}\"),\n                \"--no-autoupdate\",\n            ]);\n        } else {\n            command\n                .args([\"tunnel\", \"--protocol\", \"http2\", \"run\"])\n                .env(\"TUNNEL_TOKEN\", settings.token.trim());\n        }",
      },
      {
        find: "        let task = cx.spawn(async move |cx| {\n            while let Ok(line) = rx.recv().await {\n                if settings.token.trim().is_empty() && let Some(host) = cloudflare_host(&line) {\n                    cx.update(|cx| on_host(host, cx));\n                }\n            }\n            cx.update(|cx| set_status(Status::Exited, cx));\n        });",
        replace: "        let run = cx.update_global::<Cloudflare, _>(|state, _| {\n            state.generation += 1;\n            state.generation\n        });\n        let task = cx.spawn(async move |cx| {\n            while let Ok(line) = rx.recv().await {\n                if settings.token.trim().is_empty() && let Some(host) = cloudflare_host(&line) {\n                    cx.update(|cx| on_host(host, cx));\n                }\n            }\n            cx.update(|cx| exited(run, cx));\n        });",
      },
      {
        find: "    fn cloudflare_host(line: &str) -> Option<String> {",
        replace: "    /// The connector ended on its own: say so, and bring it back while the\n    /// switch is still on (a network change or an edge reset kills it).\n    fn exited(run: u64, cx: &mut App) {\n        if !get(cx).is_some_and(|state| state.generation == run) {\n            return;\n        }\n        set_status(Status::Exited, cx);\n        if !get(cx).is_some_and(|state| state.settings.enabled) {\n            return;\n        }\n        cx.spawn(async move |cx| {\n            cx.background_executor()\n                .timer(std::time::Duration::from_secs(2))\n                .await;\n            cx.update(|cx| {\n                if get(cx).is_some_and(|state| state.generation == run && state.settings.enabled)\n                {\n                    start(cx);\n                }\n            });\n        })\n        .detach();\n    }\n\n    fn cloudflare_host(line: &str) -> Option<String> {",
      },
    ],
  },
];

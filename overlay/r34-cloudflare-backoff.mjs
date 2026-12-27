// r34: Cloudflare Tunnel restart backoff. When the connector keeps dying
// (network/VPN flapping), restart with exponential backoff instead of a fixed
// 2 s so it does not hammer the edge; reset after a stable run.

export const R34_EDITS = [
  {
    file: "crates/app/src/features/remote/mod.rs",
    what: "Cloudflare Tunnel: exponential restart backoff and stability reset",
    edits: [
      {
        find: "        /// Counts starts, so an old connector's exit does not restart a newer one.\n        generation: u64,\n    }",
        replace: "        /// Counts starts, so an old connector's exit does not restart a newer one.\n        generation: u64,\n        /// Consecutive quick failures; backs off restarts up to 60 s.\n        restart_failures: u32,\n        /// When this connector started, to tell a stable run from a flap.\n        started_at: Option<std::time::Instant>,\n    }",
      },
      {
        find: "            child: Arc::new(Mutex::new(None)),\n            task: None,\n            generation: 0,\n        });",
        replace: "            child: Arc::new(Mutex::new(None)),\n            task: None,\n            generation: 0,\n            restart_failures: 0,\n            started_at: None,\n        });",
      },
      {
        find: "        let run = cx.update_global::<Cloudflare, _>(|state, _| {\n            state.generation += 1;\n            state.generation\n        });",
        replace: "        let run = cx.update_global::<Cloudflare, _>(|state, _| {\n            state.generation += 1;\n            state.started_at = Some(std::time::Instant::now());\n            state.generation\n        });",
      },
      {
        find: "    /// The connector ended on its own: say so, and bring it back while the\n    /// switch is still on (a network change or an edge reset kills it).\n    fn exited(run: u64, cx: &mut App) {\n        if !get(cx).is_some_and(|state| state.generation == run) {\n            return;\n        }\n        set_status(Status::Exited, cx);\n        if !get(cx).is_some_and(|state| state.settings.enabled) {\n            return;\n        }\n        cx.spawn(async move |cx| {\n            cx.background_executor()\n                .timer(std::time::Duration::from_secs(2))\n                .await;\n            cx.update(|cx| {\n                if get(cx).is_some_and(|state| state.generation == run && state.settings.enabled)\n                {\n                    start(cx);\n                }\n            });\n        })\n        .detach();\n    }",
        replace: "    /// The connector ended on its own: say so, and bring it back while the\n    /// switch is still on (a network change or an edge reset kills it). A run\n    /// that lived >= 60 s resets the backoff; quick deaths back off 2,4,8…60 s.\n    fn exited(run: u64, cx: &mut App) {\n        let delay = {\n            let Some(state) = get(cx) else { return };\n            if state.generation != run {\n                return;\n            }\n            let stable = state.started_at.is_some_and(|t| t.elapsed().as_secs() >= 60);\n            let failures = if stable { 0 } else { state.restart_failures.saturating_add(1) };\n            let secs = if stable { 2 } else { (2u64 << failures.min(5)).min(60) };\n            cx.update_global::<Cloudflare, _>(|state, _| state.restart_failures = failures);\n            std::time::Duration::from_secs(secs)\n        };\n        set_status(Status::Exited, cx);\n        if !get(cx).is_some_and(|state| state.settings.enabled) {\n            return;\n        }\n        cx.spawn(async move |cx| {\n            cx.background_executor().timer(delay).await;\n            cx.update(|cx| {\n                if get(cx).is_some_and(|state| state.generation == run && state.settings.enabled)\n                {\n                    start(cx);\n                }\n            });\n        })\n        .detach();\n    }",
      },
    ],
  },
];

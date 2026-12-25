// Follow-up fixes: usage fallback when the backend answers zeros, and the
// answer rate measured over model streaming time only.

export const FOLLOWUP_EDITS = [
  {
    file: "crates/app/src/features/usage/mod.rs",
    what: "When the backend's get_usage_stats answers all zeros, fall back to the session files",
    edits: [
      {
        find: "        match outcome {\n            ReadOutcome::UsageStats(stats) => {\n                self.shell_stats.answers.insert(range, stats);\n                self.ask_shell_stats(cx);\n            }\n            _ => self.stats_fallback(cx),\n        }",
        replace: "        match outcome {\n            // The Go backend answers a valid but empty shape today: when\n            // nothing was counted, read the session files instead of showing 0.\n            ReadOutcome::UsageStats(stats)\n                if stats.totals.messages == 0\n                    && stats.totals.total_tokens == 0\n                    && stats.by_model.is_empty() =>\n            {\n                self.stats_fallback(cx);\n            }\n            ReadOutcome::UsageStats(stats) => {\n                self.shell_stats.answers.insert(range, stats);\n                self.ask_shell_stats(cx);\n            }\n            _ => self.stats_fallback(cx),\n        }",
      },
    ],
  },
  {
    file: "crates/core/src/transcript.rs",
    what: "Measure tok/s over the turn's model streaming time, not the wall time tools take",
    edits: [
      {
        find: "    turn_started: Option<Instant>,\n    turn_output: u64,\n    turn_last: Option<(usize, Option<u64>)>,",
        replace: "    turn_started: Option<Instant>,\n    turn_output: u64,\n    turn_last: Option<(usize, Option<u64>)>,\n    /// Time the turn spent streaming model output (tools excluded).\n    turn_streamed: Duration,\n    /// When the current assistant message started streaming.\n    turn_message_started: Option<Instant>,",
      },
      {
        find: "            turn_started: None,\n            turn_output: 0,\n            turn_last: None,\n            stream_samples: Vec::new(),",
        replace: "            turn_started: None,\n            turn_output: 0,\n            turn_last: None,\n            turn_streamed: Duration::ZERO,\n            turn_message_started: None,\n            stream_samples: Vec::new(),",
      },
      {
        find: "            \"agent_start\" => {\n                self.running = true;\n                self.turn_started = Some(Instant::now());\n                self.turn_output = 0;\n                self.turn_last = None;\n            }",
        replace: "            \"agent_start\" => {\n                self.running = true;\n                self.turn_started = Some(Instant::now());\n                self.turn_output = 0;\n                self.turn_last = None;\n                self.turn_streamed = Duration::ZERO;\n                self.turn_message_started = None;\n            }",
      },
      {
        find: "                self.streaming = Some(self.items.len() - 1);\n                self.stream_samples.clear();",
        replace: "                self.streaming = Some(self.items.len() - 1);\n                self.turn_message_started = Some(Instant::now());\n                self.stream_samples.clear();",
      },
      {
        find: "        if self.turn_started.is_some() {\n            self.turn_output += parse_usage(&message[\"usage\"]).map_or(0, |u| u.output);\n            self.turn_last = Some((index, message[\"timestamp\"].as_u64()));\n        }",
        replace: "        if self.turn_started.is_some() {\n            self.turn_output += parse_usage(&message[\"usage\"]).map_or(0, |u| u.output);\n            self.turn_last = Some((index, message[\"timestamp\"].as_u64()));\n            if let Some(started) = self.turn_message_started.take() {\n                self.turn_streamed += started.elapsed();\n            }\n        }",
      },
      {
        find: "        let Some(started) = self.turn_started.take() else {\n            self.turn_output = 0;\n            self.turn_last = None;\n            return;\n        };\n        let output = std::mem::take(&mut self.turn_output);\n        let last = self.turn_last.take();\n        let elapsed = started.elapsed();\n        if elapsed.as_millis() < 50 {\n            return;\n        }\n        let secs = elapsed.as_secs_f64();",
        replace: "        let Some(started) = self.turn_started.take() else {\n            self.turn_output = 0;\n            self.turn_last = None;\n            self.turn_streamed = Duration::ZERO;\n            self.turn_message_started = None;\n            return;\n        };\n        let output = std::mem::take(&mut self.turn_output);\n        let last = self.turn_last.take();\n        let streamed = std::mem::take(&mut self.turn_streamed);\n        self.turn_message_started = None;\n        let elapsed = started.elapsed();\n        if elapsed.as_millis() < 50 {\n            return;\n        }\n        // tok/s covers only the time the model was streaming; a long bash\n        // tool call in the turn does not dilute it. Fall back to the wall\n        // time when no streaming was timed.\n        let secs = if streamed.as_millis() >= 50 {\n            streamed.as_secs_f64()\n        } else {\n            elapsed.as_secs_f64()\n        };",
      },
      {
        find: "        self.turn_started = None;\n        self.turn_output = 0;\n        self.turn_last = None;\n        self.stream_samples.clear();\n        self.dirty = Some(Dirty {\n            from: 0,\n            reset: true,\n        });",
        replace: "        self.turn_started = None;\n        self.turn_output = 0;\n        self.turn_last = None;\n        self.turn_streamed = Duration::ZERO;\n        self.turn_message_started = None;\n        self.stream_samples.clear();\n        self.dirty = Some(Dirty {\n            from: 0,\n            reset: true,\n        });",
      },
      {
        find: "        self.turn_started = None;\n        self.turn_output = 0;\n        self.turn_last = None;\n        self.stream_samples.clear();\n        self.running_shells = 0;",
        replace: "        self.turn_started = None;\n        self.turn_output = 0;\n        self.turn_last = None;\n        self.turn_streamed = Duration::ZERO;\n        self.turn_message_started = None;\n        self.stream_samples.clear();\n        self.running_shells = 0;",
      },
    ],
  },
];

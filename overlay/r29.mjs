// Local tab idle sleep: a tab on this computer whose session sits idle past
// the threshold (Settings › General, default 30 minutes, "never" allowed)
// asks this machine's server to hibernate it — its agent process stops, the
// conversation stays and the tab shows "Asleep". Unlike a server session on
// another machine, showing the tab does not wake it: only sending a message
// or answering does (the server wakes the agent for those).

export const R29_EDITS = [
  {
    file: "crates/app/src/features/session/sleep.rs",
    what: "Local idle sleep: the setting, the idle clock, the server ask and the ticker",
    edits: [
      {
        find: `use std::time::Duration;

use gpui_kit::*;
use serde_json::json;

use super::SessionView;
use super::state::BackendStatus;
use gentle_core::backend::Backend;
use gentle_core::hibernation::Sleep;`,
        replace: `use std::time::{Duration, Instant};

use gpui_kit::*;
use serde_json::json;

use super::SessionView;
use super::state::BackendStatus;
use gentle_core::backend::Backend;
use gentle_core::hibernation::Sleep;

/// The setting key in the app's \`settings.json\`: minutes a local tab may sit
/// idle before its agent is put to sleep; 0 never sleeps it.
pub const LOCAL_IDLE_KEY: &str = "localIdleSleepMinutes";
/// How long a local tab sits idle before it sleeps when the setting is
/// absent: the server's own default.
pub const LOCAL_IDLE_DEFAULT_MINUTES: u64 = 30;
/// How long a refused or unanswered sleep ask waits before asking again.
const LOCAL_SLEEP_RETRY: Duration = Duration::from_secs(120);
/// How often a tab looks whether it sat idle past the threshold.
const LOCAL_SLEEP_STEP: Duration = Duration::from_secs(20);

/// Minutes a local tab may sit idle before it sleeps (\`settings.json\`).
pub fn local_idle_minutes() -> u64 {
    crate::shared::themes::store_path()
        .and_then(|path| crate::shared::themes::read_key(&path, LOCAL_IDLE_KEY))
        .and_then(|value| value.as_u64())
        .unwrap_or(LOCAL_IDLE_DEFAULT_MINUTES)
}

/// Save the idle-sleep threshold (0: never) and give it to this machine's
/// server, whose own sweep follows it.
pub fn set_local_idle_minutes(minutes: u64, cx: &mut App) {
    if let Some(path) = crate::shared::themes::store_path()
        && let Err(err) = crate::shared::themes::write_key(
            &path,
            LOCAL_IDLE_KEY,
            serde_json::Value::from(minutes),
        )
    {
        eprintln!("gentle-shell-gpui: could not save {LOCAL_IDLE_KEY}: {err}");
    }
    crate::features::remote::set_idle_timeout(
        gentle_core::remote_machines::THIS_MACHINE,
        minutes.saturating_mul(60),
        cx,
    );
    cx.refresh_windows();
}`,
      },
      {
        find: `    pub(crate) fn set_asleep(&mut self, asleep: bool, cx: &mut Context<Self>) {
        if self.asleep == asleep {
            return;
        }
        self.asleep = asleep;
        self.waking = None;
        cx.notify();
    }`,
        replace: `    pub(crate) fn set_asleep(&mut self, asleep: bool, cx: &mut Context<Self>) {
        if self.asleep == asleep {
            return;
        }
        self.asleep = asleep;
        self.waking = None;
        // Awake again: its idle clock starts over, so it doesn't go back to
        // sleep at once.
        if !asleep {
            self.local_activity = Instant::now();
        }
        self.local_sleep_asked = None;
        cx.notify();
    }`,
      },
      {
        find: `        if !self.wake_asked && self.sleep().wakes_on_show() {
            self.ask_to_wake(cx);
        }
    }`,
        replace: `        // A local tab stays asleep while it is shown: only a message or an
        // answer wakes it (its server wakes the agent for those).
        if self.local_tab() {
            return;
        }
        if !self.wake_asked && self.sleep().wakes_on_show() {
            self.ask_to_wake(cx);
        }
    }`,
      },
      {
        find: `        let attempt = self.start_waking(cx);
        self.request(json!({"type": "get_state"}), cx, move |this, result, _| {
            if this.wake_attempt != attempt {
                return;
            }
            this.waking = None;
            if let Some(state) = this.report(result) {
                this.apply_state(&state);
            }
        });
    }
}`,
        replace: `        let attempt = self.start_waking(cx);
        self.request(json!({"type": "get_state"}), cx, move |this, result, _| {
            if this.wake_attempt != attempt {
                return;
            }
            this.waking = None;
            if let Some(state) = this.report(result) {
                this.apply_state(&state);
            }
        });
    }

    /// A local tab: its session is this machine's server's, so its agent can
    /// be put to sleep and woken there (another machine's tab, or one with a
    /// WSL or container process of its own, is left alone).
    pub(super) fn local_tab(&self) -> bool {
        self.remote.is_none() && self.served.is_some() && !self.runs_its_own()
    }

    /// Wake the idle clock: a message sent, an answer given, or something
    /// the backend said. A sleep ask waiting to be made is dropped too.
    pub(super) fn touch_idle(&mut self) {
        self.local_activity = Instant::now();
        self.local_sleep_asked = None;
    }

    /// Whether the tab may not be put to sleep now: something running,
    /// waiting for an answer, or working in the background (the server's own
    /// rule, \`crates/server/src/host.rs::hibernate_refusal\`).
    fn local_sleep_refused(&self) -> bool {
        if self.busy() || self.transcript.shells_running() || self.active_shell.is_some() {
            return true;
        }
        if self.needs_you()
            || self.fork_pending
            || self.checking_files
            || self.credentials_reload.is_some()
        {
            return true;
        }
        if self.backend.restart_pending || self.awaiting_workspace_snapshot || self.reconnecting {
            return true;
        }
        if self.desktop.voice().recording() {
            return true;
        }
        let resources = self.resources();
        resources.agents_running > 0 || resources.jobs_running > 0
    }

    /// Put the local tab to sleep once it sat idle past the threshold with
    /// nothing to do: the server hibernates the session (its agent stops),
    /// the conversation stays, and a message or an answer wakes it again.
    pub(super) fn local_idle_tick(&mut self, cx: &mut Context<Self>) {
        if !self.local_tab() || self.asleep || !self.backend.is_ready() {
            return;
        }
        let minutes = local_idle_minutes();
        if minutes == 0 {
            return;
        }
        if self.local_activity.elapsed() < Duration::from_secs(minutes.saturating_mul(60)) {
            return;
        }
        if let Some(asked) = self.local_sleep_asked
            && asked.elapsed() < LOCAL_SLEEP_RETRY
        {
            return;
        }
        if self.local_sleep_refused() {
            return;
        }
        let Some(served) = self.served.clone() else {
            return;
        };
        self.local_sleep_asked = Some(Instant::now());
        if let Err(error) = crate::features::remote::hibernate_session(
            gentle_core::remote_machines::THIS_MACHINE,
            &served,
            cx,
        ) {
            eprintln!("gentle-shell-gpui: could not put session {served} to sleep: {error}");
        }
    }

    /// Watch the tab's idleness while it lives.
    pub(super) fn watch_local_idle(&mut self, cx: &mut Context<Self>) {
        self._local_sleep_ticker = cx.spawn(async move |this, cx| {
            loop {
                cx.background_executor().timer(LOCAL_SLEEP_STEP).await;
                let alive = this
                    .update(cx, |this, cx| this.local_idle_tick(cx))
                    .is_ok();
                if !alive {
                    break;
                }
            }
        });
    }

    /// Whether the tab stays asleep while shown: a local tab whose session
    /// sleeps on this machine's server shows its conversation from the
    /// session file and wakes only for a message or an answer.
    pub(super) fn stays_asleep(&self, cx: &App) -> bool {
        self.local_tab() && self.listed_asleep(cx)
    }
}`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/mod.rs",
    what: "Local idle sleep state: the clock, the sleep ask and its ticker",
    edits: [
      {
        find: `mod reads;
mod rpc;
mod sleep;
mod state;`,
        replace: `mod reads;
mod rpc;
pub mod sleep;
mod state;`,
      },
      {
        find: `    /// The tab asked this show to wake it: showing it again asks anew, and no
    /// frame of the same show asks twice.
    wake_asked: bool,`,
        replace: `    /// The tab asked this show to wake it: showing it again asks anew, and no
    /// frame of the same show asks twice.
    wake_asked: bool,
    /// Last activity of a local tab (a message, an answer, something its
    /// backend said): its idle-sleep clock starts here (\`sleep.rs\`).
    local_activity: std::time::Instant,
    /// When the tab last asked its server to sleep it; a refused or
    /// unanswered ask waits before it is made again.
    local_sleep_asked: Option<std::time::Instant>,
    /// A message the person sent while the tab slept unstarted, sent once
    /// its backend is up (\`run_pending_actions\`).
    pending_local_send: Option<(String, Vec<attachments::Attachment>)>,
    /// Checks local idleness and puts the session to sleep (\`sleep.rs\`).
    _local_sleep_ticker: Task<()>,`,
      },
      {
        find: `            waking: None,
            wake_attempt: 0,
            wake_asked: false,`,
        replace: `            waking: None,
            wake_attempt: 0,
            wake_asked: false,
            local_activity: std::time::Instant::now(),
            local_sleep_asked: None,
            pending_local_send: None,
            _local_sleep_ticker: Task::ready(()),`,
      },
      {
        find: `        if start_now {
            this.ensure_started(window, cx);
        }
        this
    }`,
        replace: `        this.watch_local_idle(cx);
        if start_now {
            this.ensure_started(window, cx);
        }
        this
    }`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/lifecycle.rs",
    what: "Local sleep: showing a sleeping tab does not start it, sending wakes it, and its pending message goes out once up",
    edits: [
      {
        find: `    pub fn ensure_started(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.backend.started {
            return;
        }
        self.start(window, cx);
        self.animate_banner(cx);
    }`,
        replace: `    pub fn ensure_started(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.backend.started {
            return;
        }
        // A local tab whose session sleeps on this machine's server shows its
        // conversation from the session file: showing it does not wake the
        // agent, only a message or an answer does (\`sleep.rs\`).
        if self.stays_asleep(cx) {
            if self.backend.preload == Preload::Off
                && let Some(file) = self
                    .served_file
                    .clone()
                    .or_else(|| self.backend.pending_session.clone())
            {
                self.preload_session(file, cx);
            }
            return;
        }
        self.start(window, cx);
        self.animate_banner(cx);
    }

    /// Start a local tab the person wrote to: the start attaches to its
    /// session on this machine's server, which wakes its agent again.
    pub(super) fn wake_local(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.start(window, cx);
        self.animate_banner(cx);
    }`,
      },
      {
        find: `        self.asleep = false;
        self.waking = None;
        self.backend.after_setup = false;`,
        replace: `        self.asleep = false;
        self.waking = None;
        self.touch_idle();
        self.backend.after_setup = false;`,
      },
      {
        find: `                this.backend.status = BackendStatus::Ready(link);
                this.backend.startup.spawned(resolved, spawned_at);
                this.runs_on = Some(runs_on);`,
        replace: `                this.backend.status = BackendStatus::Ready(link);
                this.backend.startup.spawned(resolved, spawned_at);
                this.runs_on = Some(runs_on);
                this.touch_idle();`,
      },
      {
        find: `        if let Some(prompt) = self.backend.pending_prompt.take() {
            self.run_text(prompt, cx);
        }
    }`,
        replace: `        if let Some(prompt) = self.backend.pending_prompt.take() {
            self.run_text(prompt, cx);
        }
        if let Some((text, images)) = self.pending_local_send.take() {
            self.send_prompt_with(text, images, cx);
        }
    }`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/events.rs",
    what: "Local sleep: backend messages and answers wake the idle clock",
    edits: [
      {
        find: `    fn handle(&mut self, incoming: Incoming, window: &mut Window, cx: &mut Context<Self>) {
        match incoming {`,
        replace: `    fn handle(&mut self, incoming: Incoming, window: &mut Window, cx: &mut Context<Self>) {
        self.touch_idle();
        match incoming {`,
      },
      {
        find: `        let Some(dialog) = self.extension.dialogs.remove(index) else {
            return;
        };
        if let Some(link) = self.link()`,
        replace: `        let Some(dialog) = self.extension.dialogs.remove(index) else {
            return;
        };
        self.touch_idle();
        if let Some(link) = self.link()`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/rpc.rs",
    what: "Local sleep: prompts and snapshots wake the idle clock; a prompt on a sleeping tab starts it and waits",
    edits: [
      {
        find: `    fn send_prompt_as(
        &mut self,
        text: String,
        images: Vec<attachments::Attachment>,
        steer: bool,
        cx: &mut Context<Self>,
    ) {
        let command = attachments::prompt_command(&text, &images, steer);`,
        replace: `    fn send_prompt_as(
        &mut self,
        text: String,
        images: Vec<attachments::Attachment>,
        steer: bool,
        cx: &mut Context<Self>,
    ) {
        // A local tab whose session sleeps unstarted wakes for this message:
        // the start attaches to its server's session, which wakes its agent,
        // and the prompt goes out once the snapshot is in.
        if self.link().is_none() {
            if self.stays_asleep(cx) {
                self.touch_idle();
                self.pending_local_send = Some((text, images));
                self.in_window(cx, |this, window, cx| this.wake_local(window, cx));
            }
            return;
        }
        self.touch_idle();
        let command = attachments::prompt_command(&text, &images, steer);`,
      },
      {
        find: `            return;
        }
        self.reconnecting = false;
        self.waking = None;`,
        replace: `            return;
        }
        self.touch_idle();
        self.reconnecting = false;
        self.waking = None;`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/submit.rs",
    what: "Local sleep: sending wakes a sleeping local tab and sends what was typed once it is up",
    edits: [
      {
        find: `        let typed = self.composer.read(cx).value().trim().to_string();
        let shell = typed.starts_with('!');
        let text = attachments::expand(&typed, &self.pasted);
        if self.link().is_none() {
            return;
        }
        self.composer
            .update(cx, |state, cx| state.set_value("", window, cx));
        self.prompt_history.record(&text);
        let pasted = !std::mem::take(&mut self.pasted).is_empty();
        self.list.scroll_to_end();`,
        replace: `        let typed = self.composer.read(cx).value().trim().to_string();
        let shell = typed.starts_with('!');
        let text = attachments::expand(&typed, &self.pasted);
        if self.link().is_none() {
            // A local tab whose session sleeps unstarted wakes for this
            // message: its start attaches to the session, which starts its
            // agent again, and what was typed goes out once it is up.
            if self.stays_asleep(cx) {
                self.composer
                    .update(cx, |state, cx| state.set_value("", window, cx));
                self.prompt_history.record(&text);
                let pasted = !std::mem::take(&mut self.pasted).is_empty();
                self.list.scroll_to_end();
                if shell {
                    self.backend.pending_prompt = Some(text);
                } else if self.attachments.is_empty()
                    && self.files.is_empty()
                    && !pasted
                    && self.intercept(&text, cx)
                {
                    cx.notify();
                    return;
                } else {
                    let images = std::mem::take(&mut self.attachments);
                    let files = std::mem::take(&mut self.files);
                    let message = self.prompt_message(&text, &files);
                    self.pending_local_send = Some((message, images));
                }
                self.touch_idle();
                self.wake_local(window, cx);
                cx.notify();
            }
            return;
        }
        self.touch_idle();
        self.composer
            .update(cx, |state, cx| state.set_value("", window, cx));
        self.prompt_history.record(&text);
        let pasted = !std::mem::take(&mut self.pasted).is_empty();
        self.list.scroll_to_end();`,
      },
      {
        find: `        if command.is_empty() {
            return;
        }
        let index = self.live_transcript().start_shell(command.clone());`,
        replace: `        if command.is_empty() {
            return;
        }
        self.touch_idle();
        let index = self.live_transcript().start_shell(command.clone());`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view.rs",
    what: "Local sleep: no starting spinner or stopped card over a sleeping local tab",
    edits: [
      {
        find: `    fn render_backend_state(&self, cx: &mut Context<Self>) -> Option<AnyElement> {
        // A backend that couldn't start is tried again; one that stopped is
        // restarted on the tab's conversation.`,
        replace: `    fn render_backend_state(&self, cx: &mut Context<Self>) -> Option<AnyElement> {
        // A local tab whose session sleeps on this machine's server shows its
        // conversation from the session file: no spinner, no stopped card.
        if self.asleep && self.remote.is_none() && self.served.is_some() {
            return None;
        }
        // A backend that couldn't start is tried again; one that stopped is
        // restarted on the tab's conversation.`,
      },
    ],
  },
  {
    file: "crates/app/src/features/remote/machines.rs",
    what: "Ask this machine's server to hibernate a local session, and let this app's idle-sleep setting govern it",
    edits: [
      {
        find: `    connection
        .send(&pi_rpc::remote::relay::close_undoable(session, secs))
        .map_err(|err| format!("{err:#}"))?;
    // Hidden now, not once the server says so: no detached row between.
    let asleep = listed_asleep(&machine.sessions, &machine.closed, session);
    machine.sessions.retain(|listed| listed.id != session);
    machine.closed.push((session.to_string(), asleep));
    cx.refresh_windows();
    Ok(())
}`,
        replace: `    connection
        .send(&pi_rpc::remote::relay::close_undoable(session, secs))
        .map_err(|err| format!("{err:#}"))?;
    // Hidden now, not once the server says so: no detached row between.
    let asleep = listed_asleep(&machine.sessions, &machine.closed, session);
    machine.sessions.retain(|listed| listed.id != session);
    machine.closed.push((session.to_string(), asleep));
    cx.refresh_windows();
    Ok(())
}

/// Put the session \`session\` on the machine whose key is \`fingerprint\` to
/// sleep: its agent stops, the conversation stays, and the session stays
/// listed asleep until a client writes to it or attaches. A server that
/// refuses (a running turn, background work, a question) changes nothing,
/// and its answer carries \`id\`, so the refusal is dropped here.
pub fn hibernate_session(fingerprint: &str, session: &str, cx: &mut App) -> Result<(), String> {
    use std::sync::atomic::{AtomicU64, Ordering};
    static NEXT: AtomicU64 = AtomicU64::new(1);
    let machine = machine(fingerprint, cx).ok_or(GONE)?;
    let connection = machine
        .connection
        .as_ref()
        .ok_or("That machine isn't connected right now.")?;
    let mut message = pi_rpc::remote::relay::hibernate(session);
    message["id"] = json!(format!(
        "sleep-{}",
        NEXT.fetch_add(1, Ordering::Relaxed)
    ));
    connection.send(&message).map_err(|err| format!("{err:#}"))
}`,
      },
      {
        find: `    // The relay advertises this only to the server's owner. Transport
    // (local, SSH or tailnet) alone does not grant that role.
    machine.idle_timeout = wire::supports_idle_timeout(hello).then(IdleTimeout::default);`,
        replace: `    // The relay advertises this only to the server's owner. Transport
    // (local, SSH or tailnet) alone does not grant that role.
    let idle_timeout_supported = wire::supports_idle_timeout(hello);
    machine.idle_timeout = idle_timeout_supported.then(IdleTimeout::default);`,
      },
      {
        find: `    request_idle_timeout(fingerprint, None, cx);
    refresh_bots(fingerprint, cx);`,
        replace: `    // This app's own idle-sleep setting governs this machine's server too, so
    // its sweep never sleeps a local tab sooner than the setting says.
    if fingerprint == remote_machines::THIS_MACHINE && idle_timeout_supported {
        let minutes = crate::features::session::sleep::local_idle_minutes();
        request_idle_timeout(fingerprint, Some(minutes.saturating_mul(60)), cx);
    } else {
        request_idle_timeout(fingerprint, None, cx);
    }
    refresh_bots(fingerprint, cx);`,
      },
    ],
  },
  {
    file: "crates/app/src/features/remote/mod.rs",
    what: "Export hibernate_session",
    edits: [
      {
        find: `pub(crate) use machines::{
    AssignmentDelivery, AssignmentHistory, AssignmentRun, BotCreateError, IdleTimeout,
    close_detached_terminal, create_bot, follow_shell_folders, login_target, refresh_assignments,`,
        replace: `pub(crate) use machines::{
    AssignmentDelivery, AssignmentHistory, AssignmentRun, BotCreateError, IdleTimeout,
    close_detached_terminal, create_bot, follow_shell_folders, hibernate_session, login_target,
    refresh_assignments,`,
      },
    ],
  },
  {
    file: "crates/app/src/features/settings/pages/general.rs",
    what: "Settings › General: the idle-sleep threshold picker",
    edits: [
      {
        find: `use gpui_kit::component::input::Input;
use gpui_kit::component::{Icon, h_flex, v_flex};`,
        replace: `use gpui_kit::component::input::Input;
use gpui_kit::component::menu::{DropdownMenu as _, PopupMenuItem};
use gpui_kit::component::{Icon, h_flex, v_flex};`,
      },
      {
        find: `pub(super) fn tray(cx: &mut Context<SettingsView>) -> Div {
    v_flex().gap_3().child(
        section_described(
            IconName::Bell,
            language::text(cx, "settings.nav.general.tray"),
            language::text(cx, "settings.nav.general.tray.description"),
        )
        .child(setting(
            language::text(cx, "settings.tray.close_to_tray"),
            Some(language::text(cx, "settings.tray.close_to_tray.hint").into()),
            switch(
                "tray-close-to-tray",
                crate::platform::tray::enabled(),
                cx.listener(|_, on: &bool, _, cx| {
                    crate::platform::tray::set_enabled(*on);
                    cx.refresh_windows();
                }),
            ),
        )),
    )
}`,
        replace: `pub(super) fn tray(cx: &mut Context<SettingsView>) -> Div {
    v_flex()
        .gap_3()
        .child(
            section_described(
                IconName::Bell,
                language::text(cx, "settings.nav.general.tray"),
                language::text(cx, "settings.nav.general.tray.description"),
            )
            .child(setting(
                language::text(cx, "settings.tray.close_to_tray"),
                Some(language::text(cx, "settings.tray.close_to_tray.hint").into()),
                switch(
                    "tray-close-to-tray",
                    crate::platform::tray::enabled(),
                    cx.listener(|_, on: &bool, _, cx| {
                        crate::platform::tray::set_enabled(*on);
                        cx.refresh_windows();
                    }),
                ),
            )),
        )
        .child(idle_sleep_section(cx))
}

/// The idle-sleep thresholds offered, in minutes (0: never).
const IDLE_SLEEP_MINUTES: [u64; 6] = [0, 5, 15, 30, 60, 120];

fn idle_sleep_label(minutes: u64, cx: &App) -> String {
    if minutes == 0 {
        return language::text(cx, "settings.remote.idle_timeout.off");
    }
    if minutes >= 120 {
        return language::text(cx, "settings.remote.idle_timeout.two_hours");
    }
    language::text(cx, "settings.remote.idle_timeout.minutes")
        .replace("{}", &minutes.to_string())
}

/// Configuration › General: local tabs put their agent to sleep when idle.
fn idle_sleep_section(cx: &mut Context<SettingsView>) -> Div {
    let current = crate::features::session::sleep::local_idle_minutes();
    let label = idle_sleep_label(current, cx);
    let picker = ActionButton::new("local-idle-sleep")
        .ghost()
        .small()
        .dropdown_caret(true)
        .label(label)
        .dropdown_menu(move |menu, _, cx| {
            IDLE_SLEEP_MINUTES
                .into_iter()
                .fold(menu, |menu, minutes| {
                    let label = idle_sleep_label(minutes, cx);
                    menu.item(
                        PopupMenuItem::element(move |_, _| div().child(label.clone()))
                            .checked(minutes == current)
                            .on_click(move |_, _, cx| {
                                crate::features::session::sleep::set_local_idle_minutes(
                                    minutes, cx,
                                );
                            }),
                    )
                })
        })
        .into_any_element();
    v_flex().gap_3().child(
        section_described(
            IconName::Moon,
            language::text(cx, "settings.sleep.section.title"),
            language::text(cx, "settings.sleep.section.description"),
        )
        .child(setting(
            language::text(cx, "settings.sleep.after.title"),
            Some(language::text(cx, "settings.sleep.after.hint").into()),
            picker,
        )),
    )
}`,
      },
    ],
  },
  {
    file: "crates/core/locales/en.json",
    what: "English keys for the idle-sleep setting",
    edits: [
      {
        find: `  "settings.tray.close_to_tray.hint": "With this on, X hides the window and the app keeps running. Right-click the tray icon to show the window again or quit.",`,
        replace: `  "settings.tray.close_to_tray.hint": "With this on, X hides the window and the app keeps running. Right-click the tray icon to show the window again or quit.",
  "settings.sleep.section.title": "Idle session sleep",
  "settings.sleep.section.description": "Local tabs put their agent to sleep after sitting idle, and wake it only when you send a message or answer a question.",
  "settings.sleep.after.title": "Sleep after",
  "settings.sleep.after.hint": "Applies to tabs on this computer. Switching to a tab does not wake it; sending a message does.",`,
      },
    ],
  },
];

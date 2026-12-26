// Fix local idle-sleep UX: a sleeping local tab kept its composer disabled
// (and showed "No model") because the backend isn't started while asleep, so
// there was no way to type a message and wake it. Now a sleeping local tab
// keeps the composer, attachments and send enabled (sending wakes it through
// the existing pending_local_send path) and shows the provisional default
// model instead of "No model".

export const R32_EDITS = [
  {
    file: "crates/app/src/features/session/view/composer.rs",
    what: "Composer stays usable on a sleeping local tab so a message can wake it",
    edits: [
      {
        find: `        let busy = self.busy();
        let ready = self.backend.is_ready();
        let style = crate::features::session::input_style::style(cx);`,
        replace: `        let busy = self.busy();
        // A sleeping local tab has no backend link until it wakes, but the
        // composer must stay usable: sending a message wakes it (its prompt is
        // queued in pending_local_send and goes out once the backend is up).
        let ready = self.backend.is_ready() || self.stays_asleep(cx);
        let style = crate::features::session::input_style::style(cx);`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/submit.rs",
    what: "Attached-file check accepts a sleeping local tab as able to send",
    edits: [
      {
        find: `                let ready = this.link().is_some();
                let exists = |path: &Path| there.get(path).copied().unwrap_or(true);`,
        replace: `                let ready = this.link().is_some() || this.stays_asleep(cx);
                let exists = |path: &Path| there.get(path).copied().unwrap_or(true);`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/lifecycle.rs",
    what: "Read the provisional default model while a local tab sleeps",
    edits: [
      {
        find: `                self.preload_session(file, cx);
            }
            return;
        }
        self.start(window, cx);`,
        replace: `                self.preload_session(file, cx);
            }
            self.read_provisional_model(cx);
            return;
        }
        self.start(window, cx);`,
      },
      {
        find: `    fn read_provisional_model(&mut self, cx: &mut Context<Self>) {`,
        replace: `    pub(super) fn read_provisional_model(&mut self, cx: &mut Context<Self>) {`,
      },
    ],
  },
  {
    file: "crates/app/src/features/session/view/model_picker.rs",
    what: "Model picker shows the provisional default instead of 'No model' while asleep",
    edits: [
      {
        find: `        let provisional = match self.backend.status {
            BackendStatus::Starting | BackendStatus::Ready(_) if self.models.current.is_none() => {
                self.models.provisional.shown()
            }
            _ => None,
        };`,
        replace: `        let provisional = match self.backend.status {
            BackendStatus::Starting | BackendStatus::Ready(_) if self.models.current.is_none() => {
                self.models.provisional.shown()
            }
            _ if self.models.current.is_none() && self.stays_asleep(cx) => {
                self.models.provisional.shown()
            }
            _ => None,
        };`,
      },
    ],
  },
];

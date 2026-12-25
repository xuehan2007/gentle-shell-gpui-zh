//! Smooth wheel scrolling: a wheel delta moves a target offset and each frame
//! eases the shown offset toward it instead of jumping. The app setting is
//! `smoothScroll` in `settings.json`, on when missing.

use std::sync::atomic::{AtomicBool, Ordering};

use gpui_kit::*;

/// The setting's key in the app's `settings.json`.
pub const KEY: &str = "smoothScroll";

static ON: AtomicBool = AtomicBool::new(true);

/// Whether smooth scrolling is on.
pub fn enabled() -> bool {
    ON.load(Ordering::Relaxed)
}

/// Read the saved choice at startup.
pub fn init() {
    let on = crate::shared::themes::store_path()
        .and_then(|path| crate::shared::themes::read_key(&path, KEY))
        .and_then(|value| value.as_bool())
        .unwrap_or(true);
    ON.store(on, Ordering::Relaxed);
}

/// Turn smooth scrolling on or off and remember it.
pub fn set_enabled(on: bool) {
    ON.store(on, Ordering::Relaxed);
    if let Some(path) = crate::shared::themes::store_path()
        && let Err(err) = crate::shared::themes::write_key(&path, KEY, serde_json::Value::Bool(on))
    {
        eprintln!("gentle-shell-gpui: could not save the smoothScroll setting: {err}");
    }
}

/// The share of the remaining distance one frame covers (ease-out).
const EASE: f32 = 0.24;
/// The most one frame moves, in pixels.
const CRUISE: f32 = 420.;
/// Under this many pixels the offset lands on the target.
const LAND: f32 = 0.5;

/// One scroll area's eased offset: where it shows and where the wheel asked
/// it to go, both in pixels scrolled down from the top.
#[derive(Debug, Clone, Copy, Default)]
pub struct Smooth {
    shown: f32,
    target: f32,
    moving: bool,
}

impl Smooth {
    pub fn new() -> Self {
        Self::default()
    }

    /// The offset the area shows now, in pixels down.
    pub fn shown(&self) -> f32 {
        self.shown
    }

    /// Whether a frame is still owed.
    pub fn moving(&self) -> bool {
        self.moving
    }

    /// Adopt an offset the area moved to by other means (keyboard, a click).
    pub fn reset(&mut self, offset: f32) {
        self.shown = if offset.is_finite() { offset.max(0.) } else { 0. };
        self.target = self.shown;
        self.moving = false;
    }

    /// A wheel delta (down positive), kept in `0..=max`. A `max` below
    /// zero (an area not laid out yet) or a NaN delta leaves the offset
    /// alone: `clamp` panics when `min > max` or either is NaN. At an edge
    /// a wheel that pushes outward changes nothing: no animation runs, so
    /// the area never bounces back against the edge.
    pub fn wheel(&mut self, down: f32, max: f32) {
        let max = if max.is_finite() { max.max(0.) } else { 0. };
        if !down.is_finite() || max <= 0. {
            return;
        }
        if !self.shown.is_finite() || !self.target.is_finite() {
            self.shown = 0.;
            self.target = 0.;
        }
        let next = (self.target + down).clamp(0., max);
        self.shown = self.shown.clamp(0., max);
        // At the top or bottom an outward wheel clamps the target to where it
        // already is: no animation starts, so the view never snaps back.
        if (next - self.target).abs() < 0.01 {
            self.target = next;
            self.moving = false;
            return;
        }
        self.target = next;
        self.moving = true;
    }

    /// Advance one frame; returns the offset to show and whether more frames
    /// follow.
    pub fn step(&mut self, max: f32) -> (f32, bool) {
        let max = if max.is_finite() { max.max(0.) } else { 0. };
        self.target = if self.target.is_finite() { self.target.clamp(0., max) } else { 0. };
        self.shown = if self.shown.is_finite() { self.shown.clamp(0., max) } else { 0. };
        let remaining = self.target - self.shown;
        if remaining.abs() < LAND {
            self.shown = self.target;
            self.moving = false;
            return (self.shown, false);
        }
        let step = (remaining * EASE).clamp(-CRUISE, CRUISE);
        self.shown += step;
        (self.shown, self.moving)
    }

    /// Stop where it shows.
    pub fn stop(&mut self) {
        self.target = self.shown;
        self.moving = false;
    }
}

/// A wheel event's downward delta in pixels.
pub fn wheel_down(event: &ScrollEvent, window: &Window) -> f32 {
    -f32::from(event.delta.pixel_delta(window.line_height()).y)
}

/// Ease `handle` one frame toward `smooth`'s target. Returns whether another
/// frame is owed.
pub fn step_handle(handle: &ScrollHandle, smooth: &mut Smooth) -> bool {
    // Nothing to ease: the offset the area has now (wheel with smooth
    // scrolling off, keyboard, scrollbar drag) is the truth. Adopt it and
    // leave the area alone.
    if !smooth.moving() {
        sync_handle(handle, smooth);
        return false;
    }
    let max = f32::from(handle.max_offset().y).max(0.);
    let (shown, more) = smooth.step(max);
    handle.set_offset(point(px(0.), px(-shown)));
    more
}

/// Sync `smooth` with `handle`'s offset when no animation is running, so a
/// keyboard scroll or scrollbar drag is the starting point of the next wheel.
pub fn sync_handle(handle: &ScrollHandle, smooth: &mut Smooth) {
    if !smooth.moving() {
        smooth.reset(-f32::from(handle.offset().y));
    }
}

/// Sync `smooth` with a list's offset when no animation runs.
pub fn sync_list(state: &ListState, smooth: &mut Smooth) {
    if !smooth.moving() {
        smooth.reset(-f32::from(state.scroll_px_offset_for_scrollbar().y));
    }
}

/// A wheel event on the transcript's list: the list scrolled natively before
/// the bubble handler ran. Undo only the distance it actually moved — at an
/// edge the native move is 0 and undoing the requested delta would throw the
/// list away from the edge (the bounce seen at the top and bottom) — then
/// feed the requested delta to the eased target.
pub fn adopt_native_list(state: &ListState, smooth: &mut Smooth, down: f32) {
    if !down.is_finite() || down == 0. {
        return;
    }
    let current = -f32::from(state.scroll_px_offset_for_scrollbar().y);
    let base = if smooth.shown().is_finite() { smooth.shown() } else { 0. };
    let moved = if current.is_finite() { current - base } else { 0. };
    if moved.abs() > 0.01 {
        state.scroll_by(px(-moved));
    }
    let max = f32::from(state.max_offset_for_scrollbar().y);
    smooth.reset(base);
    smooth.wheel(down, max);
}

/// One frame of the transcript list's eased offset; returns whether another
/// frame is owed.
pub fn step_list(state: &ListState, smooth: &mut Smooth) -> bool {
    // Nothing to ease: the list's own offset (wheel with smooth scrolling
    // off, keyboard, scrollbar drag, new output) is the truth. A stale
    // `shown` used to pull the list back to it on every frame, which made
    // scrolling and the scrollbar dead and bounced the list to the top.
    if !smooth.moving() {
        sync_list(state, smooth);
        return false;
    }
    let max = f32::from(state.max_offset_for_scrollbar().y);
    let (shown, more) = smooth.step(max);
    // Absolute position, not a delta from a re-read offset: the offset the
    // list reports while it follows its tail is an estimate, and easing
    // against it threw the list back up when the estimate moved.
    state.set_offset_from_scrollbar(point(px(0.), px(-shown)));
    more
}

/// A wheel event on a `ScrollHandle` area: eased when smooth scrolling is on,
/// applied at once when it is off.
pub fn wheel_handle(
    handle: &ScrollHandle,
    smooth: &mut Smooth,
    event: &ScrollEvent,
    window: &mut Window,
) {
    let down = wheel_down(event, window);
    if down == 0. || !down.is_finite() {
        return;
    }
    let max = f32::from(handle.max_offset().y).max(0.);
    if enabled() {
        sync_handle(handle, smooth);
        smooth.wheel(down, max);
    } else {
        let max = if max.is_finite() { max.max(0.) } else { 0. };
        let current = -f32::from(handle.offset().y);
        if !current.is_finite() || max <= 0. {
            return;
        }
        let next = (current + down).clamp(0., max);
        handle.set_offset(point(px(0.), px(-next)));
    }
    // Nothing else notifies after a wheel event: without this the new offset
    // (and the first eased frame) is never drawn.
    window.refresh();
}

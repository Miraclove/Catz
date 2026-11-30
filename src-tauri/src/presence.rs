use std::time::{Duration, Instant};

use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Side {
    Left,
    Right,
}

#[derive(Clone, Copy, Debug, Serialize)]
pub(crate) struct ScreenEdge {
    pub side: Side,
    pub x: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct DesktopRect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

pub(crate) fn outer_screen_edge(
    window: DesktopRect,
    monitor: DesktopRect,
    displays: &[DesktopRect],
    dpi: f64,
    pet_scale: f64,
) -> Option<ScreenEdge> {
    // Match the canvas anchor and scale in pet-stage.js. The desktop cat must
    // be close enough to use the edge, even when the transparent window is not.
    let cat_x = 230.0;
    let scale = 0.84 * pet_scale;
    [(Side::Left, monitor.left), (Side::Right, monitor.right)]
        .into_iter()
        .find_map(|(side, edge)| {
            if !(window.left < edge && edge < window.right) {
                return None;
            }
            let x = f64::from(edge - window.left) / dpi;
            let interior = match side {
                Side::Left => cat_x - x,
                Side::Right => x - cat_x,
            };
            if !(-18.0 * scale..=150.0 * scale).contains(&interior) {
                return None;
            }
            let outside = if side == Side::Left { edge - 1 } else { edge };
            let connects_to_display = displays.iter().any(|display| {
                *display != monitor
                    && outside >= display.left
                    && outside < display.right
                    && window.top < display.bottom
                    && window.bottom > display.top
            });
            (!connects_to_display).then_some(ScreenEdge { side, x })
        })
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Motion {
    Arrival,
    Farewell,
    Peek,
}

impl Motion {
    fn timeout(self) -> Option<Duration> {
        match self {
            Self::Arrival => Some(Duration::from_millis(4900)),
            Self::Farewell => Some(Duration::from_millis(3200)),
            // Edge play waits for the pointer and finishes when the cat returns.
            Self::Peek => None,
        }
    }
}

#[derive(Clone, Copy, Debug, Serialize)]
pub(crate) struct PresenceAction {
    pub id: u64,
    pub visible: bool,
    pub motion: Option<Motion>,
    pub edge: Option<ScreenEdge>,
}

pub(crate) struct Presence {
    action: PresenceAction,
    deadline: Option<Instant>,
}

impl Default for Presence {
    fn default() -> Self {
        Self {
            action: PresenceAction { id: 0, visible: true, motion: None, edge: None },
            deadline: None,
        }
    }
}

impl Presence {
    pub fn action(&self) -> PresenceAction {
        self.action
    }

    pub fn active(&self) -> bool {
        self.action.motion.is_some()
    }

    pub fn change(&mut self, visible: bool, animate: bool, edge: Option<ScreenEdge>, now: Instant) -> PresenceAction {
        let motion = if !animate || self.active() {
            None
        } else if visible {
            Some(Motion::Arrival)
        } else {
            Some(Motion::Farewell)
        };
        self.begin(visible, motion, edge, now)
    }

    pub fn peek(&mut self, edge: ScreenEdge, now: Instant) -> Option<PresenceAction> {
        if !self.action.visible || self.active() {
            return None;
        }
        Some(self.begin(true, Some(Motion::Peek), Some(edge), now))
    }

    fn begin(&mut self, visible: bool, motion: Option<Motion>, edge: Option<ScreenEdge>, now: Instant) -> PresenceAction {
        self.action = PresenceAction { id: self.action.id + 1, visible, motion, edge };
        self.deadline = motion.and_then(Motion::timeout).map(|timeout| now + timeout);
        self.action
    }

    pub fn finish(&mut self, id: u64) -> Option<bool> {
        if id != self.action.id || !self.active() {
            return None;
        }
        self.deadline = None;
        self.action.motion = None;
        Some(self.action.visible)
    }

    pub fn expired(&self, now: Instant) -> Option<u64> {
        self.deadline.filter(|deadline| *deadline <= now).map(|_| self.action.id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tray_hide_uses_farewell_and_each_fresh_show_uses_arrival() {
        let mut state = Presence::default();
        let now = Instant::now();
        let first = state.change(false, true, None, now);
        assert_eq!(first.motion, Some(Motion::Farewell));
        assert_eq!(state.finish(first.id), Some(false));
        let show = state.change(true, true, None, now);
        assert_eq!(show.motion, Some(Motion::Arrival));
        assert_eq!(state.finish(show.id), Some(true));
        let second = state.change(false, true, None, now);
        assert_eq!(second.motion, Some(Motion::Farewell));
    }

    #[test]
    fn interruption_discards_old_completion_and_reduced_motion_is_immediate() {
        let mut state = Presence::default();
        let now = Instant::now();
        let hide = state.change(false, true, None, now);
        let show = state.change(true, true, None, now);
        assert!(show.visible);
        assert_eq!(show.motion, None);
        assert_eq!(state.finish(hide.id), None);
        assert_eq!(state.change(false, false, None, now).motion, None);
    }

    #[test]
    fn edge_play_waits_visible_without_a_deadline_and_tray_hide_is_timed() {
        let mut state = Presence::default();
        let edge = ScreenEdge { side: Side::Right, x: 300.0 };
        let now = Instant::now();
        let peek = state.peek(edge, now).unwrap();
        assert_eq!(peek.motion, Some(Motion::Peek));
        assert!(state.active());
        assert!(state.peek(edge, now).is_none());
        assert_eq!(state.expired(now + Duration::from_secs(120)), None);
        assert_eq!(state.finish(peek.id), Some(true));
        let hide = state.change(false, true, Some(edge), now);
        assert_eq!(hide.motion, Some(Motion::Farewell));
        assert_eq!(state.expired(now + Duration::from_secs(2)), None);
        assert_eq!(state.expired(now + Duration::from_secs(4)), Some(hide.id));
        assert_eq!(state.finish(hide.id), Some(false));
    }

    #[test]
    fn detects_outer_edge_at_scaled_coordinates_but_skips_adjacent_displays() {
        let left = DesktopRect { left: -1920, top: 0, right: 0, bottom: 1080 };
        let right = DesktopRect { left: 0, right: 1920, ..left };
        let window = DesktopRect { left: -380, top: 400, right: 326, bottom: 1000 };
        let edge = outer_screen_edge(window, left, &[left], 1.25, 1.0).unwrap();
        assert_eq!(edge.side, Side::Right);
        assert_eq!(edge.x, 304.0);
        assert!(outer_screen_edge(window, left, &[left, right], 1.25, 1.0).is_none());
    }
}

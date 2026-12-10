use std::collections::BTreeMap;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::State;

use crate::runtime::Runtime;

#[cfg(target_os = "linux")]
#[path = "keyboard_layout/linux.rs"]
mod imp;
#[cfg(target_os = "macos")]
#[path = "keyboard_layout/macos.rs"]
mod imp;
#[cfg(target_os = "windows")]
#[path = "keyboard_layout/windows.rs"]
mod imp;

pub(crate) const REFRESH_INTERVAL: Duration = Duration::from_millis(250);
pub(crate) const EVENT: &str = "keyboard-layout";

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Snapshot {
    pub source: &'static str,
    pub form: Option<&'static str>,
    pub labels: BTreeMap<String, String>,
    pub dead_keys: Vec<String>,
}

pub(crate) struct Probe {
    #[cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))]
    reader: imp::Reader,
    cache: Cache,
}

impl Probe {
    pub(crate) fn new() -> Self {
        Self {
            #[cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))]
            reader: imp::Reader::new(),
            cache: Cache::default(),
        }
    }

    pub(crate) fn refresh(&mut self, now: Instant) -> Option<Option<Snapshot>> {
        #[cfg(target_os = "linux")]
        let read = || {
            if !self.reader.update_pending() {
                return None;
            }
            let previous_group = self.reader.group();
            let snapshot = self.reader.read();
            let group_changed = previous_group.is_some() && previous_group != self.reader.group();
            Some((snapshot, group_changed))
        };
        #[cfg(any(target_os = "macos", target_os = "windows"))]
        let read = || Some((self.reader.read(), false));
        #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
        let read = || None;
        self.cache.refresh(now, read)
    }
}

#[derive(Default)]
struct Cache {
    last_checked: Option<Instant>,
    snapshot: Option<Snapshot>,
}

impl Cache {
    // The outer option signals a change. The inner option is the current layout, if available.
    fn refresh(
        &mut self,
        now: Instant,
        read: impl FnOnce() -> Option<(Option<Snapshot>, bool)>,
    ) -> Option<Option<Snapshot>> {
        if self
            .last_checked
            .is_some_and(|checked| now.saturating_duration_since(checked) < REFRESH_INTERVAL)
        {
            return None;
        }
        self.last_checked = Some(now);
        let (snapshot, group_changed) = read()?;
        if snapshot == self.snapshot && !group_changed {
            return None;
        }
        self.snapshot.clone_from(&snapshot);
        Some(snapshot)
    }
}

#[tauri::command]
pub(crate) fn get_keyboard_layout(runtime: State<'_, Runtime>) -> Option<Snapshot> {
    runtime.keyboard_layout()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stable_refreshes_are_throttled_and_only_changes_are_published() {
        let mut cache = Cache::default();
        let start = Instant::now();
        let french = Snapshot {
            source: "xkb",
            form: None,
            labels: BTreeMap::from([("KeyQ".into(), "a".into())]),
            dead_keys: vec![],
        };

        assert_eq!(
            cache.refresh(start, || Some((Some(french.clone()), false))),
            Some(Some(french.clone()))
        );
        assert_eq!(
            cache.refresh(start + Duration::from_millis(100), || panic!("early refresh")),
            None
        );
        assert_eq!(
            cache.refresh(start + REFRESH_INTERVAL, || Some((Some(french.clone()), false))),
            None
        );
        assert_eq!(
            cache.refresh(start + 2 * REFRESH_INTERVAL, || Some((Some(french.clone()), true))),
            Some(Some(french))
        );
        assert_eq!(
            cache.refresh(start + 3 * REFRESH_INTERVAL, || Some((None, false))),
            Some(None)
        );
        assert_eq!(
            cache.refresh(start + 4 * REFRESH_INTERVAL, || Some((None, false))),
            None
        );
    }
}

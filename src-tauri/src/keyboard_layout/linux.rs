use std::collections::BTreeMap;
use std::ffi::{c_char, c_int, c_long, c_uint, c_ulong, c_void, CString};
use std::ptr::NonNull;

use super::Snapshot;

const CORE_KEYBOARD: c_uint = 0x0100;
const NEW_KEYBOARD_NOTIFY: c_int = 0;
const MAP_NOTIFY: c_int = 1;
const STATE_NOTIFY: c_int = 2;
const NAMES_NOTIFY: c_int = 6;
const MAP_EVENTS: c_uint = (1 << NEW_KEYBOARD_NOTIFY) | (1 << MAP_NOTIFY) | (1 << NAMES_NOTIFY);
const GROUP_STATE_MASK: c_ulong = 1 << 4;
const ALL_STATE_COMPONENTS: c_ulong = 0x3fff;
const KEY_TYPES_AND_SYMBOLS: c_uint = (1 << 0) | (1 << 1);
const KEY_NAMES: c_uint = 1 << 9;
const ALL_COMPONENTS: c_uint = 0x7f;
const QUEUED_AFTER_READING: c_int = 1;
const ISO_LEVEL3_SHIFT: c_ulong = 0xfe03;
const MODE_SWITCH: c_ulong = 0xff7e;
const ALT_R: c_ulong = 0xffea;

// Prefixes of the Xlib structures, through the last field we read.
#[repr(C)]
struct MapDescription {
    display: *mut c_void,
    flags: u16,
    device: u16,
    min_keycode: u8,
    max_keycode: u8,
    controls: *mut c_void,
    server_map: *mut c_void,
    client_map: *mut c_void,
    indicators: *mut c_void,
    names: *const KeyNames,
}

#[repr(C)]
struct KeyNames {
    components: [c_ulong; 5],
    virtual_modifiers: [c_ulong; 16],
    indicators: [c_ulong; 32],
    groups: [c_ulong; 4],
    keys: *const [u8; 4],
}

#[repr(C)]
#[derive(Default)]
struct KeyboardState {
    group: u8,
    locked_group: u8,
    base_group: u16,
    latched_group: u16,
    modifiers: [u8; 9],
    pointer_buttons: u16,
}

#[repr(C)]
#[derive(Clone, Copy)]
struct XkbEventHeader {
    kind: c_int,
    serial: c_ulong,
    send_event: c_int,
    display: *mut c_void,
    time: c_ulong,
    xkb_kind: c_int,
}

#[repr(C)]
union XEvent {
    kind: c_int,
    xkb: XkbEventHeader,
    padding: [c_long; 24],
}

#[link(name = "X11")]
extern "C" {
    fn XkbOpenDisplay(
        name: *const c_char,
        event_base: *mut c_int,
        error_base: *mut c_int,
        major: *mut c_int,
        minor: *mut c_int,
        reason: *mut c_int,
    ) -> *mut c_void;
    fn XCloseDisplay(display: *mut c_void) -> c_int;
    fn XEventsQueued(display: *mut c_void, mode: c_int) -> c_int;
    fn XNextEvent(display: *mut c_void, event: *mut XEvent) -> c_int;
    fn XkbSelectEvents(display: *mut c_void, device: c_uint, affect: c_uint, mask: c_uint) -> c_int;
    fn XkbSelectEventDetails(
        display: *mut c_void,
        device: c_uint,
        kind: c_uint,
        affect: c_ulong,
        mask: c_ulong,
    ) -> c_int;
    fn XkbGetState(display: *mut c_void, device: c_uint, state: *mut KeyboardState) -> c_int;
    fn XkbGetMap(display: *mut c_void, components: c_uint, device: c_uint) -> *mut MapDescription;
    fn XkbGetNames(display: *mut c_void, components: c_uint, map: *mut MapDescription) -> c_int;
    fn XkbFreeKeyboard(map: *mut MapDescription, components: c_uint, free_description: c_int);
    fn XkbTranslateKeyCode(
        map: *mut MapDescription,
        keycode: u8,
        modifiers: c_uint,
        unused_modifiers: *mut c_uint,
        symbol: *mut c_ulong,
    ) -> c_int;
}

#[link(name = "gdk-3")]
extern "C" {
    fn gdk_keyval_to_unicode(keyval: c_uint) -> u32;
}

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Change {
    None,
    Group,
    Map,
}

struct Connection {
    display: NonNull<c_void>,
    event_base: c_int,
}

impl Connection {
    fn open() -> Option<Self> {
        if std::env::var("XDG_SESSION_TYPE").as_deref() == Ok("wayland")
            || std::env::var_os("WAYLAND_DISPLAY").is_some_and(|value| !value.is_empty())
        {
            return None;
        }
        let name = std::env::var("DISPLAY").ok()?;
        let (host, _) = name.rsplit_once(':')?;
        if !matches!(host, "" | "unix" | "unix/" | "local/") {
            return None;
        }
        let name = CString::new(name).ok()?;
        let (mut event_base, mut error_base, mut major, mut minor, mut reason) = (0, 0, 1, 0, 0);
        // This connection is private to the layout probe. Only XKB metadata is selected.
        let display = unsafe {
            XkbOpenDisplay(
                name.as_ptr(),
                &mut event_base,
                &mut error_base,
                &mut major,
                &mut minor,
                &mut reason,
            )
        };
        let connection = Self {
            display: NonNull::new(display)?,
            event_base,
        };
        let subscribed = unsafe {
            XkbSelectEvents(display, CORE_KEYBOARD, MAP_EVENTS, MAP_EVENTS) != 0
                && XkbSelectEventDetails(
                    display,
                    CORE_KEYBOARD,
                    STATE_NOTIFY as c_uint,
                    ALL_STATE_COMPONENTS,
                    GROUP_STATE_MASK,
                ) != 0
        };
        subscribed.then_some(connection)
    }

    fn changes(&self) -> Change {
        let display = self.display.as_ptr();
        let mut change = Change::None;
        // Read the socket without sending a request or waiting for an event.
        let queued = unsafe { XEventsQueued(display, QUEUED_AFTER_READING) };
        for _ in 0..queued {
            let mut event = XEvent { padding: [0; 24] };
            unsafe {
                XNextEvent(display, &mut event);
                if event.kind == self.event_base {
                    change = change.max(match event.xkb.xkb_kind {
                        NEW_KEYBOARD_NOTIFY | MAP_NOTIFY | NAMES_NOTIFY => Change::Map,
                        STATE_NOTIFY => Change::Group,
                        _ => Change::None,
                    });
                }
            }
        }
        change
    }

    fn active_group(&self) -> Option<u8> {
        let mut state = KeyboardState::default();
        let status = unsafe { XkbGetState(self.display.as_ptr(), CORE_KEYBOARD, &mut state) };
        (status == 0 && state.group < 4).then_some(state.group)
    }
}

impl Drop for Connection {
    fn drop(&mut self) {
        unsafe { XCloseDisplay(self.display.as_ptr()) };
    }
}

struct Map(NonNull<MapDescription>);

impl Map {
    fn load(connection: &Connection) -> Option<Self> {
        let display = connection.display.as_ptr();
        let map = Self(NonNull::new(unsafe {
            XkbGetMap(display, KEY_TYPES_AND_SYMBOLS, CORE_KEYBOARD)
        })?);
        let status = unsafe { XkbGetNames(display, KEY_NAMES, map.0.as_ptr()) };
        (status == 0).then_some(map)
    }

    fn snapshot(&self, group: u8) -> Option<Snapshot> {
        let map = self.0.as_ptr();
        // XkbGetNames supplies max_keycode + 1 entries owned by this description.
        let description = unsafe { self.0.as_ref() };
        let names = unsafe { description.names.as_ref()? };
        if names.keys.is_null() {
            return None;
        }
        let mut labels = BTreeMap::new();
        let mut dead_keys = Vec::new();
        for keycode in description.min_keycode..=description.max_keycode {
            let name = unsafe { *names.keys.add(usize::from(keycode)) };
            let Some(code) = physical_code(&name) else {
                continue;
            };
            let (mut symbol, mut unused_modifiers) = (0, 0);
            // XkbBuildCoreState(0, group) queries base symbols with no modifiers or composition.
            let found = unsafe {
                XkbTranslateKeyCode(
                    map,
                    keycode,
                    c_uint::from(group) << 13,
                    &mut unused_modifiers,
                    &mut symbol,
                )
            };
            if found != 0 {
                if let Some((label, dead)) = key_label(code, symbol) {
                    if dead {
                        dead_keys.push(code.into());
                    }
                    labels.insert(code.into(), label);
                }
            }
        }
        dead_keys.sort_unstable();
        dead_keys.dedup();
        // Generic XKB maps can describe extra keys even on a keyboard without those keys.
        (!labels.is_empty()).then_some(Snapshot {
            source: "xkb",
            form: None,
            labels,
            dead_keys,
        })
    }
}

impl Drop for Map {
    fn drop(&mut self) {
        unsafe { XkbFreeKeyboard(self.0.as_ptr(), ALL_COMPONENTS, 1) };
    }
}

pub(super) struct Reader {
    map: Option<Map>,
    connection: Option<Connection>,
    group: Option<u8>,
    snapshot: Option<Snapshot>,
    pending: Change,
}

impl Reader {
    pub(super) fn new() -> Self {
        Self {
            map: None,
            connection: Connection::open(),
            group: None,
            snapshot: None,
            pending: Change::Map,
        }
    }

    pub(super) fn update_pending(&mut self) -> bool {
        if let Some(connection) = &self.connection {
            self.pending = self.pending.max(connection.changes());
        }
        self.pending != Change::None
    }

    pub(super) fn group(&self) -> Option<u8> {
        self.group
    }

    pub(super) fn read(&mut self) -> Option<Snapshot> {
        self.update_pending();
        let pending = std::mem::replace(&mut self.pending, Change::None);
        let Some(connection) = &self.connection else {
            return None;
        };
        if pending == Change::None {
            return self.snapshot.clone();
        }
        if pending == Change::Map {
            self.map = Map::load(connection);
        }
        let group = connection.active_group();
        if pending == Change::Map || self.group != group {
            self.group = group;
            self.snapshot = self
                .map
                .as_ref()
                .zip(group)
                .and_then(|(map, group)| map.snapshot(group));
        }
        self.snapshot.clone()
    }
}

fn physical_code(name: &[u8; 4]) -> Option<&'static str> {
    const DIGITS: &[&str] = &[
        "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9",
        "Digit0", "Minus", "Equal", "IntlYen",
    ];
    const TOP: &[&str] = &[
        "KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP",
        "BracketLeft", "BracketRight",
    ];
    const HOME: &[&str] = &[
        "KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote",
    ];
    const BOTTOM: &[&str] = &[
        "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash", "IntlRo",
    ];
    match name {
        b"TLDE" => Some("Backquote"),
        b"BKSL" => Some("Backslash"),
        b"LSGT" => Some("IntlBackslash"),
        b"RALT" => Some("AltRight"),
        [b'A', row, tens @ b'0'..=b'1', units @ b'0'..=b'9'] => {
            let keys = match row {
                b'E' => DIGITS,
                b'D' => TOP,
                b'C' => HOME,
                b'B' => BOTTOM,
                _ => return None,
            };
            let column = usize::from((tens - b'0') * 10 + (units - b'0'));
            keys.get(column.checked_sub(1)?).copied()
        }
        _ => None,
    }
}

fn key_label(code: &str, symbol: c_ulong) -> Option<(String, bool)> {
    if code == "AltRight" {
        let label = match symbol {
            ISO_LEVEL3_SHIFT | MODE_SWITCH => "AltGr",
            ALT_R => "Alt",
            _ => return None,
        };
        return Some((label.into(), false));
    }
    let dead = match symbol {
        0xfe50 => "`",
        0xfe51 => "´",
        0xfe52 => "^",
        0xfe53 => "~",
        0xfe54 => "¯",
        0xfe55 => "˘",
        0xfe56 => "˙",
        0xfe57 => "¨",
        0xfe58 => "˚",
        0xfe59 => "˝",
        0xfe5a => "ˇ",
        0xfe5b => "¸",
        0xfe5c => "˛",
        0xfe5d => "ͺ",
        0xfe5e => "゛",
        0xfe5f => "゜",
        0xfe60 => "◌̣",
        0xfe61 => "◌̉",
        0xfe62 => "◌̛",
        0xfe63 => "◌̸",
        0xfe64 => "᾿",
        0xfe65 => "῾",
        0xfe66 => "◌̏",
        0xfe67 => "◌̥",
        0xfe68 => "◌̱",
        0xfe69 => "◌̭",
        0xfe6a => "◌̰",
        0xfe6b => "◌̮",
        0xfe6c => "◌̤",
        0xfe6d => "◌̑",
        0xfe6e => "◌̦",
        0xfe6f => "¤",
        0xfe80 => "a",
        0xfe81 => "A",
        0xfe82 => "e",
        0xfe83 => "E",
        0xfe84 => "i",
        0xfe85 => "I",
        0xfe86 => "o",
        0xfe87 => "O",
        0xfe88 => "u",
        0xfe89 => "U",
        0xfe8a => "ə",
        0xfe8b => "Ə",
        0xfe8c => "◌",
        0xfe90 => "_",
        0xfe91 => "◌̍",
        0xfe92 => "◌̩",
        0xfe93 => "◌̸",
        _ => {
            let label = char::from_u32(unsafe { gdk_keyval_to_unicode(symbol as c_uint) })?;
            return (!label.is_control()).then(|| (label.to_string(), false));
        }
    };
    Some((dead.into(), true))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;

    #[link(name = "X11")]
    extern "C" {
        fn XkbLockGroup(display: *mut c_void, device: c_uint, group: c_uint) -> c_int;
        fn XSync(display: *mut c_void, discard: c_int) -> c_int;
        fn XNextRequest(display: *mut c_void) -> c_ulong;
    }

    fn set_map(layout: &str, variant: &str) {
        assert!(Command::new("setxkbmap")
            .args(["-layout", layout, "-variant", variant])
            .status()
            .unwrap()
            .success());
    }

    fn label<'a>(snapshot: &'a Snapshot, code: &str) -> Option<&'a str> {
        snapshot.labels.get(code).map(String::as_str)
    }

    #[test]
    #[ignore = "requires an isolated Xvfb display because it changes the server keymap"]
    fn xkb_reads_the_active_group_reloads_custom_maps_and_sends_no_idle_requests() {
        let mut reader = Reader::new();
        let display = reader
            .connection
            .as_ref()
            .expect("local Xvfb display")
            .display
            .as_ptr();
        set_map("us", "");
        let us = reader.read().unwrap();
        assert_eq!(us.source, "xkb");
        assert_eq!(us.form, None);
        assert_eq!(label(&us, "KeyQ"), Some("q"));
        assert_eq!(label(&us, "AltRight"), Some("Alt"));

        set_map("us,fr", ",");
        assert_eq!(label(&reader.read().unwrap(), "KeyQ"), Some("q"));
        unsafe {
            assert_ne!(XkbLockGroup(display, CORE_KEYBOARD, 1), 0);
            XSync(display, 0);
        }
        assert!(reader.update_pending());
        let french = reader.read().unwrap();
        assert_eq!(label(&french, "KeyQ"), Some("a"));
        assert_eq!(label(&french, "Digit1"), Some("&"));
        assert_eq!(label(&french, "BracketLeft"), Some("^"));
        assert!(french.dead_keys.iter().any(|code| code == "BracketLeft"));

        let next_request = unsafe { XNextRequest(display) };
        for _ in 0..1_000 {
            assert!(!reader.update_pending());
        }
        assert_eq!(unsafe { XNextRequest(display) }, next_request);

        set_map("us", "intl");
        assert!(reader.update_pending());
        let international = reader.read().unwrap();
        assert_eq!(label(&international, "Quote"), Some("´"));
        assert!(international.dead_keys.iter().any(|code| code == "Quote"));

        assert!(Command::new("xmodmap")
            .args(["-e", "keycode 24 = U2603"])
            .status()
            .unwrap()
            .success());
        assert!(reader.update_pending());
        assert_eq!(label(&reader.read().unwrap(), "KeyQ"), Some("☃"));

        set_map("jp", "kana");
        assert!(reader.update_pending());
        assert_eq!(label(&reader.read().unwrap(), "IntlRo"), Some("ロ"));
        set_map("br", "");
        assert_eq!(label(&reader.read().unwrap(), "IntlRo"), Some("/"));
        set_map("de", "");
        assert_eq!(label(&reader.read().unwrap(), "AltRight"), Some("AltGr"));
    }
}

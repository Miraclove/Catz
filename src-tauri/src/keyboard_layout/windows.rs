use super::Snapshot;
use std::collections::BTreeMap;
use std::ffi::c_void;
use std::mem::size_of;
use std::ptr::null_mut;

type Hkl = *mut c_void;
type Hwnd = isize;

const SCAN_TO_VIRTUAL_KEY: u32 = 3; // MAPVK_VSC_TO_VK_EX
const PRESERVE_KEYBOARD_STATE: u32 = 1 << 2;
const WIN10_1607_BUILD: u32 = 14393;

#[link(name = "user32")]
extern "system" {
    fn GetForegroundWindow() -> Hwnd;
    fn GetWindowThreadProcessId(window: Hwnd, process: *mut u32) -> u32;
    fn GetKeyboardLayout(thread: u32) -> Hkl;
    fn MapVirtualKeyExW(code: u32, map_type: u32, layout: Hkl) -> u32;
    fn ToUnicodeEx(
        key: u32,
        scan: u32,
        state: *const u8,
        output: *mut u16,
        output_len: i32,
        flags: u32,
        layout: Hkl,
    ) -> i32;
}

#[repr(C)]
struct OsVersionInfo {
    size: u32,
    major: u32,
    minor: u32,
    build: u32,
    platform: u32,
    service_pack: [u16; 128],
}

#[link(name = "ntdll")]
extern "system" {
    fn RtlGetVersion(version: *mut OsVersionInfo) -> i32;
}

pub(super) struct Reader {
    read_only_translation: bool,
    cached: Option<(usize, Option<Snapshot>)>,
}

impl Reader {
    pub(super) fn new() -> Self {
        let mut version = OsVersionInfo {
            size: size_of::<OsVersionInfo>() as u32,
            major: 0,
            minor: 0,
            build: 0,
            platform: 0,
            service_pack: [0; 128],
        };
        let status = unsafe { RtlGetVersion(&mut version) };
        Self {
            read_only_translation: status == 0
                && (version.major > 10
                    || (version.major == 10 && version.build >= WIN10_1607_BUILD)),
            cached: None,
        }
    }

    pub(super) fn read(&mut self) -> Option<Snapshot> {
        if !self.read_only_translation {
            return None;
        }
        let layout = foreground_layout()?;
        let layout_id = layout as usize;
        if let Some((id, snapshot)) = &self.cached {
            if *id == layout_id {
                return snapshot.clone();
            }
        }
        let snapshot = read_layout(layout);
        self.cached = Some((layout_id, snapshot.clone()));
        snapshot
    }
}

fn foreground_layout() -> Option<Hkl> {
    unsafe {
        let window = GetForegroundWindow();
        if window == 0 {
            return None;
        }
        let thread = GetWindowThreadProcessId(window, null_mut());
        if thread == 0 {
            return None;
        }
        let layout = GetKeyboardLayout(thread);
        (!layout.is_null()).then_some(layout)
    }
}

fn virtual_key(scan: u32, layout: Hkl) -> u32 {
    unsafe { MapVirtualKeyExW(scan, SCAN_TO_VIRTUAL_KEY, layout) }
}

fn read_layout(layout: Hkl) -> Option<Snapshot> {
    let mut labels = BTreeMap::new();
    let mut dead_keys = Vec::new();
    // Use an unmodified key state. Reading another thread's HKL does not
    // attach its input queue or use its modifier or composition state.
    let state = [0; 256];
    for &(code, scan) in PRINTABLE_KEYS {
        let key = virtual_key(scan, layout);
        if key == 0 {
            continue;
        }
        let mut output = [0; 64];
        let result = unsafe {
            ToUnicodeEx(
                key,
                scan,
                state.as_ptr(),
                output.as_mut_ptr(),
                output.len() as i32,
                PRESERVE_KEYBOARD_STATE,
                layout,
            )
        };
        // A negative result stores the spacing accent in the first unit.
        let count = if result < 0 { 1 } else { result as usize };
        let Some(label) = output
            .get(..count)
            .and_then(|units| String::from_utf16(units).ok())
        else {
            continue;
        };
        if label.trim().is_empty() || label.chars().any(char::is_control) {
            continue;
        }
        labels.insert(code.into(), label);
        if result < 0 {
            dead_keys.push(code.into());
        }
    }
    if labels.is_empty() {
        return None;
    }
    // HKLs describe mappings. They cannot distinguish ANSI and ISO hardware
    // when the same layout supports both; the Brazilian and JIS extensions
    // identify just the compatible shapes to display for those mappings.
    let form = if labels.contains_key("NumpadComma")
        && labels.contains_key("IntlRo")
        && virtual_key(0x73, layout) == 0xc1 // VK_ABNT_C1
        && virtual_key(0x7e, layout) == 0xc2
    // VK_ABNT_C2
    {
        Some("abnt2")
    } else if labels.contains_key("IntlYen") && labels.contains_key("IntlRo") {
        Some("jis")
    } else {
        None
    };
    Some(Snapshot {
        source: "windows",
        form,
        labels,
        dead_keys,
    })
}

// Set 1 make codes for the printable positions, including the international
// positions that are absent on some hardware.
const PRINTABLE_KEYS: &[(&str, u32)] = &[
    ("Backquote", 0x29),
    ("Digit1", 0x02),
    ("Digit2", 0x03),
    ("Digit3", 0x04),
    ("Digit4", 0x05),
    ("Digit5", 0x06),
    ("Digit6", 0x07),
    ("Digit7", 0x08),
    ("Digit8", 0x09),
    ("Digit9", 0x0a),
    ("Digit0", 0x0b),
    ("Minus", 0x0c),
    ("Equal", 0x0d),
    ("IntlYen", 0x7d),
    ("KeyQ", 0x10),
    ("KeyW", 0x11),
    ("KeyE", 0x12),
    ("KeyR", 0x13),
    ("KeyT", 0x14),
    ("KeyY", 0x15),
    ("KeyU", 0x16),
    ("KeyI", 0x17),
    ("KeyO", 0x18),
    ("KeyP", 0x19),
    ("BracketLeft", 0x1a),
    ("BracketRight", 0x1b),
    ("Backslash", 0x2b),
    ("KeyA", 0x1e),
    ("KeyS", 0x1f),
    ("KeyD", 0x20),
    ("KeyF", 0x21),
    ("KeyG", 0x22),
    ("KeyH", 0x23),
    ("KeyJ", 0x24),
    ("KeyK", 0x25),
    ("KeyL", 0x26),
    ("Semicolon", 0x27),
    ("Quote", 0x28),
    ("IntlBackslash", 0x56),
    ("KeyZ", 0x2c),
    ("KeyX", 0x2d),
    ("KeyC", 0x2e),
    ("KeyV", 0x2f),
    ("KeyB", 0x30),
    ("KeyN", 0x31),
    ("KeyM", 0x32),
    ("Comma", 0x33),
    ("Period", 0x34),
    ("Slash", 0x35),
    ("IntlRo", 0x73),
    ("NumpadComma", 0x7e),
];

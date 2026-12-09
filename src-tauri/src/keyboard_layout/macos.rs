use super::Snapshot;
use rdev::{
    macos_keyboard_form, macos_keyboard_type, macos_normalize_iso_keycode, MacKeyboardForm,
};
use std::collections::BTreeMap;
use std::ffi::c_void;
use std::ptr::NonNull;

type CfRef = *const c_void;

#[link(name = "Carbon", kind = "framework")]
extern "C" {
    static kTISPropertyUnicodeKeyLayoutData: CfRef;
    fn TISCopyCurrentKeyboardLayoutInputSource() -> *mut c_void;
    fn TISGetInputSourceProperty(source: CfRef, property: CfRef) -> CfRef;
    fn UCKeyTranslate(
        layout: *const u8,
        key: u16,
        action: u16,
        modifier_state: u32,
        keyboard_type: u32,
        options: u32,
        dead_key_state: *mut u32,
        max_length: usize,
        length: *mut usize,
        output: *mut u16,
    ) -> i32;
}

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    fn CFDataGetBytePtr(data: CfRef) -> *const u8;
    fn CFDataGetLength(data: CfRef) -> isize;
    fn CFRelease(reference: CfRef);
}

struct LayoutSource(NonNull<c_void>);

impl LayoutSource {
    fn current() -> Option<Self> {
        // TIS resolves the effective underlying layout: a selected layout,
        // the active input method's override, or its last-used ASCII layout.
        NonNull::new(unsafe { TISCopyCurrentKeyboardLayoutInputSource() }).map(Self)
    }

    fn unicode_data(&self) -> Option<&[u8]> {
        unsafe {
            let data = TISGetInputSourceProperty(self.0.as_ptr(), kTISPropertyUnicodeKeyLayoutData);
            if data.is_null() {
                return None;
            }
            let length = CFDataGetLength(data);
            let bytes = CFDataGetBytePtr(data);
            if length <= 0 || bytes.is_null() {
                return None;
            }
            // TIS lends the CFData for as long as we retain its input source.
            Some(std::slice::from_raw_parts(bytes, length as usize))
        }
    }
}

impl Drop for LayoutSource {
    fn drop(&mut self) {
        unsafe { CFRelease(self.0.as_ptr()) };
    }
}

struct CachedLayout {
    data: Vec<u8>,
    keyboard_type: u8,
    snapshot: Option<Snapshot>,
}

pub(super) struct Reader {
    cached: Option<CachedLayout>,
}

impl Reader {
    pub(super) fn new() -> Self {
        Self { cached: None }
    }

    /// Called on the AppKit thread since TIS queries the current input context.
    pub(super) fn read(&mut self) -> Option<Snapshot> {
        let source = LayoutSource::current()?;
        let data = source.unicode_data()?;
        let keyboard_type = macos_keyboard_type();
        if let Some(cached) = &self.cached {
            if cached.keyboard_type == keyboard_type && cached.data == data {
                return cached.snapshot.clone();
            }
        }

        let snapshot = read_layout(data, keyboard_type);
        self.cached = Some(CachedLayout {
            data: data.to_vec(),
            keyboard_type,
            snapshot: snapshot.clone(),
        });
        snapshot
    }
}

fn read_layout(data: &[u8], keyboard_type: u8) -> Option<Snapshot> {
    let form = macos_keyboard_form(keyboard_type.into());
    let (form_id, extra_keys): (Option<&str>, &[(&str, u16)]) = match form {
        Some(MacKeyboardForm::Ansi) => (Some("ansi"), &[]),
        Some(MacKeyboardForm::Iso) => (Some("iso"), &[("IntlBackslash", 0x0a)]),
        Some(MacKeyboardForm::Jis) => (
            Some("jis"),
            &[("IntlYen", 0x5d), ("IntlRo", 0x5e), ("NumpadComma", 0x5f)],
        ),
        None => (None, &[]),
    };
    let mut labels = BTreeMap::new();
    let mut dead_keys = Vec::new();
    for &(code, physical) in PRINTABLE_KEYS.iter().chain(extra_keys) {
        let mut dead_state = 0;
        let native = macos_normalize_iso_keycode(physical, form);
        let Some(mut label) = translate(data, keyboard_type, native, &mut dead_state) else {
            continue;
        };
        let dead = dead_state != 0;
        if dead {
            // A synthetic Space resolves the accent using this key's local
            // state only. The next position starts with a fresh state.
            label = translate(data, keyboard_type, 0x31, &mut dead_state).unwrap_or_default();
            label.truncate(label.trim_end().len());
        }
        if label.trim().is_empty() || label.chars().any(char::is_control) {
            continue;
        }
        labels.insert(code.into(), label);
        if dead {
            dead_keys.push(code.into());
        }
    }
    (!labels.is_empty()).then_some(Snapshot {
        source: "macos",
        form: form_id,
        labels,
        dead_keys,
    })
}

fn translate(data: &[u8], keyboard_type: u8, key: u16, dead_state: &mut u32) -> Option<String> {
    const KEY_ACTION_DOWN: u16 = 0;
    let mut output = [0; 255];
    let mut length = 0;
    let status = unsafe {
        UCKeyTranslate(
            data.as_ptr(),
            key,
            KEY_ACTION_DOWN,
            0,
            keyboard_type.into(),
            0,
            dead_state,
            output.len(),
            &mut length,
            output.as_mut_ptr(),
        )
    };
    if status != 0 {
        return None;
    }
    String::from_utf16(output.get(..length)?).ok()
}

// Carbon key codes in physical order. For ISO, the two affected positions
// pass through the same normalization used by the Quartz event converter.
const PRINTABLE_KEYS: &[(&str, u16)] = &[
    ("Backquote", 0x32),
    ("Digit1", 0x12),
    ("Digit2", 0x13),
    ("Digit3", 0x14),
    ("Digit4", 0x15),
    ("Digit5", 0x17),
    ("Digit6", 0x16),
    ("Digit7", 0x1a),
    ("Digit8", 0x1c),
    ("Digit9", 0x19),
    ("Digit0", 0x1d),
    ("Minus", 0x1b),
    ("Equal", 0x18),
    ("KeyQ", 0x0c),
    ("KeyW", 0x0d),
    ("KeyE", 0x0e),
    ("KeyR", 0x0f),
    ("KeyT", 0x11),
    ("KeyY", 0x10),
    ("KeyU", 0x20),
    ("KeyI", 0x22),
    ("KeyO", 0x1f),
    ("KeyP", 0x23),
    ("BracketLeft", 0x21),
    ("BracketRight", 0x1e),
    ("Backslash", 0x2a),
    ("KeyA", 0x00),
    ("KeyS", 0x01),
    ("KeyD", 0x02),
    ("KeyF", 0x03),
    ("KeyG", 0x05),
    ("KeyH", 0x04),
    ("KeyJ", 0x26),
    ("KeyK", 0x28),
    ("KeyL", 0x25),
    ("Semicolon", 0x29),
    ("Quote", 0x27),
    ("KeyZ", 0x06),
    ("KeyX", 0x07),
    ("KeyC", 0x08),
    ("KeyV", 0x09),
    ("KeyB", 0x0b),
    ("KeyN", 0x2d),
    ("KeyM", 0x2e),
    ("Comma", 0x2b),
    ("Period", 0x2f),
    ("Slash", 0x2c),
];

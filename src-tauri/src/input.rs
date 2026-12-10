use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::mpsc::{self, Receiver};
#[cfg(target_os = "macos")]
use std::time::Duration;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use rdev::{Event, EventType, Key};
use serde::Serialize;

pub const PULSE_LIFETIME_MS: u64 = 1500;
const MAX_PULSES: usize = 48;
#[cfg(target_os = "macos")]
const KEY_STATE_GRACE: Duration = Duration::from_millis(100);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Pulse {
    pub id: u64,
    pub code: String,
    pub at_ms: u64,
}

#[derive(Debug, Clone)]
pub enum RawInput {
    Key {
        key: Key,
        code: &'static str,
        pressed: bool,
    },
    #[cfg(target_os = "macos")]
    CapsLockTap,
    Button {
        code: String,
        pressed: bool,
    },
    Wheel {
        up: bool,
    },
    Error(String),
}

#[derive(Debug, Default)]
pub struct InputState {
    keys: HashMap<Key, Instant>,
    pub buttons: HashSet<String>,
    pub pulses: VecDeque<Pulse>,
    pub last_key_at: Option<Instant>,
    pub pulse_id: u64,
}

impl InputState {
    pub fn handle(&mut self, raw: RawInput) {
        match raw {
            RawInput::Key { key, code, pressed } => {
                if pressed {
                    let now = Instant::now();
                    self.last_key_at = Some(now);
                    if self.keys.insert(key, now).is_none() {
                        self.push_pulse(code.into());
                    }
                } else {
                    self.keys.remove(&key);
                }
            }
            #[cfg(target_os = "macos")]
            RawInput::CapsLockTap => {
                self.last_key_at = Some(Instant::now());
                self.push_pulse("CapsLock".into());
            }
            RawInput::Button { code, pressed } => {
                if pressed {
                    if self.buttons.insert(code.clone()) {
                        self.push_pulse(code);
                    }
                } else {
                    self.buttons.remove(&code);
                }
            }
            RawInput::Wheel { up } => {
                self.push_pulse(if up { "WheelUp" } else { "WheelDown" }.into());
            }
            RawInput::Error(_) => {}
        }
        self.prune();
    }

    pub fn clear(&mut self) {
        self.keys.clear();
        self.buttons.clear();
        self.pulses.clear();
        self.last_key_at = None;
    }

    pub fn clear_keyboard(&mut self) {
        self.keys.clear();
        self.last_key_at = None;
        self.pulses
            .retain(|pulse| pulse.code.starts_with("Mouse") || pulse.code.starts_with("Wheel"));
    }

    fn push_pulse(&mut self, code: String) {
        self.pulse_id = self.pulse_id.wrapping_add(1);
        self.pulses.push_back(Pulse {
            id: self.pulse_id,
            code,
            at_ms: now_ms(),
        });
        while self.pulses.len() > MAX_PULSES {
            self.pulses.pop_front();
        }
    }

    fn prune(&mut self) {
        let cutoff = now_ms().saturating_sub(PULSE_LIFETIME_MS);
        while self
            .pulses
            .front()
            .is_some_and(|pulse| pulse.at_ms < cutoff)
        {
            self.pulses.pop_front();
        }
    }

    pub fn pulses(&self) -> Vec<Pulse> {
        self.pulses.iter().cloned().collect()
    }

    pub fn sorted_keys(&self) -> Vec<String> {
        let mut codes: Vec<_> = self
            .keys
            .keys()
            .filter_map(|&key| key_code(key))
            .map(str::to_owned)
            .collect();
        codes.sort_unstable();
        codes
    }

    #[cfg(target_os = "macos")]
    pub fn reconcile_keys(&mut self, now: Instant, mut is_down: impl FnMut(Key) -> Option<bool>) {
        // The HID state can lag the event tap just after a key press.
        self.keys.retain(|key, last_press| {
            now.saturating_duration_since(*last_press) < KEY_STATE_GRACE
                || is_down(*key) != Some(false)
        });
    }

    pub fn sorted_buttons(&self) -> Vec<String> {
        let mut buttons: Vec<_> = self.buttons.iter().cloned().collect();
        buttons.sort();
        buttons
    }

    pub fn typing_active(&self) -> bool {
        self.last_key_at
            .is_some_and(|at| at.elapsed().as_millis() < 400)
    }
}

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or(0)
}

pub fn start_listener() -> Receiver<RawInput> {
    let (tx, rx) = mpsc::channel();
    std::thread::Builder::new()
        .name("catz-global-input".into())
        .spawn(move || {
            let callback_tx = tx.clone();
            let result = rdev::listen(move |event: Event| {
                if let Some(raw) = convert(event.event_type) {
                    let _ = callback_tx.send(raw);
                }
            });
            if let Err(error) = result {
                let _ = tx.send(RawInput::Error(format!("{error:?}")));
            }
        })
        .expect("failed to spawn global input thread");
    rx
}

fn convert(event: EventType) -> Option<RawInput> {
    match event {
        // Quartz reports the Caps Lock toggle. The animation needs a momentary tap.
        #[cfg(target_os = "macos")]
        EventType::KeyPress(Key::CapsLock) | EventType::KeyRelease(Key::CapsLock) => {
            Some(RawInput::CapsLockTap)
        }
        EventType::KeyPress(key) | EventType::KeyRelease(key) => {
            key_code(key).map(|code| RawInput::Key {
                key,
                code,
                pressed: matches!(event, EventType::KeyPress(_)),
            })
        }
        EventType::ButtonPress(button) => button_code(button).map(|code| RawInput::Button {
            code,
            pressed: true,
        }),
        EventType::ButtonRelease(button) => button_code(button).map(|code| RawInput::Button {
            code,
            pressed: false,
        }),
        EventType::Wheel { delta_y, .. } if delta_y != 0 => {
            Some(RawInput::Wheel { up: delta_y > 0 })
        }
        _ => None,
    }
}

fn button_code(button: rdev::Button) -> Option<String> {
    match button {
        rdev::Button::Left => Some("MouseLeft".into()),
        rdev::Button::Right => Some("MouseRight".into()),
        rdev::Button::Middle => Some("MouseMiddle".into()),
        rdev::Button::Unknown(_) => None,
    }
}

fn key_code(key: Key) -> Option<&'static str> {
    let code = match key {
        Key::Alt => "AltLeft",
        Key::AltGr => "AltRight",
        Key::Backspace => "Backspace",
        Key::CapsLock => "CapsLock",
        Key::ControlLeft => "ControlLeft",
        Key::ControlRight => "ControlRight",
        Key::Delete => "Delete",
        Key::DownArrow => "ArrowDown",
        Key::End => "End",
        Key::Escape => "Escape",
        Key::F1 => "F1",
        Key::F2 => "F2",
        Key::F3 => "F3",
        Key::F4 => "F4",
        Key::F5 => "F5",
        Key::F6 => "F6",
        Key::F7 => "F7",
        Key::F8 => "F8",
        Key::F9 => "F9",
        Key::F10 => "F10",
        Key::F11 => "F11",
        Key::F12 => "F12",
        Key::Home => "Home",
        Key::LeftArrow => "ArrowLeft",
        Key::MetaLeft => "MetaLeft",
        Key::MetaRight => "MetaRight",
        Key::PageDown => "PageDown",
        Key::PageUp => "PageUp",
        Key::Return => "Enter",
        Key::RightArrow => "ArrowRight",
        Key::ShiftLeft => "ShiftLeft",
        Key::ShiftRight => "ShiftRight",
        Key::Space => "Space",
        Key::Tab => "Tab",
        Key::UpArrow => "ArrowUp",
        Key::PrintScreen => "PrintScreen",
        Key::ScrollLock => "ScrollLock",
        Key::Pause => "Pause",
        Key::NumLock => "NumLock",
        Key::BackQuote => "Backquote",
        Key::Num1 => "Digit1",
        Key::Num2 => "Digit2",
        Key::Num3 => "Digit3",
        Key::Num4 => "Digit4",
        Key::Num5 => "Digit5",
        Key::Num6 => "Digit6",
        Key::Num7 => "Digit7",
        Key::Num8 => "Digit8",
        Key::Num9 => "Digit9",
        Key::Num0 => "Digit0",
        Key::Minus => "Minus",
        Key::Equal => "Equal",
        Key::KeyQ => "KeyQ",
        Key::KeyW => "KeyW",
        Key::KeyE => "KeyE",
        Key::KeyR => "KeyR",
        Key::KeyT => "KeyT",
        Key::KeyY => "KeyY",
        Key::KeyU => "KeyU",
        Key::KeyI => "KeyI",
        Key::KeyO => "KeyO",
        Key::KeyP => "KeyP",
        Key::LeftBracket => "BracketLeft",
        Key::RightBracket => "BracketRight",
        Key::KeyA => "KeyA",
        Key::KeyS => "KeyS",
        Key::KeyD => "KeyD",
        Key::KeyF => "KeyF",
        Key::KeyG => "KeyG",
        Key::KeyH => "KeyH",
        Key::KeyJ => "KeyJ",
        Key::KeyK => "KeyK",
        Key::KeyL => "KeyL",
        Key::SemiColon => "Semicolon",
        Key::Quote => "Quote",
        Key::BackSlash => "Backslash",
        Key::IntlBackslash => "IntlBackslash",
        Key::KeyZ => "KeyZ",
        Key::KeyX => "KeyX",
        Key::KeyC => "KeyC",
        Key::KeyV => "KeyV",
        Key::KeyB => "KeyB",
        Key::KeyN => "KeyN",
        Key::KeyM => "KeyM",
        Key::Comma => "Comma",
        Key::Dot => "Period",
        Key::Slash => "Slash",
        Key::Insert => "Insert",
        Key::KpReturn => "NumpadEnter",
        Key::KpMinus => "NumpadSubtract",
        Key::KpPlus => "NumpadAdd",
        Key::KpMultiply => "NumpadMultiply",
        Key::KpDivide => "NumpadDivide",
        Key::Kp0 => "Numpad0",
        Key::Kp1 => "Numpad1",
        Key::Kp2 => "Numpad2",
        Key::Kp3 => "Numpad3",
        Key::Kp4 => "Numpad4",
        Key::Kp5 => "Numpad5",
        Key::Kp6 => "Numpad6",
        Key::Kp7 => "Numpad7",
        Key::Kp8 => "Numpad8",
        Key::Kp9 => "Numpad9",
        Key::KpDelete => "NumpadDecimal",
        #[cfg(any(target_os = "windows", target_os = "macos"))]
        Key::IntlRo => "IntlRo",
        #[cfg(any(target_os = "windows", target_os = "macos"))]
        Key::IntlYen => "IntlYen",
        #[cfg(any(target_os = "windows", target_os = "macos"))]
        Key::KanaMode => "KanaMode",
        #[cfg(any(target_os = "windows", target_os = "macos"))]
        Key::Convert => "Convert",
        #[cfg(any(target_os = "windows", target_os = "macos"))]
        Key::NonConvert => "NonConvert",
        #[cfg(any(target_os = "windows", target_os = "macos"))]
        Key::Lang1 => "Lang1",
        #[cfg(any(target_os = "windows", target_os = "macos"))]
        Key::Lang2 => "Lang2",
        #[cfg(any(target_os = "windows", target_os = "macos"))]
        Key::KpComma => "NumpadComma",
        // rdev's Linux backend reports these evdev positions as raw X keycodes.
        #[cfg(target_os = "linux")]
        Key::Unknown(97) => "IntlRo",
        #[cfg(target_os = "linux")]
        Key::Unknown(132) => "IntlYen",
        #[cfg(target_os = "linux")]
        Key::Unknown(101) => "KanaMode",
        #[cfg(target_os = "linux")]
        Key::Unknown(100) => "Convert",
        #[cfg(target_os = "linux")]
        Key::Unknown(102) => "NonConvert",
        #[cfg(target_os = "linux")]
        Key::Unknown(130) => "Lang1",
        #[cfg(target_os = "linux")]
        Key::Unknown(131) => "Lang2",
        #[cfg(target_os = "linux")]
        Key::Unknown(129) => "NumpadComma",
        _ => return None,
    };
    Some(code)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn layout_change_expires_keyboard_state_and_preserves_mouse() {
        let mut input = InputState::default();
        input.handle(convert(EventType::KeyPress(Key::KeyQ)).unwrap());
        input.handle(convert(EventType::ButtonPress(rdev::Button::Left)).unwrap());
        input.handle(RawInput::Wheel { up: false });
        assert_eq!(input.sorted_keys(), ["KeyQ"]);
        assert!(input.typing_active());

        input.clear_keyboard();

        assert!(input.sorted_keys().is_empty());
        assert!(!input.typing_active());
        assert_eq!(input.sorted_buttons(), ["MouseLeft"]);
        assert_eq!(
            input
                .pulses()
                .iter()
                .map(|pulse| pulse.code.as_str())
                .collect::<Vec<_>>(),
            ["MouseLeft", "WheelDown"]
        );
        let last_id = input.pulses().last().unwrap().id;
        input.handle(convert(EventType::KeyRelease(Key::KeyQ)).unwrap());
        input.handle(convert(EventType::KeyPress(Key::KeyA)).unwrap());
        assert_eq!(input.sorted_keys(), ["KeyA"]);
        assert!(input.pulses().last().unwrap().id > last_id);
    }

    #[test]
    #[cfg(target_os = "macos")]
    fn macos_caps_lock_toggles_tap_without_holding_the_key() {
        let mut input = InputState::default();

        for (index, event) in [
            EventType::KeyPress(Key::CapsLock),
            EventType::KeyRelease(Key::CapsLock),
        ]
        .into_iter()
        .enumerate()
        {
            input.handle(convert(event).unwrap());
            assert!(input.sorted_keys().is_empty(), "Caps Lock stayed held");
            assert_eq!(input.pulses().len(), index + 1);
            assert_eq!(input.pulses().last().unwrap().code, "CapsLock");
        }
    }

    #[test]
    #[cfg(target_os = "macos")]
    fn macos_recovers_a_missing_release_while_preserving_a_held_key() {
        let mut input = InputState::default();
        for key in [Key::RightArrow, Key::ShiftLeft] {
            input.handle(convert(EventType::KeyPress(key)).unwrap());
        }

        let first_press = input.keys[&Key::RightArrow];
        input.reconcile_keys(first_press, |_| Some(false));
        assert_eq!(input.sorted_keys(), ["ArrowRight", "ShiftLeft"]);

        let last_key_at = input.last_key_at.unwrap();
        input.reconcile_keys(last_key_at + KEY_STATE_GRACE, |key| {
            Some(key == Key::ShiftLeft)
        });
        assert_eq!(input.sorted_keys(), ["ShiftLeft"]);

        input.handle(convert(EventType::KeyRelease(Key::ShiftLeft)).unwrap());
        assert!(input.sorted_keys().is_empty());
        assert_eq!(input.pulses().len(), 2);
    }
}

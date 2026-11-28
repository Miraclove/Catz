use std::collections::{HashSet, VecDeque};
use std::sync::mpsc::{self, Receiver};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use rdev::{Event, EventType, Key};
use serde::Serialize;

pub const PULSE_LIFETIME_MS: u64 = 1500;
const MAX_PULSES: usize = 48;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Pulse {
    pub id: u64,
    pub code: String,
    pub at_ms: u64,
}

#[derive(Debug, Clone)]
pub enum RawInput {
    Key { code: String, pressed: bool },
    Button { code: String, pressed: bool },
    Wheel { up: bool },
    Error(String),
}

#[derive(Debug, Default)]
pub struct InputState {
    pub keys: HashSet<String>,
    pub buttons: HashSet<String>,
    pub pulses: VecDeque<Pulse>,
    pub last_key_at: Option<Instant>,
    pub pulse_id: u64,
}

impl InputState {
    pub fn handle(&mut self, raw: RawInput) {
        match raw {
            RawInput::Key { code, pressed } => {
                if pressed {
                    self.last_key_at = Some(Instant::now());
                    if self.keys.insert(code.clone()) {
                        self.push_pulse(code);
                    }
                } else {
                    self.keys.remove(&code);
                }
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
        let mut keys: Vec<_> = self.keys.iter().cloned().collect();
        keys.sort();
        keys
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
        EventType::KeyPress(key) => key_code(key).map(|code| RawInput::Key {
            code,
            pressed: true,
        }),
        EventType::KeyRelease(key) => key_code(key).map(|code| RawInput::Key {
            code,
            pressed: false,
        }),
        EventType::ButtonPress(button) => button_code(button).map(|code| RawInput::Button {
            code,
            pressed: true,
        }),
        EventType::ButtonRelease(button) => button_code(button).map(|code| RawInput::Button {
            code,
            pressed: false,
        }),
        EventType::Wheel { delta_y, .. } if delta_y != 0 => Some(RawInput::Wheel { up: delta_y > 0 }),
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

fn key_code(key: Key) -> Option<String> {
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
        Key::Function | Key::Unknown(_) => return None,
    };
    Some(code.into())
}

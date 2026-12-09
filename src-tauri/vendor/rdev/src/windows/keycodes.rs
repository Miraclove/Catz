use crate::rdev::Key;
use std::convert::TryInto;
use winapi::shared::minwindef::WORD;

macro_rules! decl_keycodes {
    ($($key:ident, $code:literal),*) => {
        //TODO: make const when rust lang issue #49146 is fixed
        pub fn code_from_key(key: Key) -> Option<WORD> {
            match key {
                $(
                    Key::$key => Some($code),
                )*
                Key::Unknown(code) => Some(code.try_into().ok()?),
                _ => None,
            }
        }

        //TODO: make const when rust lang issue #49146 is fixed
        #[cfg(any(not(feature = "windows-keycodes-only"), test))]
        pub fn key_from_code(code: WORD) -> Key {
            match code {
                $(
                    $code => Key::$key,
                )*
                _ => Key::Unknown(code.into())
            }
        }
    };
}

// https://docs.microsoft.com/en-us/windows/win32/inputdev/virtual-key-codes
// We redefined here for Letter and number keys which are not in winapi crate (and don't have a name either in win32)
decl_keycodes! {
    Alt, 164,
    AltGr, 165,
    Backspace, 0x08,
    CapsLock, 20,
    ControlLeft, 162,
    ControlRight, 163,
    Delete, 46,
    DownArrow, 40,
    End, 35,
    Escape, 27,
    F1, 112,
    F10, 121,
    F11, 122,
    F12, 123,
    F2, 113,
    F3, 114,
    F4, 115,
    F5, 116,
    F6, 117,
    F7, 118,
    F8, 119,
    F9, 120,
    Home, 36,
    LeftArrow, 37,
    MetaLeft, 91,
    PageDown, 34,
    PageUp, 33,
    Return, 0x0D,
    RightArrow, 39,
    ShiftLeft, 160,
    ShiftRight, 161,
    Space, 32,
    Tab, 0x09,
    UpArrow, 38,
    PrintScreen, 44,
    ScrollLock, 145,
    Pause, 19,
    NumLock, 144,
    BackQuote, 192,
    Num1, 49,
    Num2, 50,
    Num3, 51,
    Num4, 52,
    Num5, 53,
    Num6, 54,
    Num7, 55,
    Num8, 56,
    Num9, 57,
    Num0, 48,
    Minus, 189,
    Equal, 187,
    KeyQ, 81,
    KeyW, 87,
    KeyE, 69,
    KeyR, 82,
    KeyT, 84,
    KeyY, 89,
    KeyU, 85,
    KeyI, 73,
    KeyO, 79,
    KeyP, 80,
    LeftBracket, 219,
    RightBracket, 221,
    KeyA, 65,
    KeyS, 83,
    KeyD, 68,
    KeyF, 70,
    KeyG, 71,
    KeyH, 72,
    KeyJ, 74,
    KeyK, 75,
    KeyL, 76,
    SemiColon, 186,
    Quote, 222,
    BackSlash, 220,
    IntlBackslash, 226,
    KeyZ, 90,
    KeyX, 88,
    KeyC, 67,
    KeyV, 86,
    KeyB, 66,
    KeyN, 78,
    KeyM, 77,
    Comma, 188,
    Dot, 190,
    Slash, 191,
    Insert, 45,
    //KP_RETURN, 13,
    KpMinus, 109,
    KpPlus, 107,
    KpMultiply, 106,
    KpDivide, 111,
    Kp0, 96,
    Kp1, 97,
    Kp2, 98,
    Kp3, 99,
    Kp4, 100,
    Kp5, 101,
    Kp6, 102,
    Kp7, 103,
    Kp8, 104,
    Kp9, 105,
    KpDelete, 110
}

#[cfg(feature = "windows-keycodes-only")]
pub(super) fn key_from_scan_code(scan: u32, extended: bool) -> Key {
    // Do not discard high bits: the synthetic left Ctrl from AltGr uses 0x021d.
    let scan = if extended && scan <= 0xff {
        scan | 0xe000
    } else {
        scan
    };
    match scan {
        0x01 => Key::Escape,
        0x02 => Key::Num1,
        0x03 => Key::Num2,
        0x04 => Key::Num3,
        0x05 => Key::Num4,
        0x06 => Key::Num5,
        0x07 => Key::Num6,
        0x08 => Key::Num7,
        0x09 => Key::Num8,
        0x0a => Key::Num9,
        0x0b => Key::Num0,
        0x0c => Key::Minus,
        0x0d => Key::Equal,
        0x0e => Key::Backspace,
        0x0f => Key::Tab,
        0x10 => Key::KeyQ,
        0x11 => Key::KeyW,
        0x12 => Key::KeyE,
        0x13 => Key::KeyR,
        0x14 => Key::KeyT,
        0x15 => Key::KeyY,
        0x16 => Key::KeyU,
        0x17 => Key::KeyI,
        0x18 => Key::KeyO,
        0x19 => Key::KeyP,
        0x1a => Key::LeftBracket,
        0x1b => Key::RightBracket,
        0x1c => Key::Return,
        0x1d => Key::ControlLeft,
        0x1e => Key::KeyA,
        0x1f => Key::KeyS,
        0x20 => Key::KeyD,
        0x21 => Key::KeyF,
        0x22 => Key::KeyG,
        0x23 => Key::KeyH,
        0x24 => Key::KeyJ,
        0x25 => Key::KeyK,
        0x26 => Key::KeyL,
        0x27 => Key::SemiColon,
        0x28 => Key::Quote,
        0x29 => Key::BackQuote,
        0x2a => Key::ShiftLeft,
        0x2b => Key::BackSlash,
        0x2c => Key::KeyZ,
        0x2d => Key::KeyX,
        0x2e => Key::KeyC,
        0x2f => Key::KeyV,
        0x30 => Key::KeyB,
        0x31 => Key::KeyN,
        0x32 => Key::KeyM,
        0x33 => Key::Comma,
        0x34 => Key::Dot,
        0x35 => Key::Slash,
        0x36 => Key::ShiftRight,
        0x37 => Key::KpMultiply,
        0x38 => Key::Alt,
        0x39 => Key::Space,
        0x3a => Key::CapsLock,
        0x3b => Key::F1,
        0x3c => Key::F2,
        0x3d => Key::F3,
        0x3e => Key::F4,
        0x3f => Key::F5,
        0x40 => Key::F6,
        0x41 => Key::F7,
        0x42 => Key::F8,
        0x43 => Key::F9,
        0x44 => Key::F10,
        0x45 | 0xe046 => Key::Pause,
        0x46 => Key::ScrollLock,
        0x47 => Key::Kp7,
        0x48 => Key::Kp8,
        0x49 => Key::Kp9,
        0x4a => Key::KpMinus,
        0x4b => Key::Kp4,
        0x4c => Key::Kp5,
        0x4d => Key::Kp6,
        0x4e => Key::KpPlus,
        0x4f => Key::Kp1,
        0x50 => Key::Kp2,
        0x51 => Key::Kp3,
        0x52 => Key::Kp0,
        0x53 => Key::KpDelete,
        0x56 => Key::IntlBackslash,
        0x57 => Key::F11,
        0x58 => Key::F12,
        0x70 => Key::KanaMode,
        0x71 | 0xe0f1 => Key::Lang2,
        0x72 | 0xe0f2 => Key::Lang1,
        0x73 => Key::IntlRo, // JIS Ro and ABNT C1 share this physical position.
        0x79 => Key::Convert,
        0x7b => Key::NonConvert,
        0x7d => Key::IntlYen,
        0x7e => Key::KpComma, // ABNT C2.
        0xe01c => Key::KpReturn,
        0xe01d => Key::ControlRight,
        0xe035 => Key::KpDivide,
        0x54 | 0xe037 => Key::PrintScreen,
        0xe038 => Key::AltGr,
        0xe045 => Key::NumLock,
        0xe047 => Key::Home,
        0xe048 => Key::UpArrow,
        0xe049 => Key::PageUp,
        0xe04b => Key::LeftArrow,
        0xe04d => Key::RightArrow,
        0xe04f => Key::End,
        0xe050 => Key::DownArrow,
        0xe051 => Key::PageDown,
        0xe052 => Key::Insert,
        0xe053 => Key::Delete,
        0xe05b => Key::MetaLeft,
        0xe05c => Key::MetaRight,
        _ => Key::Unknown(scan),
    }
}

#[cfg(test)]
mod test {
    use super::{code_from_key, key_from_code};
    #[test]
    fn test_reversible() {
        for code in 0..65535 {
            let key = key_from_code(code);
            if let Some(code2) = code_from_key(key) {
                assert_eq!(code, code2)
            } else {
                assert!(false, "We could not convert back code: {:?}", code);
            }
        }
    }
}

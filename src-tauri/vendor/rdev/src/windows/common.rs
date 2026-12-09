use crate::rdev::{Button, Event, EventType, Key};
#[cfg(not(feature = "windows-keycodes-only"))]
use crate::windows::keyboard::Keyboard;
#[cfg(not(feature = "windows-keycodes-only"))]
use crate::windows::keycodes::key_from_code;
#[cfg(feature = "windows-keycodes-only")]
use crate::windows::keycodes::key_from_scan_code;
#[cfg(not(feature = "windows-keycodes-only"))]
use lazy_static::lazy_static;
use std::convert::TryInto;
use std::os::raw::{c_int, c_short};
use std::ptr::null_mut;
#[cfg(not(feature = "windows-keycodes-only"))]
use std::sync::Mutex;
use std::time::SystemTime;
use winapi::shared::minwindef::{DWORD, HIWORD, LPARAM, LRESULT, WORD, WPARAM};
use winapi::shared::ntdef::LONG;
use winapi::shared::windef::HHOOK;
use winapi::um::errhandlingapi::GetLastError;
#[cfg(feature = "windows-keycodes-only")]
use winapi::um::winuser::{LLKHF_EXTENDED, VK_PACKET};
use winapi::um::winuser::{
    SetWindowsHookExA, KBDLLHOOKSTRUCT, MSLLHOOKSTRUCT, WHEEL_DELTA, WH_KEYBOARD_LL, WH_MOUSE_LL,
    WM_KEYDOWN, WM_KEYUP, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MBUTTONDOWN, WM_MBUTTONUP,
    WM_MOUSEHWHEEL, WM_MOUSEMOVE, WM_MOUSEWHEEL, WM_RBUTTONDOWN, WM_RBUTTONUP, WM_SYSKEYDOWN,
    WM_SYSKEYUP, WM_XBUTTONDOWN, WM_XBUTTONUP,
};
pub static mut HOOK: HHOOK = null_mut();
#[cfg(not(feature = "windows-keycodes-only"))]
lazy_static! {
    pub(crate) static ref KEYBOARD: Mutex<Keyboard> = Mutex::new(Keyboard::new().unwrap());
}

#[cfg(not(feature = "windows-keycodes-only"))]
pub unsafe fn get_code(lpdata: LPARAM) -> DWORD {
    let kb = *(lpdata as *const KBDLLHOOKSTRUCT);
    kb.vkCode
}
#[cfg(not(feature = "windows-keycodes-only"))]
pub unsafe fn get_scan_code(lpdata: LPARAM) -> DWORD {
    let kb = *(lpdata as *const KBDLLHOOKSTRUCT);
    kb.scanCode
}

unsafe fn keyboard_key(lpdata: LPARAM) -> Option<Key> {
    #[cfg(feature = "windows-keycodes-only")]
    {
        let key = &*(lpdata as *const KBDLLHOOKSTRUCT);
        // Windows puts a UTF-16 value in scanCode for a Unicode packet.
        if key.vkCode == VK_PACKET as u32 {
            return None;
        }
        Some(key_from_scan_code(key.scanCode, key.flags & LLKHF_EXTENDED != 0))
    }
    #[cfg(not(feature = "windows-keycodes-only"))]
    {
        Some(key_from_code(get_code(lpdata) as u16))
    }
}

pub unsafe fn get_point(lpdata: LPARAM) -> (LONG, LONG) {
    let mouse = *(lpdata as *const MSLLHOOKSTRUCT);
    (mouse.pt.x, mouse.pt.y)
}
// https://docs.microsoft.com/en-us/previous-versions/windows/desktop/legacy/ms644986(v=vs.85)
/// confusingly, this function returns a WORD (unsigned), but may be
/// interpreted as either signed or unsigned depending on context
pub unsafe fn get_delta(lpdata: LPARAM) -> WORD {
    let mouse = *(lpdata as *const MSLLHOOKSTRUCT);
    HIWORD(mouse.mouseData)
}
pub unsafe fn get_button_code(lpdata: LPARAM) -> WORD {
    let mouse = *(lpdata as *const MSLLHOOKSTRUCT);
    HIWORD(mouse.mouseData)
}

pub unsafe fn convert(param: WPARAM, lpdata: LPARAM) -> Option<EventType> {
    match param.try_into() {
        Ok(WM_KEYDOWN) | Ok(WM_SYSKEYDOWN) => keyboard_key(lpdata).map(EventType::KeyPress),
        Ok(WM_KEYUP) | Ok(WM_SYSKEYUP) => keyboard_key(lpdata).map(EventType::KeyRelease),
        Ok(WM_LBUTTONDOWN) => Some(EventType::ButtonPress(Button::Left)),
        Ok(WM_LBUTTONUP) => Some(EventType::ButtonRelease(Button::Left)),
        Ok(WM_MBUTTONDOWN) => Some(EventType::ButtonPress(Button::Middle)),
        Ok(WM_MBUTTONUP) => Some(EventType::ButtonRelease(Button::Middle)),
        Ok(WM_RBUTTONDOWN) => Some(EventType::ButtonPress(Button::Right)),
        Ok(WM_RBUTTONUP) => Some(EventType::ButtonRelease(Button::Right)),
        Ok(WM_XBUTTONDOWN) => {
            let code = get_button_code(lpdata) as u8;
            Some(EventType::ButtonPress(Button::Unknown(code)))
        }
        Ok(WM_XBUTTONUP) => {
            let code = get_button_code(lpdata) as u8;
            Some(EventType::ButtonRelease(Button::Unknown(code)))
        }
        Ok(WM_MOUSEMOVE) => {
            let (x, y) = get_point(lpdata);
            Some(EventType::MouseMove {
                x: x as f64,
                y: y as f64,
            })
        }
        Ok(WM_MOUSEWHEEL) => {
            let delta = get_delta(lpdata) as c_short;
            Some(EventType::Wheel {
                delta_x: 0,
                delta_y: (delta / WHEEL_DELTA) as i64,
            })
        }
        Ok(WM_MOUSEHWHEEL) => {
            let delta = get_delta(lpdata) as c_short;
            Some(EventType::Wheel {
                delta_x: (delta / WHEEL_DELTA) as i64,
                delta_y: 0,
            })
        }
        _ => None,
    }
}

pub unsafe fn convert_event(param: WPARAM, lpdata: LPARAM) -> Option<Event> {
    let event_type = convert(param, lpdata)?;
    #[cfg(feature = "windows-keycodes-only")]
    let name = None;
    #[cfg(not(feature = "windows-keycodes-only"))]
    let name = match event_type {
        EventType::KeyPress(_) => KEYBOARD
            .lock()
            .ok()
            .and_then(|mut keyboard| keyboard.get_name(lpdata)),
        _ => None,
    };
    Some(Event {
        event_type,
        time: SystemTime::now(),
        name,
    })
}

type RawCallback = unsafe extern "system" fn(code: c_int, param: WPARAM, lpdata: LPARAM) -> LRESULT;
pub enum HookError {
    Mouse(DWORD),
    Key(DWORD),
}

pub unsafe fn set_key_hook(callback: RawCallback) -> Result<(), HookError> {
    let hook = SetWindowsHookExA(WH_KEYBOARD_LL, Some(callback), null_mut(), 0);

    if hook.is_null() {
        let error = GetLastError();
        return Err(HookError::Key(error));
    }
    HOOK = hook;
    Ok(())
}

pub unsafe fn set_mouse_hook(callback: RawCallback) -> Result<(), HookError> {
    let hook = SetWindowsHookExA(WH_MOUSE_LL, Some(callback), null_mut(), 0);
    if hook.is_null() {
        let error = GetLastError();
        return Err(HookError::Mouse(error));
    }
    HOOK = hook;
    Ok(())
}

#[cfg(all(test, feature = "windows-keycodes-only"))]
mod tests {
    use super::*;
    use crate::rdev::Key;
    use winapi::um::winuser::LLKHF_EXTENDED;

    fn convert_key(message: u32, vk: u32, scan: u32, flags: u32) -> Option<EventType> {
        let hook = KBDLLHOOKSTRUCT {
            vkCode: vk,
            scanCode: scan,
            flags,
            time: 0,
            dwExtraInfo: 0,
        };
        let event = unsafe { convert_event(message as WPARAM, &hook as *const _ as LPARAM) }?;
        assert_eq!(event.name, None);
        Some(event.event_type)
    }

    #[test]
    fn uses_scan_code_when_layout_swaps_letter_positions() {
        let azerty_a = 0x41;
        assert_eq!(
            convert_key(WM_KEYDOWN, azerty_a, 0x10, 0),
            Some(EventType::KeyPress(Key::KeyQ))
        );
        assert_eq!(
            convert_key(WM_KEYUP, azerty_a, 0x10, 0),
            Some(EventType::KeyRelease(Key::KeyQ))
        );
    }

    #[test]
    fn extended_flag_distinguishes_right_modifiers_and_keypad() {
        for (vk, scan, flags, expected) in [
            (0x11, 0x1d, 0, Key::ControlLeft),
            (0x11, 0x1d, LLKHF_EXTENDED, Key::ControlRight),
            (0x12, 0x38, 0, Key::Alt),
            (0x12, 0x38, LLKHF_EXTENDED, Key::AltGr),
            (0x10, 0x2a, 0, Key::ShiftLeft),
            (0x10, 0x36, 0, Key::ShiftRight),
            (0x0d, 0x1c, 0, Key::Return),
            (0x0d, 0x1c, LLKHF_EXTENDED, Key::KpReturn),
            (0x2e, 0x53, 0, Key::KpDelete),
            (0x2e, 0x53, LLKHF_EXTENDED, Key::Delete),
        ] {
            assert_eq!(
                convert_key(WM_SYSKEYDOWN, vk, scan, flags),
                Some(EventType::KeyPress(expected))
            );
        }
    }

    #[test]
    fn altgr_synthetic_control_does_not_alias_the_physical_key() {
        assert_eq!(
            convert_key(WM_KEYDOWN, 0xa2, 0x021d, 0),
            Some(EventType::KeyPress(Key::Unknown(0x021d)))
        );
    }

    #[test]
    fn iso_jis_and_abnt_positions_stay_distinct() {
        for (vk, scan, expected) in [
            (0xdc, 0x2b, Key::BackSlash),
            (0xe2, 0x56, Key::IntlBackslash),
            (0xf2, 0x70, Key::KanaMode),
            (0xc1, 0x73, Key::IntlRo),
            (0xe2, 0x73, Key::IntlRo),
            (0x1c, 0x79, Key::Convert),
            (0x1d, 0x7b, Key::NonConvert),
            (0xdc, 0x7d, Key::IntlYen),
            (0xc2, 0x7e, Key::KpComma),
        ] {
            assert_eq!(
                convert_key(WM_KEYDOWN, vk, scan, 0),
                Some(EventType::KeyPress(expected))
            );
        }
    }

    #[test]
    fn unicode_packet_with_a_scan_like_value_has_no_physical_position() {
        assert_eq!(convert_key(WM_KEYDOWN, VK_PACKET as u32, 0x36, 0), None);
    }
}

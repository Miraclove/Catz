#![allow(clippy::upper_case_acronyms)]
use crate::macos::keyboard::Keyboard;
use crate::rdev::{Button, Event, EventType, Key};
use cocoa::base::id;
use core_graphics::event::{
    CGEvent, CGEventFlags, CGEventTapLocation, CGEventType, CGKeyCode, EventField,
};
use core_graphics::event_source::CGEventSourceStateID;
use lazy_static::lazy_static;
use std::convert::{TryFrom, TryInto};
use std::os::raw::c_void;
use std::sync::Mutex;
use std::time::SystemTime;

use crate::macos::keycodes::{
    code_from_key, iso_sensitive_code, key_from_code, macos_keyboard_form, macos_keyboard_type,
    macos_normalize_iso_keycode,
};

pub type CFMachPortRef = *const c_void;
pub type CFIndex = u64;
pub type CFAllocatorRef = id;
pub type CFRunLoopSourceRef = id;
pub type CFRunLoopRef = id;
pub type CFRunLoopMode = id;
pub type CGEventTapProxy = id;
pub type CGEventRef = CGEvent;

// https://developer.apple.com/documentation/coregraphics/cgeventtapplacement?language=objc
pub type CGEventTapPlacement = u32;
#[allow(non_upper_case_globals)]
pub const kCGHeadInsertEventTap: u32 = 0;

// https://developer.apple.com/documentation/coregraphics/cgeventtapoptions?language=objc
#[allow(non_upper_case_globals)]
#[repr(u32)]
pub enum CGEventTapOption {
    #[cfg(feature = "unstable_grab")]
    Default = 0,
    ListenOnly = 1,
}

lazy_static! {
    pub static ref KEYBOARD_STATE: Mutex<Keyboard> = Mutex::new(Keyboard::new().unwrap());
}

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGEventSourceKeyState(state: CGEventSourceStateID, key: CGKeyCode) -> bool;
}

/// Reports the current hardware state of a key supported by the macOS key map.
pub fn is_key_down(key: Key) -> Option<bool> {
    let code = code_from_key(key)?;
    let code = if cfg!(feature = "macos-keycodes-only") && iso_sensitive_code(code) {
        let form = macos_keyboard_form(macos_keyboard_type().into());
        macos_normalize_iso_keycode(code, form)
    } else {
        code
    };
    Some(unsafe { CGEventSourceKeyState(CGEventSourceStateID::HIDSystemState, code) })
}

fn event_key(event: &CGEvent) -> Option<Key> {
    let code = event
        .get_integer_value_field(EventField::KEYBOARD_EVENT_KEYCODE)
        .try_into()
        .ok()?;
    let code = if cfg!(feature = "macos-keycodes-only") && iso_sensitive_code(code) {
        let keyboard_type = event.get_integer_value_field(EventField::KEYBOARD_EVENT_KEYBOARD_TYPE);
        let form = i16::try_from(keyboard_type).ok().and_then(macos_keyboard_form);
        macos_normalize_iso_keycode(code, form)
    } else {
        code
    };
    Some(key_from_code(code))
}

// Device-dependent modifier bits from IOKit/hidsystem/IOLLEvent.h.
const LEFT_CONTROL: u64 = 0x0001;
const RIGHT_CONTROL: u64 = 0x2000;
const LEFT_SHIFT: u64 = 0x0002;
const RIGHT_SHIFT: u64 = 0x0004;
const LEFT_COMMAND: u64 = 0x0008;
const RIGHT_COMMAND: u64 = 0x0010;
const LEFT_OPTION: u64 = 0x0020;
const RIGHT_OPTION: u64 = 0x0040;

fn modifier_is_down(key: Key, flags: CGEventFlags) -> Option<bool> {
    use CGEventFlags as Flags;

    let (side, other_side, shared) = match key {
        Key::Alt => (LEFT_OPTION, RIGHT_OPTION, Flags::CGEventFlagAlternate),
        Key::AltGr => (RIGHT_OPTION, LEFT_OPTION, Flags::CGEventFlagAlternate),
        Key::ControlLeft => (LEFT_CONTROL, RIGHT_CONTROL, Flags::CGEventFlagControl),
        Key::ControlRight => (RIGHT_CONTROL, LEFT_CONTROL, Flags::CGEventFlagControl),
        Key::MetaLeft => (LEFT_COMMAND, RIGHT_COMMAND, Flags::CGEventFlagCommand),
        Key::MetaRight => (RIGHT_COMMAND, LEFT_COMMAND, Flags::CGEventFlagCommand),
        Key::ShiftLeft => (LEFT_SHIFT, RIGHT_SHIFT, Flags::CGEventFlagShift),
        Key::ShiftRight => (RIGHT_SHIFT, LEFT_SHIFT, Flags::CGEventFlagShift),
        Key::CapsLock => return Some(flags.contains(Flags::CGEventFlagAlphaShift)),
        Key::Function => return Some(flags.contains(Flags::CGEventFlagSecondaryFn)),
        _ => return None,
    };

    if flags.bits() & (side | other_side) != 0 {
        Some(flags.bits() & side != 0)
    } else {
        Some(flags.contains(shared))
    }
}

// https://developer.apple.com/documentation/coregraphics/cgeventmask?language=objc
pub type CGEventMask = u64;
#[allow(non_upper_case_globals)]
pub const kCGEventMaskForAllEvents: u64 = (1 << CGEventType::LeftMouseDown as u64)
    + (1 << CGEventType::LeftMouseUp as u64)
    + (1 << CGEventType::RightMouseDown as u64)
    + (1 << CGEventType::RightMouseUp as u64)
    + (1 << CGEventType::MouseMoved as u64)
    + (1 << CGEventType::LeftMouseDragged as u64)
    + (1 << CGEventType::RightMouseDragged as u64)
    + (1 << CGEventType::KeyDown as u64)
    + (1 << CGEventType::KeyUp as u64)
    + (1 << CGEventType::FlagsChanged as u64)
    + (1 << CGEventType::ScrollWheel as u64);

#[cfg(target_os = "macos")]
#[link(name = "Cocoa", kind = "framework")]
extern "C" {
    #[allow(improper_ctypes)]
    pub fn CGEventTapCreate(
        tap: CGEventTapLocation,
        place: CGEventTapPlacement,
        options: CGEventTapOption,
        eventsOfInterest: CGEventMask,
        callback: QCallback,
        user_info: id,
    ) -> CFMachPortRef;
    pub fn CFMachPortCreateRunLoopSource(
        allocator: CFAllocatorRef,
        tap: CFMachPortRef,
        order: CFIndex,
    ) -> CFRunLoopSourceRef;
    pub fn CFRunLoopAddSource(rl: CFRunLoopRef, source: CFRunLoopSourceRef, mode: CFRunLoopMode);
    pub fn CFRunLoopGetCurrent() -> CFRunLoopRef;
    pub fn CGEventTapEnable(tap: CFMachPortRef, enable: bool);
    pub fn CFRunLoopRun();

    pub static kCFRunLoopCommonModes: CFRunLoopMode;

}
pub type QCallback = unsafe extern "C" fn(
    proxy: CGEventTapProxy,
    _type: CGEventType,
    cg_event: CGEventRef,
    user_info: *mut c_void,
) -> CGEventRef;

pub unsafe fn convert(
    _type: CGEventType,
    cg_event: &CGEvent,
    keyboard_state: &mut Keyboard,
) -> Option<Event> {
    let option_type = match _type {
        CGEventType::LeftMouseDown => Some(EventType::ButtonPress(Button::Left)),
        CGEventType::LeftMouseUp => Some(EventType::ButtonRelease(Button::Left)),
        CGEventType::RightMouseDown => Some(EventType::ButtonPress(Button::Right)),
        CGEventType::RightMouseUp => Some(EventType::ButtonRelease(Button::Right)),
        CGEventType::MouseMoved => {
            let point = cg_event.location();
            Some(EventType::MouseMove {
                x: point.x,
                y: point.y,
            })
        }
        CGEventType::KeyDown => Some(EventType::KeyPress(event_key(cg_event)?)),
        CGEventType::KeyUp => Some(EventType::KeyRelease(event_key(cg_event)?)),
        CGEventType::FlagsChanged => {
            let code = cg_event.get_integer_value_field(EventField::KEYBOARD_EVENT_KEYCODE);
            let key = key_from_code(code.try_into().ok()?);
            if modifier_is_down(key, cg_event.get_flags())? {
                Some(EventType::KeyPress(key))
            } else {
                Some(EventType::KeyRelease(key))
            }
        }
        CGEventType::ScrollWheel => {
            let delta_y =
                cg_event.get_integer_value_field(EventField::SCROLL_WHEEL_EVENT_POINT_DELTA_AXIS_1);
            let delta_x =
                cg_event.get_integer_value_field(EventField::SCROLL_WHEEL_EVENT_POINT_DELTA_AXIS_2);
            Some(EventType::Wheel { delta_x, delta_y })
        }
        _ => None,
    };
    if let Some(event_type) = option_type {
        // Physical-key listeners can avoid querying the input method on the event tap thread.
        let name = match event_type {
            EventType::KeyPress(_) if !cfg!(feature = "macos-keycodes-only") => {
                let code =
                    cg_event.get_integer_value_field(EventField::KEYBOARD_EVENT_KEYCODE) as u32;
                let flags = cg_event.get_flags();
                keyboard_state.create_string_for_key(code, flags)
            }
            _ => None,
        };
        return Some(Event {
            event_type,
            time: SystemTime::now(),
            name,
        });
    }
    None
}

#[cfg(all(test, feature = "macos-keycodes-only"))]
mod tests {
    use super::*;
    use core_graphics::event_source::CGEventSource;

    #[test]
    fn converts_key_press_and_release_without_translating_text() {
        let mut keyboard = Keyboard::new().unwrap();
        let ansi_a = 0;
        for (is_down, event_type, expected) in [
            (true, CGEventType::KeyDown, EventType::KeyPress(Key::KeyA)),
            (false, CGEventType::KeyUp, EventType::KeyRelease(Key::KeyA)),
        ] {
            let source = CGEventSource::new(CGEventSourceStateID::HIDSystemState).unwrap();
            let native_event = CGEvent::new_keyboard_event(source, ansi_a, is_down).unwrap();
            let event = unsafe { convert(event_type, &native_event, &mut keyboard) }.unwrap();

            assert_eq!(event.event_type, expected);
            assert_eq!(event.name, None);
        }
    }

    #[test]
    fn uses_the_quartz_event_device_type_for_iso_positions() {
        let mut keyboard = Keyboard::new().unwrap();
        let third_party_iso_keyboard_type = 41;
        for (native_code, key) in [(0x0a, Key::BackQuote), (0x32, Key::IntlBackslash)] {
            let source = CGEventSource::new(CGEventSourceStateID::Private).unwrap();
            let event = CGEvent::new_keyboard_event(source, native_code, true).unwrap();
            event.set_integer_value_field(
                EventField::KEYBOARD_EVENT_KEYBOARD_TYPE,
                third_party_iso_keyboard_type,
            );
            let converted = unsafe { convert(CGEventType::KeyDown, &event, &mut keyboard) }.unwrap();
            assert_eq!(converted.event_type, EventType::KeyPress(key));
            assert_eq!(converted.name, None);
        }
    }

    #[test]
    fn releases_a_modifier_when_another_was_already_held() {
        let mut keyboard = Keyboard::new().unwrap();
        let source = CGEventSource::new(CGEventSourceStateID::Private).unwrap();
        let left_shift = code_from_key(Key::ShiftLeft).unwrap();
        let native_event = CGEvent::new_keyboard_event(source, left_shift, false).unwrap();
        native_event.set_type(CGEventType::FlagsChanged);
        native_event.set_flags(CGEventFlags::CGEventFlagCommand);

        let event =
            unsafe { convert(native_event.get_type(), &native_event, &mut keyboard) }.unwrap();

        assert_eq!(event.event_type, EventType::KeyRelease(Key::ShiftLeft));
    }

    #[test]
    fn left_and_right_control_are_independent() {
        let mut keyboard = Keyboard::new().unwrap();
        let control = CGEventFlags::CGEventFlagControl.bits();
        let keycode = code_from_key(Key::ControlRight).unwrap();
        for (right_down, expected) in [
            (true, EventType::KeyPress(Key::ControlRight)),
            (false, EventType::KeyRelease(Key::ControlRight)),
        ] {
            let source = CGEventSource::new(CGEventSourceStateID::Private).unwrap();
            let native_event = CGEvent::new_keyboard_event(source, keycode, right_down).unwrap();
            native_event.set_type(CGEventType::FlagsChanged);
            let bits = control | LEFT_CONTROL | if right_down { RIGHT_CONTROL } else { 0 };
            // The wrapper names the shared flags, while Quartz also carries device-specific bits.
            native_event.set_flags(unsafe { CGEventFlags::from_bits_unchecked(bits) });

            let event = unsafe { convert(native_event.get_type(), &native_event, &mut keyboard) };
            assert_eq!(event.unwrap().event_type, expected);
        }
    }
}

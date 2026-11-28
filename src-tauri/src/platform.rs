#[cfg(target_os = "windows")]
mod imp {
    use std::ffi::c_void;

    #[repr(C)]
    struct Point {
        x: i32,
        y: i32,
    }

    #[link(name = "user32")]
    extern "system" {
        fn GetCursorPos(point: *mut Point) -> i32;
        fn SetWindowDisplayAffinity(hwnd: isize, affinity: u32) -> i32;
    }

    pub fn cursor_position(_scale: f64) -> Option<(f64, f64)> {
        let mut point = Point { x: 0, y: 0 };
        let ok = unsafe { GetCursorPos(&mut point) };
        (ok != 0).then_some((point.x as f64, point.y as f64))
    }

    pub fn input_monitoring_granted() -> bool {
        true
    }

    pub fn request_input_monitoring() -> bool {
        true
    }

    pub fn accessibility_granted() -> bool {
        false
    }

    pub fn request_accessibility() -> bool {
        false
    }

    pub fn open_input_monitoring_settings() {}

    pub fn open_accessibility_settings() {}

    pub fn supported() -> bool {
        true
    }

    pub fn set_capture_excluded(hwnd: isize, excluded: bool) -> bool {
        if hwnd == 0 {
            return false;
        }
        if !excluded {
            return unsafe { SetWindowDisplayAffinity(hwnd, 0) } != 0;
        }
        // WDA_EXCLUDEFROMCAPTURE (Windows 10 2004+) with WDA_MONITOR fallback.
        if unsafe { SetWindowDisplayAffinity(hwnd, 0x11) } != 0 {
            return true;
        }
        (unsafe { SetWindowDisplayAffinity(hwnd, 0x01) }) != 0
    }

    #[allow(dead_code)]
    fn _assert_send(_: *mut c_void) {}
}

#[cfg(target_os = "macos")]
mod imp {
    use std::ffi::c_void;
    use std::process::Command;

    #[repr(C)]
    struct CGPoint {
        x: f64,
        y: f64,
    }

    type CGEventRef = *mut c_void;

    #[link(name = "ApplicationServices", kind = "framework")]
    extern "C" {
        fn CGEventCreate(source: *const c_void) -> CGEventRef;
        fn CGEventGetLocation(event: CGEventRef) -> CGPoint;
        fn CGPreflightListenEventAccess() -> u8;
        fn CGRequestListenEventAccess() -> u8;
        fn AXIsProcessTrusted() -> u8;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFRelease(cf: *const c_void);
    }

    pub fn cursor_position(scale: f64) -> Option<(f64, f64)> {
        unsafe {
            let event = CGEventCreate(std::ptr::null());
            if event.is_null() {
                return None;
            }
            let point = CGEventGetLocation(event);
            CFRelease(event as *const c_void);
            Some((point.x * scale, point.y * scale))
        }
    }

    pub fn input_monitoring_granted() -> bool {
        unsafe { CGPreflightListenEventAccess() != 0 }
    }

    pub fn request_input_monitoring() -> bool {
        unsafe { CGRequestListenEventAccess() != 0 }
    }

    pub fn accessibility_granted() -> bool {
        unsafe { AXIsProcessTrusted() != 0 }
    }

    pub fn request_accessibility() -> bool {
        let _ = Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")
            .spawn();
        accessibility_granted()
    }

    pub fn open_input_monitoring_settings() {
        let _ = Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent")
            .spawn();
    }

    pub fn open_accessibility_settings() {
        let _ = Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")
            .spawn();
    }

    pub fn supported() -> bool {
        true
    }

    pub fn set_capture_excluded(_hwnd: isize, _excluded: bool) -> bool {
        false
    }
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
mod imp {
    pub fn cursor_position(_scale: f64) -> Option<(f64, f64)> {
        None
    }

    pub fn input_monitoring_granted() -> bool {
        false
    }

    pub fn request_input_monitoring() -> bool {
        false
    }

    pub fn accessibility_granted() -> bool {
        false
    }

    pub fn request_accessibility() -> bool {
        false
    }

    pub fn open_input_monitoring_settings() {}

    pub fn open_accessibility_settings() {}

    pub fn supported() -> bool {
        false
    }

    pub fn set_capture_excluded(_hwnd: isize, _excluded: bool) -> bool {
        false
    }
}

pub use imp::*;

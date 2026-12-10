#[cfg(target_os = "windows")]
mod imp {
    use std::ffi::c_void;
    use std::io;
    use std::os::windows::ffi::OsStrExt;
    use std::path::Path;

    use winreg::{enums::HKEY_CURRENT_USER, RegKey};

    #[repr(C)]
    struct Point {
        x: i32,
        y: i32,
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentPackageFullName(length: *mut u32, name: *mut u16) -> i32;
    }

    pub fn has_package_identity() -> bool {
        const ERROR_INSUFFICIENT_BUFFER: i32 = 122;
        let mut length = 0;
        let result = unsafe { GetCurrentPackageFullName(&mut length, std::ptr::null_mut()) };
        result == ERROR_INSUFFICIENT_BUFFER
    }

    #[link(name = "user32")]
    extern "system" {
        fn GetCursorPos(point: *mut Point) -> i32;
        fn GetForegroundWindow() -> isize;
        fn SetForegroundWindow(hwnd: isize) -> i32;
        fn IsWindow(hwnd: isize) -> i32;
        fn SetWindowDisplayAffinity(hwnd: isize, affinity: u32) -> i32;
        fn CreateIcon(
            instance: isize,
            width: i32,
            height: i32,
            planes: u8,
            bits_per_pixel: u8,
            mask: *const u8,
            colors: *const u8,
        ) -> isize;
        fn DestroyIcon(icon: isize) -> i32;
        fn SendMessageW(hwnd: isize, message: u32, wparam: usize, lparam: isize) -> isize;
    }

    #[link(name = "shell32")]
    extern "system" {
        fn ShellExecuteW(
            hwnd: isize,
            operation: *const u16,
            file: *const u16,
            parameters: *const u16,
            directory: *const u16,
            show: i32,
        ) -> isize;
    }

    pub fn open_external(target: &std::ffi::OsStr) -> io::Result<()> {
        shell_open(target, None)
    }

    pub fn open_update_installer(path: &Path, restart: bool) -> io::Result<()> {
        if !restart {
            return open_external(path.as_os_str());
        }
        let parameters = format!("/P /UPDATE /WAITPID={}", std::process::id());
        shell_open(path.as_os_str(), Some(&parameters))
    }

    pub fn can_update_in_place() -> bool {
        // The per-user NSIS installer restores the destination from this key.
        let directory = RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey(r"Software\miraclove\Catz")
            .and_then(|key| key.get_value::<std::ffi::OsString, _>(""));
        let (Ok(executable), Ok(directory)) = (std::env::current_exe(), directory) else {
            return false;
        };
        is_installed_executable(&executable, Path::new(&directory))
    }

    fn is_installed_executable(executable: &Path, directory: &Path) -> bool {
        if !directory.is_absolute() || !directory.join("uninstall.exe").is_file() {
            return false;
        }
        let (Ok(executable), Ok(installed)) = (
            executable.canonicalize(),
            directory.join("catz.exe").canonicalize(),
        ) else {
            return false;
        };
        executable == installed
    }

    fn shell_open(target: &std::ffi::OsStr, parameters: Option<&str>) -> io::Result<()> {
        let target: Vec<u16> = target.encode_wide().chain(Some(0)).collect();
        let parameters = parameters.map(|value| value.encode_utf16().chain(Some(0)).collect::<Vec<_>>());
        let result = unsafe {
            ShellExecuteW(
                0,
                std::ptr::null(),
                target.as_ptr(),
                parameters.as_ref().map_or(std::ptr::null(), |value| value.as_ptr()),
                std::ptr::null(),
                1,
            )
        };
        if result > 32 {
            Ok(())
        } else {
            Err(io::Error::other(format!("ShellExecuteW returned {result}")))
        }
    }

    pub struct WindowIcon(isize);

    impl WindowIcon {
        pub fn from_rgba(rgba: &[u8], side: u32) -> io::Result<Self> {
            let dimension = side as usize;
            let rgba_len = dimension
                .checked_mul(dimension)
                .and_then(|pixels| pixels.checked_mul(4));
            if side == 0 || side > i32::MAX as u32 || rgba_len != Some(rgba.len()) {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidInput,
                    "Invalid icon dimensions",
                ));
            }
            let mask_stride = dimension.div_ceil(16) * 2;
            let mut mask = vec![0; dimension * mask_stride];
            let mut bgra = rgba.to_vec();
            for (index, pixel) in bgra.chunks_exact_mut(4).enumerate() {
                pixel.swap(0, 2);
                if pixel[3] == 0 {
                    let (x, y) = (index % dimension, index / dimension);
                    mask[y * mask_stride + x / 8] |= 0x80 >> (x % 8);
                }
            }
            // CreateIcon copies the color pixels and the word-aligned transparency mask.
            let icon = unsafe {
                CreateIcon(0, side as i32, side as i32, 1, 32, mask.as_ptr(), bgra.as_ptr())
            };
            if icon == 0 {
                return Err(io::Error::last_os_error());
            }
            Ok(Self(icon))
        }

        pub fn apply(&self, hwnd: isize) {
            const WM_SETICON: u32 = 0x0080;
            const ICON_SMALL: usize = 0;
            const ICON_BIG: usize = 1;
            // The icon remains owned by the application while either window uses it.
            unsafe {
                SendMessageW(hwnd, WM_SETICON, ICON_SMALL, self.0);
                SendMessageW(hwnd, WM_SETICON, ICON_BIG, self.0);
            }
        }
    }

    impl Drop for WindowIcon {
        fn drop(&mut self) {
            unsafe { DestroyIcon(self.0) };
        }
    }

    pub fn cursor_position(_scale: f64) -> Option<(f64, f64)> {
        let mut point = Point { x: 0, y: 0 };
        let ok = unsafe { GetCursorPos(&mut point) };
        (ok != 0).then_some((point.x as f64, point.y as f64))
    }

    pub fn foreground_window() -> isize {
        unsafe { GetForegroundWindow() }
    }

    pub fn restore_foreground(owner: isize, previous: isize) {
        if previous != 0 && previous != owner && foreground_window() == owner {
            unsafe {
                if IsWindow(previous) != 0 {
                    SetForegroundWindow(previous);
                }
            }
        }
    }

    pub fn input_monitoring_granted() -> bool {
        true
    }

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

    pub fn open_external(target: &std::ffi::OsStr) -> std::io::Result<()> {
        Command::new("open").arg(target).spawn().map(|_| ())
    }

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
        fn CGEventSourceButtonState(state: i32, button: u32) -> bool;
        fn CGEventSourceFlagsState(state: i32) -> u64;
        fn CGPreflightListenEventAccess() -> u8;
    }

    #[link(name = "IOKit", kind = "framework")]
    extern "C" {
        fn IOHIDCheckAccess(request_type: u32) -> u32;
        fn IOHIDRequestAccess(request_type: u32) -> bool;
    }

    #[link(name = "CoreServices", kind = "framework")]
    extern "C" {
        fn LSRegisterURL(url: *const c_void, update: u8) -> i32;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFBundleGetMainBundle() -> *const c_void;
        fn CFBundleCopyBundleURL(bundle: *const c_void) -> *const c_void;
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

    pub fn primary_mouse_button_pressed() -> bool {
        const COMBINED_SESSION: i32 = 0;
        const LEFT_MOUSE_BUTTON: u32 = 0;
        unsafe { CGEventSourceButtonState(COMBINED_SESSION, LEFT_MOUSE_BUTTON) }
    }

    pub fn control_pressed() -> bool {
        const COMBINED_SESSION: i32 = 0;
        const CONTROL: u64 = 1 << 18;
        unsafe { CGEventSourceFlagsState(COMBINED_SESSION) & CONTROL != 0 }
    }

    pub fn setup_input_monitoring() -> std::io::Result<()> {
        const LISTEN_EVENT: u32 = 1;
        const ACCESS_UNKNOWN: u32 = 2;
        if unsafe { IOHIDCheckAccess(LISTEN_EVENT) } != ACCESS_UNKNOWN {
            return open_input_monitoring_settings();
        }

        // The macOS prompt adds Catz to the list when the user opens System Settings from it.
        unsafe {
            // System Settings resolves the permission row through Launch Services.
            let bundle = CFBundleGetMainBundle();
            if !bundle.is_null() {
                let url = CFBundleCopyBundleURL(bundle);
                if !url.is_null() {
                    LSRegisterURL(url, 0);
                    CFRelease(url);
                }
            }
            IOHIDRequestAccess(LISTEN_EVENT);
        }
        Ok(())
    }

    fn open_input_monitoring_settings() -> std::io::Result<()> {
        let status = Command::new("/usr/bin/open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent")
            .status()?;
        if status.success() {
            Ok(())
        } else {
            Err(std::io::Error::other(format!("Could not open Input Monitoring ({status}).")))
        }
    }

    pub fn supported() -> bool {
        true
    }

    pub fn set_capture_excluded(_hwnd: isize, _excluded: bool) -> bool {
        false
    }
}

#[cfg(target_os = "linux")]
mod imp {
    use gtk::gdk::{
        self,
        prelude::{DisplayExtManual, SeatExt},
    };

    pub fn supported() -> bool {
        // XWayland cannot see input delivered to native Wayland applications.
        !matches!(std::env::var("XDG_SESSION_TYPE").as_deref(), Ok("wayland"))
            && gdk::Display::default().is_some_and(|display| display.backend().is_x11())
    }

    pub fn input_monitoring_granted() -> bool {
        true
    }

    pub fn primary_mouse_button_pressed() -> Option<bool> {
        let pointer = gdk::Display::default()?.default_seat()?.pointer()?;
        let root = gdk::Screen::default()?.root_window()?;
        let (_, _, _, modifiers) = root.device_position_double(&pointer);
        Some(modifiers.contains(gdk::ModifierType::BUTTON1_MASK))
    }
}

#[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
mod imp {
    pub fn cursor_position(_scale: f64) -> Option<(f64, f64)> {
        None
    }

    pub fn input_monitoring_granted() -> bool {
        false
    }

    pub fn supported() -> bool {
        false
    }

    pub fn set_capture_excluded(_hwnd: isize, _excluded: bool) -> bool {
        false
    }
}

pub use imp::*;

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
pub fn open_external(target: &std::ffi::OsStr) -> std::io::Result<()> {
    std::process::Command::new("xdg-open").arg(target).spawn().map(|_| ())
}

pub(crate) struct Launcher {
    pub executable: std::path::PathBuf,
    pub arguments: &'static [&'static str],
}

impl Launcher {
    pub fn mcp_args(&self) -> impl Iterator<Item = &'static str> {
        self.arguments.iter().copied().chain(["--mcp"])
    }
}

pub(crate) fn launcher() -> std::io::Result<Launcher> {
    #[cfg(target_os = "windows")]
    if has_package_identity() {
        let local = dirs::data_local_dir()
            .ok_or_else(|| std::io::Error::other("Could not locate the Catz app execution alias"))?;
        return Ok(Launcher {
            executable: local.join("Microsoft").join("WindowsApps").join("catz.exe"),
            arguments: &[],
        });
    }
    #[cfg(target_os = "linux")]
    if let Some(path) = std::env::var_os("APPIMAGE").map(std::path::PathBuf::from) {
        if path.is_absolute() && path.is_file() {
            return Ok(Launcher {
                executable: path,
                arguments: appimage_arguments(
                    std::env::var_os("APPDIR").as_deref(),
                    std::env::var_os("APPIMAGE_EXTRACT_AND_RUN").is_some(),
                ),
            });
        }
    }
    Ok(Launcher {
        executable: std::env::current_exe()?,
        arguments: &[],
    })
}

#[cfg(target_os = "linux")]
fn appimage_arguments(appdir: Option<&std::ffi::OsStr>, extract_and_run: bool) -> &'static [&'static str] {
    // The type 2 runtime consumes the command-line flag and passes its extraction directory to AppRun.
    let extracted = appdir
        .and_then(|dir| std::path::Path::new(dir).file_name())
        .is_some_and(|name| name.as_encoded_bytes().starts_with(b"appimage_extracted_"));
    if extract_and_run || extracted {
        &["--appimage-extract-and-run"]
    } else {
        &[]
    }
}

pub(crate) const MAC_APP_STORE: bool = cfg!(all(target_os = "macos", feature = "mac-app-store"));

#[cfg(not(target_os = "windows"))]
pub fn can_update_in_place() -> bool {
    false
}

#[cfg(not(target_os = "windows"))]
pub fn open_update_installer(path: &std::path::Path, _restart: bool) -> std::io::Result<()> {
    open_external(path.as_os_str())
}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::*;
    use std::ffi::OsStr;

    #[test]
    fn appimage_launcher_preserves_the_current_launch_mode() {
        let flag = ["--appimage-extract-and-run"];
        assert_eq!(
            appimage_arguments(Some(OsStr::new("/tmp/appimage_extracted_fixture")), false),
            flag
        );
        assert_eq!(appimage_arguments(None, true), flag);
        assert!(appimage_arguments(Some(OsStr::new("/tmp/.mount_Catzabc")), false).is_empty());
    }
}

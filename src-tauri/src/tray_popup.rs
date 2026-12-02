use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};

use crate::runtime::Runtime;

pub(crate) const LABEL: &str = "tray-menu";
const WIDTH: u32 = 244;
const HEIGHT: u32 = 326;

#[derive(Clone, Deserialize, Serialize)]
pub(crate) struct CatAppearance {
    label: String,
    custom: bool,
    coat: serde_json::Value,
}

#[derive(Default)]
pub(crate) struct TrayPopup(Mutex<PopupState>);

#[derive(Default)]
struct PopupState {
    disabled: bool,
    ready: bool,
    showing: bool,
    pending: Option<(f64, f64)>,
    appearance: Option<CatAppearance>,
    #[cfg(target_os = "windows")]
    previous_foreground: isize,
}

impl TrayPopup {
    fn state(&self) -> std::sync::MutexGuard<'_, PopupState> {
        self.0.lock().unwrap_or_else(|error| error.into_inner())
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct MenuState {
    language: String,
    mac_app_store: bool,
    paused: bool,
    privacy_mode: bool,
    reduced_motion: bool,
    visible: bool,
    appearance: Option<CatAppearance>,
}

fn content(app: &AppHandle) -> MenuState {
    let runtime = app.state::<Runtime>();
    let settings = runtime.settings();
    let appearance = app.state::<TrayPopup>().state().appearance.clone();
    MenuState {
        language: settings.language,
        mac_app_store: crate::platform::MAC_APP_STORE,
        paused: settings.paused,
        privacy_mode: settings.privacy_mode,
        reduced_motion: settings.reduced_motion,
        visible: runtime.pet_presence().visible,
        appearance,
    }
}

pub(crate) fn enabled(app: &AppHandle) -> bool {
    cfg!(any(target_os = "windows", target_os = "macos"))
        && !app.state::<TrayPopup>().state().disabled
}

pub(crate) fn prepare(app: &AppHandle) -> tauri::Result<()> {
    let builder = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("tray-menu.html".into()))
        .title("Catz")
        .inner_size(f64::from(WIDTH), f64::from(HEIGHT))
        .resizable(false)
        .decorations(false)
        .transparent(!crate::platform::MAC_APP_STORE)
        .shadow(crate::platform::MAC_APP_STORE)
        .skip_taskbar(true)
        .always_on_top(true)
        .focused(false)
        .visible(false);
    #[cfg(target_os = "windows")]
    let builder = match crate::desktop::webview_profile(app) {
        Some(profile) => builder.data_directory(profile),
        None => builder,
    };
    let _window = builder.build()?;
    #[cfg(all(target_os = "macos", feature = "mac-app-store"))]
    crate::native_canvas::prepare_popup(&_window)?;
    Ok(())
}

pub(crate) fn use_native_menu(app: &AppHandle) {
    hide(app);
    app.state::<TrayPopup>().state().disabled = true;
    crate::desktop::refresh_tray_menu(app);
}

struct Placement {
    position: PhysicalPosition<i32>,
    size: PhysicalSize<u32>,
    above: bool,
    anchor_x: f64,
}

fn place(
    point: PhysicalPosition<f64>,
    origin: PhysicalPosition<i32>,
    work: PhysicalSize<u32>,
    dpi: f64,
) -> Placement {
    let width = (f64::from(WIDTH) * dpi).round().min(f64::from(work.width));
    let height = (f64::from(HEIGHT) * dpi).round().min(f64::from(work.height));
    let left = f64::from(origin.x);
    let top = f64::from(origin.y);
    let right = left + f64::from(work.width);
    let bottom = top + f64::from(work.height);
    let above = point.y - top >= bottom - point.y;
    let x = (point.x + 23.0 * dpi - width).clamp(left, right - width);
    let gap = 3.0 * dpi;
    let y = if above { point.y - height - gap } else { point.y + gap };
    let y = y.clamp(top, bottom - height);
    Placement {
        position: PhysicalPosition::new(x.round() as i32, y.round() as i32),
        size: PhysicalSize::new(width as u32, height as u32),
        above,
        anchor_x: (point.x - x) / dpi,
    }
}

pub(crate) fn open(app: &AppHandle, point: PhysicalPosition<f64>) -> tauri::Result<()> {
    #[cfg(target_os = "macos")]
    let point = {
        // Core Graphics and monitor_from_point use global screen points on macOS.
        if let Some(cursor) = crate::platform::cursor_position(1.0) {
            cursor
        } else {
            let scale = app.primary_monitor()?.map_or(1.0, |monitor| monitor.scale_factor());
            (point.x / scale, point.y / scale)
        }
    };
    #[cfg(not(target_os = "macos"))]
    let point = (point.x, point.y);
    open_at(app, point)
}

fn open_at(app: &AppHandle, (x, y): (f64, f64)) -> tauri::Result<()> {
    let popup = app.state::<TrayPopup>();
    {
        let mut state = popup.state();
        if !state.ready {
            state.pending = Some((x, y));
            return Ok(());
        }
    }

    let window = app.get_webview_window(LABEL).ok_or(tauri::Error::WindowNotFound)?;
    let monitor = app
        .monitor_from_point(x, y)?
        .or_else(|| app.primary_monitor().ok().flatten())
        .ok_or(tauri::Error::WindowNotFound)?;
    let area = monitor.work_area();
    let scale = monitor.scale_factor();
    #[cfg(target_os = "macos")]
    let point = tauri::LogicalPosition::new(x, y).to_physical(scale);
    #[cfg(not(target_os = "macos"))]
    let point = PhysicalPosition::new(x, y);
    let placement = place(point, area.position, area.size, scale);
    #[cfg(target_os = "macos")]
    {
        window.set_position(placement.position.to_logical::<f64>(scale))?;
        window.set_size(placement.size.to_logical::<f64>(scale))?;
    }
    #[cfg(not(target_os = "macos"))]
    {
        window.set_position(placement.position)?;
        window.set_size(placement.size)?;
    }
    let mut payload = serde_json::to_value(content(app))?;
    payload["above"] = placement.above.into();
    payload["anchorX"] = placement.anchor_x.into();
    app.emit_to(LABEL, "tray-menu-open", payload)?;
    {
        let mut state = popup.state();
        #[cfg(target_os = "windows")]
        if !state.showing {
            state.previous_foreground = crate::platform::foreground_window();
        }
        state.showing = true;
    }
    window.show()?;
    window.set_focus()
}

pub(crate) fn ready(app: &AppHandle) {
    let popup = app.state::<TrayPopup>();
    let pending = {
        let mut state = popup.state();
        state.ready = true;
        state.pending.take()
    };
    if let Some(point) = pending {
        if let Err(error) = open_at(app, point) {
            eprintln!("Could not open Catz tray menu: {error}");
            use_native_menu(app);
        }
    }
}

pub(crate) fn hide(app: &AppHandle) {
    let popup = app.state::<TrayPopup>();
    let mut state = popup.state();
    state.pending = None;
    if !std::mem::take(&mut state.showing) {
        return;
    }
    #[cfg(target_os = "windows")]
    let previous = std::mem::take(&mut state.previous_foreground);
    drop(state);

    if let Some(window) = app.get_webview_window(LABEL) {
        let _ = app.emit_to(LABEL, "tray-menu-close", ());
        #[cfg(target_os = "windows")]
        if let Ok(hwnd) = window.hwnd() {
            crate::platform::restore_foreground(hwnd.0 as isize, previous);
        }
        let _ = window.hide();
    }
}

pub(crate) fn refresh(app: &AppHandle) {
    let showing = app.state::<TrayPopup>().state().showing;
    if showing {
        let _ = app.emit_to(LABEL, "tray-menu-state", content(app));
    }
}

pub(crate) fn set_appearance(app: &AppHandle, appearance: CatAppearance) {
    app.state::<TrayPopup>().state().appearance = Some(appearance);
    refresh(app);
}

pub(crate) fn on_main(
    window: &WebviewWindow,
    action: impl FnOnce(&AppHandle) + Send + 'static,
) -> Result<(), String> {
    if window.label() != LABEL {
        return Err("Only the tray menu can make this request.".into());
    }
    let app = window.app_handle().clone();
    window.run_on_main_thread(move || action(&app)).map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn places_menu_above_bottom_tray_on_a_scaled_secondary_display() {
        let origin = PhysicalPosition::new(-1920, 0);
        let work = PhysicalSize::new(1920, 1030);
        let menu = place(PhysicalPosition::new(-18.0, 1053.0), origin, work, 1.25);

        assert!(menu.above);
        assert_eq!(menu.size, PhysicalSize::new(305, 408));
        assert_eq!(menu.position.x + menu.size.width as i32, 0);
        assert_eq!(menu.position.y + menu.size.height as i32, 1030);
    }

    #[test]
    fn places_menu_below_top_tray_and_inside_left_work_area() {
        let origin = PhysicalPosition::new(24, 35);
        let work = PhysicalSize::new(1256, 685);
        let menu = place(PhysicalPosition::new(32.0, 12.0), origin, work, 1.0);

        assert!(!menu.above);
        assert_eq!(menu.position, origin);
        assert_eq!(menu.anchor_x, 8.0);
    }
}

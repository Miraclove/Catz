use std::error::Error;
#[cfg(target_os = "windows")]
use std::sync::Mutex;

use tauri::image::Image;
use tauri::menu::{ContextMenu, Menu, MenuBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    App, AppHandle, Emitter, LogicalPosition, Manager, PhysicalPosition, PhysicalSize, Runtime as TauriRuntime,
    WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};

use crate::labels;
use crate::runtime::Runtime;
use crate::settings::{Settings, WindowPos};

const MAIN_LABEL: &str = "main";
const SETTINGS_LABEL: &str = "settings";
const TRAY_ID: &str = "catz-tray";
const DESKTOP_ICON_SIZE: u32 = 32;

#[cfg(target_os = "windows")]
#[derive(Default)]
struct WindowIcons(Mutex<Option<crate::platform::WindowIcon>>);

pub fn setup(app: &mut App, runtime: Runtime) -> Result<(), Box<dyn Error>> {
    app.manage(runtime.clone());
    #[cfg(target_os = "windows")]
    app.manage(WindowIcons::default());

    #[cfg(target_os = "macos")]
    {
        let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
    }

    let settings = runtime.settings();
    build_tray(app, &runtime)?;
    let main = build_main_window(app, &settings)?;
    restore_position(app, &main, &runtime);

    #[cfg(target_os = "windows")]
    {
        if let Ok(hwnd) = main.hwnd() {
            crate::platform::set_capture_excluded(hwnd.0 as isize, settings.privacy_mode);
        }
    }

    let _ = main.set_ignore_cursor_events(true);
    main.show()?;
    // Some Windows/WebView2 combinations keep the webview at its default
    // 800x600 when the window was built hidden; force a relayout.
    let _ = main.set_size(tauri::LogicalSize::new(564.0, 480.0));
    runtime.apply_window_settings(&settings);

    if let Err(error) = build_settings_window(app.handle()) {
        eprintln!("failed to pre-create settings window: {error}");
    }
    runtime.start();
    Ok(())
}

fn build_main_window(app: &App, settings: &Settings) -> Result<WebviewWindow, Box<dyn Error>> {
    let window = WebviewWindowBuilder::new(
        app,
        MAIN_LABEL,
        WebviewUrl::App("index.html".into()),
    )
    .title("Catz")
    .inner_size(564.0, 480.0)
    .resizable(false)
    .decorations(false)
    .transparent(true)
    .shadow(false)
    .always_on_top(settings.always_on_top)
    .skip_taskbar(true)
    .focusable(false)
    .focused(false)
    .visible(false)
    .build()?;
    Ok(window)
}

fn monitor_candidates(app: &AppHandle) -> Vec<tauri::Monitor> {
    let mut monitors = app.available_monitors().unwrap_or_default();
    if monitors.is_empty() {
        if let Ok(Some(monitor)) = app.primary_monitor() {
            monitors.push(monitor);
        }
    }
    monitors
}

fn position_is_visible(app: &AppHandle, position: WindowPos, size: PhysicalSize<u32>) -> bool {
    monitor_candidates(app).iter().any(|monitor| {
        let origin = monitor.position();
        let area = monitor.size();
        let x_overlap = position.x < origin.x + area.width as i32 - 24
            && position.x + size.width as i32 > origin.x + 24;
        let y_overlap = position.y < origin.y + area.height as i32 - 24
            && position.y + size.height as i32 > origin.y + 24;
        x_overlap && y_overlap
    })
}

fn default_position(
    app: &AppHandle,
    window: &WebviewWindow,
    target: Option<tauri::Monitor>,
) -> Option<PhysicalPosition<i32>> {
    let monitor = target.or_else(|| app.primary_monitor().ok().flatten())?;
    let scale = monitor.scale_factor();
    let size = window.outer_size().ok()?;
    let margin = (24.0 * scale).round() as i32;
    let x = monitor.position().x + monitor.size().width as i32 - size.width as i32 - margin;
    let y = monitor.position().y + monitor.size().height as i32 - size.height as i32 - margin;
    Some(PhysicalPosition::new(x, y))
}

fn restore_position(app: &App, window: &WebviewWindow, runtime: &Runtime) {
    let size = window.outer_size().unwrap_or(PhysicalSize::new(564, 480));
    let saved = runtime.saved_window_position();
    if let Some(position) = saved {
        if position_is_visible(app.handle(), position, size) {
            let _ = window.set_position(PhysicalPosition::new(position.x, position.y));
            return;
        }
    }
    if let Some(position) = default_position(app.handle(), window, None) {
        let _ = window.set_position(position);
        runtime.remember_window_position(position.x, position.y);
    }
}

pub fn reset_position(app: &AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window(MAIN_LABEL)
        .ok_or_else(|| "main window not found".to_string())?;
    let monitor = window
        .current_monitor()
        .map_err(|error| error.to_string())?
        .or_else(|| app.primary_monitor().ok().flatten());
    let position = default_position(app, &window, monitor)
        .ok_or_else(|| "no monitor available".to_string())?;    window
        .set_position(position)
        .map_err(|error| error.to_string())?;
    if let Some(runtime) = app.try_state::<Runtime>() {
        runtime.remember_window_position(position.x, position.y);
        runtime.save_now();
    }
    Ok(())
}

pub fn show_settings_window(app: &AppHandle) {
    show_settings(app, false);
}

pub fn show_updates_window(app: &AppHandle) {
    show_settings(app, true);
}

fn show_settings(app: &AppHandle, updates: bool) {
    let app = app.clone();
    std::thread::spawn(move || {
        let window = match app.get_webview_window(SETTINGS_LABEL).map_or_else(
            || build_settings_window(&app),
            Ok,
        ) {
            Ok(window) => window,
            Err(error) => {
                eprintln!("failed to create settings window: {error}");
                return;
            }
        };
        let _ = window.set_always_on_top(true);
        let _ = window.show();
        let _ = window.set_focus();
        if updates {
            let _ = window.emit("show-software-update", ());
        }
    });
}

fn build_settings_window(app: &AppHandle) -> Result<WebviewWindow, Box<dyn Error>> {
    let language = app
        .try_state::<Runtime>()
        .map(|runtime| runtime.settings().language)
        .unwrap_or_else(|| "en".into());
    let window = WebviewWindowBuilder::new(
        app,
        SETTINGS_LABEL,
        WebviewUrl::App("settings.html".into()),
    )
    .title(labels::text(&language, "settings_window"))
    .inner_size(800.0, 600.0)
    .resizable(false)
    .decorations(false)
    .transparent(true)
    .shadow(true)
    .always_on_top(true)
    .center()
    .visible(false)
    .focused(false)
    .build()?;
    #[cfg(target_os = "windows")]
    {
        let target = window.clone();
        window.run_on_main_thread(move || {
            let state = target.state::<WindowIcons>();
            let icon = state.0.lock().unwrap_or_else(|error| error.into_inner());
            if let Some(icon) = icon.as_ref() {
                apply_window_icon(&target, icon);
            }
        })?;
    }
    Ok(window)
}

pub fn open_pet_menu(app: &AppHandle, x: Option<f64>, y: Option<f64>) -> Result<(), String> {
    let language = app
        .try_state::<Runtime>()
        .map(|runtime| runtime.settings().language)
        .unwrap_or_else(|| "en".into());
    let menu = MenuBuilder::new(app)
        .text("settings", labels::text(&language, "settings"))
        .text("pause", labels::text(&language, "pause"))
        .text("privacy", labels::text(&language, "privacy"))
        .text("toggle", labels::text(&language, "toggle"))
        .separator()
        .text("quit", labels::text(&language, "quit"))
        .build()
        .map_err(|error| error.to_string())?;
    let window = app
        .get_webview_window(MAIN_LABEL)
        .ok_or_else(|| "main window not found".to_string())?;
    let position = LogicalPosition::new(x.unwrap_or(18.0), y.unwrap_or(18.0));
    menu.popup_at(window.as_ref().window(), position)
        .map_err(|error| error.to_string())
}

fn build_tray_menu<M: Manager<R>, R: TauriRuntime>(
    manager: &M,
    language: &str,
) -> tauri::Result<Menu<R>> {
    MenuBuilder::new(manager)
        .text("toggle", labels::text(language, "toggle"))
        .text("settings", labels::text(language, "settings"))
        .text("updates", labels::text(language, "updates"))
        .separator()
        .text("pause", labels::text(language, "pause"))
        .text("privacy", labels::text(language, "privacy"))
        .separator()
        .text("quit", labels::text(language, "quit"))
        .build()
}

pub fn refresh_tray_menu(app: &AppHandle) {
    let Some(runtime) = app.try_state::<Runtime>() else {
        return;
    };
    let language = runtime.settings().language;
    if let Ok(menu) = build_tray_menu(app, &language) {
        if let Some(tray) = app.tray_by_id(TRAY_ID) {
            let _ = tray.set_menu(Some(menu));
        }
    }
    if let Some(window) = app.get_webview_window(SETTINGS_LABEL) {
        let _ = window.set_title(labels::text(&language, "settings_window"));
    }
}

#[cfg(target_os = "windows")]
fn apply_window_icon(window: &WebviewWindow, icon: &crate::platform::WindowIcon) {
    if let Ok(hwnd) = window.hwnd() {
        icon.apply(hwnd.0 as isize);
    }
}

pub fn update_desktop_icon(app: &AppHandle, rgba: Vec<u8>) -> Result<(), String> {
    if rgba.len() != (DESKTOP_ICON_SIZE * DESKTOP_ICON_SIZE * 4) as usize {
        return Err("The desktop icon must contain exactly 32 × 32 RGBA pixels.".into());
    }
    let tray = app
        .tray_by_id(TRAY_ID)
        .ok_or("The Catz tray icon is unavailable.")?;
    #[cfg(target_os = "windows")]
    let window_icon = crate::platform::WindowIcon::from_rgba(&rgba, DESKTOP_ICON_SIZE)
        .map_err(|error| error.to_string())?;
    tray.set_icon(Some(Image::new_owned(
        rgba,
        DESKTOP_ICON_SIZE,
        DESKTOP_ICON_SIZE,
    )))
    .map_err(|error| error.to_string())?;

    #[cfg(target_os = "windows")]
    {
        let owner = app.clone();
        app.run_on_main_thread(move || {
            for label in [MAIN_LABEL, SETTINGS_LABEL] {
                if let Some(window) = owner.get_webview_window(label) {
                    apply_window_icon(&window, &window_icon);
                }
            }
            let state = owner.state::<WindowIcons>();
            *state.0.lock().unwrap_or_else(|error| error.into_inner()) = Some(window_icon);
        })
        .map_err(|error| error.to_string())?;
    }
    Ok(())
}

fn build_tray(app: &App, runtime: &Runtime) -> Result<(), Box<dyn Error>> {
    let language = runtime.settings().language;
    let menu = build_tray_menu(app, &language)?;

    let icon = Image::from_bytes(include_bytes!("../icons/32x32.png"))?;

    TrayIconBuilder::with_id(TRAY_ID)
        .icon(icon)
        .tooltip("Catz")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(runtime) = app.try_state::<Runtime>() {
                    runtime.toggle_visible();
                }
            }
        })
        .build(app)?;
    Ok(())
}

pub fn handle_menu_event(app: &AppHandle, id: &str) {
    let Some(runtime) = app.try_state::<Runtime>() else {
        return;
    };
    match id {
        "settings" => show_settings_window(app),
        "updates" => show_updates_window(app),
        "pause" => runtime.toggle_pause(),
        "privacy" => runtime.toggle_privacy(),
        "toggle" => runtime.toggle_visible(),
        "quit" => {
            runtime.save_now();
            app.exit(0);
        }
        _ => {}
    }
}

pub fn handle_window_event(window: &tauri::Window, event: &WindowEvent) {
    if window.label() == SETTINGS_LABEL {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = window.hide();
        }
        return;
    }
    if window.label() != MAIN_LABEL {
        return;
    }
    let app = window.app_handle();
    let Some(runtime) = app.try_state::<Runtime>() else {
        return;
    };
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            runtime.hide_main();
        }
        WindowEvent::Moved(position) => {
            runtime.remember_window_position(position.x, position.y);
        }
        _ => {}
    }
}

pub fn begin_drag(app: &AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window(MAIN_LABEL)
        .ok_or_else(|| "main window not found".to_string())?;
    if let Some(runtime) = app.try_state::<Runtime>() {
        runtime.set_dragging(true);
    }
    window
        .start_dragging()
        .map_err(|error| error.to_string())
}

pub fn reset_window_bounds(app: &AppHandle, width: u32, height: u32) -> Result<(), String> {
    let window = app
        .get_webview_window(MAIN_LABEL)
        .ok_or_else(|| "main window not found".to_string())?;
    window
        .set_size(PhysicalSize::new(width, height))
        .map_err(|error| error.to_string())
}

pub fn close_settings(app: &AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(SETTINGS_LABEL) {
        window.hide().map_err(|error| error.to_string())?;
    }
    Ok(())
}




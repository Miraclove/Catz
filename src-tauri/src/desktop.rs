use std::error::Error;
#[cfg(any(target_os = "windows", target_os = "linux"))]
use std::sync::Mutex;

use tauri::image::Image;
use tauri::menu::{ContextMenu, Menu, MenuBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{
    App, AppHandle, Emitter, LogicalPosition, Manager, PhysicalPosition, PhysicalSize, Runtime as TauriRuntime,
    WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};

use crate::labels;
use crate::presence::{outer_screen_edge, DesktopRect, Motion, ScreenEdge};
use crate::runtime::Runtime;
use crate::settings::{Settings, WindowPos};
use crate::tray_popup;

const MAIN_LABEL: &str = "main";
const SETTINGS_LABEL: &str = "settings";
const TRAY_ID: &str = "catz-tray";
const DESKTOP_ICON_SIZE: u32 = 32;

#[cfg(target_os = "windows")]
#[derive(Default)]
struct WindowIcons(Mutex<Option<crate::platform::WindowIcon>>);

#[cfg(target_os = "linux")]
struct WindowIcons(Mutex<Image<'static>>);

#[cfg(target_os = "windows")]
struct WebviewProfile(std::path::PathBuf);

#[cfg(target_os = "windows")]
pub(crate) fn webview_profile(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.try_state::<WebviewProfile>().map(|profile| profile.0.clone())
}

#[cfg(target_os = "windows")]
#[derive(Default)]
struct PetMenuFocus(Mutex<Option<isize>>);

pub fn setup(app: &mut App, runtime: Runtime) -> Result<(), Box<dyn Error>> {
    app.manage(runtime.clone());
    app.manage(tray_popup::TrayPopup::default());
    #[cfg(target_os = "windows")]
    {
        app.manage(WindowIcons::default());
        app.manage(PetMenuFocus::default());
    }

    #[cfg(target_os = "macos")]
    {
        let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
    }

    let icon = Image::from_bytes(include_bytes!("../icons/32x32.png"))?;
    #[cfg(target_os = "linux")]
    app.manage(WindowIcons(Mutex::new(icon.clone())));
    build_tray(app.handle(), icon)?;

    if cfg!(target_os = "linux") && !runtime.permissions().supported {
        let settings = build_settings_window(app.handle())?;
        settings.show()?;
        settings.set_focus()?;
        return Ok(());
    }

    show_desktop_pet(app, &runtime)?;
    if let Err(error) = build_settings_window(app.handle()) {
        eprintln!("failed to pre-create settings window: {error}");
    }
    if tray_popup::enabled(app.handle()) {
        if let Err(error) = tray_popup::prepare(app.handle()) {
            eprintln!("Could not prepare Catz tray menu: {error}");
            tray_popup::use_native_menu(app.handle());
        }
    }
    Ok(())
}

fn show_desktop_pet(app: &App, runtime: &Runtime) -> Result<(), Box<dyn Error>> {
    let settings = runtime.settings();
    let main = build_main_window(app, &settings)?;
    restore_position(app, &main, runtime);

    #[cfg(all(target_os = "macos", feature = "mac-app-store"))]
    crate::native_canvas::prepare(&main)?;

    #[cfg(target_os = "windows")]
    {
        if let Ok(hwnd) = main.hwnd() {
            crate::platform::set_capture_excluded(hwnd.0 as isize, settings.privacy_mode);
        }
    }

    #[cfg(target_os = "linux")]
    {
        use gtk::prelude::{WidgetExt, WidgetExtManual};

        let widget = main.gtk_window()?;
        let runtime = runtime.clone();
        // A reparenting X11 window manager starts tracking the input shape on map.
        widget.connect_map_event(move |widget, _| {
            set_gtk_pet_input_shape(widget, runtime.ignores_cursor_events());
            gtk::glib::Propagation::Proceed
        });
        widget.connect_unmap(|widget| widget.input_shape_combine_region(None));
    }
    #[cfg(not(target_os = "linux"))]
    set_pet_cursor_ignored(&main, true);
    main.show()?;
    // Some Windows/WebView2 combinations keep the webview at its default
    // 800x600 when the window was built hidden; force a relayout.
    let _ = main.set_size(tauri::LogicalSize::new(564.0, 480.0));
    runtime.apply_window_settings(&settings);
    Ok(())
}

pub(crate) fn set_pet_cursor_ignored(window: &WebviewWindow, ignored: bool) {
    #[cfg(target_os = "linux")]
    {
        use gtk::prelude::WidgetExt;

        let pet = window.clone();
        let _ = window.run_on_main_thread(move || {
            if let Ok(widget) = pet.gtk_window() {
                if widget.window().is_some_and(|window| window.is_viewable()) {
                    set_gtk_pet_input_shape(&widget, ignored);
                }
            }
        });
    }
    #[cfg(not(target_os = "linux"))]
    let _ = window.set_ignore_cursor_events(ignored);
}

#[cfg(target_os = "linux")]
fn set_gtk_pet_input_shape(widget: &gtk::ApplicationWindow, ignored: bool) {
    use gtk::prelude::WidgetExt;

    let region = ignored.then(gtk::cairo::Region::create);
    widget.input_shape_combine_region(region.as_ref());
}

fn build_main_window(app: &App, settings: &Settings) -> tauri::Result<WebviewWindow> {
    let builder = || {
        WebviewWindowBuilder::new(app, MAIN_LABEL, WebviewUrl::App("index.html".into()))
            .title("Catz")
            .inner_size(564.0, 480.0)
            .resizable(false)
            .decorations(false)
            .transparent(!crate::platform::MAC_APP_STORE)
            .shadow(false)
            .always_on_top(settings.always_on_top)
            .skip_taskbar(true)
            .focusable(false)
            .focused(false)
            .visible(false)
    };
    #[cfg(target_os = "windows")]
    {
        // Use the same WebView2 storage as previous releases so plugin data survives an upgrade.
        let profile = app.path().app_local_data_dir()?;
        let (window, profile) = match builder().data_directory(profile.clone()).build() {
            Ok(window) => (window, profile),
            Err(error) => {
                eprintln!("Could not open the Catz WebView2 profile: {error}. Trying the portable profile.");
                let profile = std::env::current_exe()?.with_file_name("Catz.WebView2");
                (builder().data_directory(profile.clone()).build()?, profile)
            }
        };
        app.manage(WebviewProfile(profile));
        Ok(window)
    }
    #[cfg(target_os = "linux")]
    return builder().icon(app.state::<WindowIcons>().portrait())?.build();

    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    builder().build()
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

pub(crate) fn cat_screen_edge(window: &WebviewWindow, pet_scale: f64) -> Option<ScreenEdge> {
    fn rect(origin: &PhysicalPosition<i32>, size: &PhysicalSize<u32>) -> DesktopRect {
        DesktopRect {
            left: origin.x,
            top: origin.y,
            right: origin.x + size.width as i32,
            bottom: origin.y + size.height as i32,
        }
    }
    let position = window.inner_position().ok()?;
    let size = window.inner_size().ok()?;
    let dpi = window.scale_factor().ok().filter(|scale| *scale > 0.0)?;
    let monitor = window.current_monitor().ok()??;
    let displays: Vec<_> = monitor_candidates(window.app_handle())
        .iter()
        .map(|other| rect(other.position(), other.size()))
        .collect();
    outer_screen_edge(
        rect(&position, &size),
        rect(monitor.position(), monitor.size()),
        &displays,
        dpi,
        pet_scale,
    )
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
        if runtime.pet_presence().motion == Some(Motion::Peek) {
            runtime.show_main();
        }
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
        let _ = window.show();
        let _ = window.unminimize();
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
    let builder = WebviewWindowBuilder::new(
        app,
        SETTINGS_LABEL,
        WebviewUrl::App("settings.html".into()),
    )
    .title(labels::text(&language, "settings_window"))
    .inner_size(800.0, 600.0)
    .resizable(false)
    .decorations(false)
    .transparent(!crate::platform::MAC_APP_STORE)
    .shadow(true)
    .center()
    .visible(false)
    .focused(false);
    #[cfg(target_os = "windows")]
    let builder = if let Some(profile) = app.try_state::<WebviewProfile>() {
        builder.data_directory(profile.0.clone())
    } else {
        builder
    };
    #[cfg(target_os = "linux")]
    let builder = builder.icon(app.state::<WindowIcons>().portrait())?;
    let window = builder.build()?;
    #[cfg(all(target_os = "macos", feature = "mac-app-store"))]
    // Match the radius of the shared settings panel in styles.css.
    crate::native_canvas::round_window(&window, 18.0)?;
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

pub fn set_pet_menu_focus(window: &WebviewWindow, open: bool) -> Result<(), String> {
    let target = window.clone();
    window.run_on_main_thread(move || {
        #[cfg(target_os = "windows")]
        let previous = {
            let state = target.state::<PetMenuFocus>();
            let mut previous = state.0.lock().unwrap_or_else(|error| error.into_inner());
            if open {
                previous.get_or_insert_with(crate::platform::foreground_window);
                None
            } else {
                previous.take()
            }
        };
        let _ = target.set_focusable(open);
        if open {
            let _ = target.set_focus();
        }
        #[cfg(target_os = "windows")]
        if let (Some(previous), Ok(hwnd)) = (previous, target.hwnd()) {
            crate::platform::restore_foreground(hwnd.0 as isize, previous);
        }
    }).map_err(|error| error.to_string())
}

fn build_tray_menu<M: Manager<R>, R: TauriRuntime>(
    manager: &M,
    language: &str,
) -> tauri::Result<Menu<R>> {
    let menu = MenuBuilder::new(manager);
    let menu = if cfg!(target_os = "linux") && !manager.state::<Runtime>().permissions().supported {
        menu
    } else {
        menu.text("toggle", labels::text(language, "toggle"))
    };
    let menu = menu.text("settings", labels::text(language, "settings"));
    let menu = if crate::platform::MAC_APP_STORE {
        menu
    } else {
        menu.text("updates", labels::text(language, "updates"))
    };
    menu.separator()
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
    if tray_popup::enabled(app) {
        tray_popup::refresh(app);
    } else if let Ok(menu) = build_tray_menu(app, &language) {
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

#[cfg(target_os = "linux")]
impl WindowIcons {
    fn portrait(&self) -> Image<'static> {
        self.0.lock().unwrap_or_else(|error| error.into_inner()).clone()
    }

    fn set_portrait(&self, icon: Image<'static>) {
        *self.0.lock().unwrap_or_else(|error| error.into_inner()) = icon;
    }
}

pub fn update_desktop_icon(app: &AppHandle, rgba: Vec<u8>) -> Result<(), String> {
    if rgba.len() != (DESKTOP_ICON_SIZE * DESKTOP_ICON_SIZE * 4) as usize {
        return Err("The desktop icon must contain exactly 32 × 32 RGBA pixels.".into());
    }
    #[cfg(target_os = "windows")]
    {
        let window_icon = crate::platform::WindowIcon::from_rgba(&rgba, DESKTOP_ICON_SIZE)
            .map_err(|error| error.to_string())?;
        let owner = app.clone();
        app.run_on_main_thread(move || {
            for label in [MAIN_LABEL, SETTINGS_LABEL, tray_popup::LABEL] {
                if let Some(window) = owner.get_webview_window(label) {
                    apply_window_icon(&window, &window_icon);
                }
            }
            let state = owner.state::<WindowIcons>();
            *state.0.lock().unwrap_or_else(|error| error.into_inner()) = Some(window_icon);
        })
        .map_err(|error| error.to_string())?;
    }
    let icon = Image::new_owned(rgba, DESKTOP_ICON_SIZE, DESKTOP_ICON_SIZE);
    #[cfg(target_os = "linux")]
    {
        app.state::<WindowIcons>().set_portrait(icon.clone());
        for label in [MAIN_LABEL, SETTINGS_LABEL] {
            if let Some(window) = app.get_webview_window(label) {
                window.set_icon(icon.clone()).map_err(|error| error.to_string())?;
            }
        }
    }
    update_tray_portrait(app, icon)
}

fn update_tray_portrait(app: &AppHandle, icon: Image<'static>) -> Result<(), String> {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        match tray.set_icon(Some(icon.clone())) {
            Ok(()) => return Ok(()),
            Err(_) if cfg!(target_os = "windows") && matches!(tray.rect(), Ok(None)) => {
                // Explorer no longer knows about this icon. Replace the stale registration.
                drop(tray);
                drop(app.remove_tray_by_id(TRAY_ID));
            }
            Err(error) => return Err(error.to_string()),
        }
    }

    // Use the active portrait when Explorer next registers the icon after TaskbarCreated.
    build_tray(app, icon.clone())
        .and_then(|tray| tray.set_icon(Some(icon)))
        .map_err(|error| error.to_string())
}

fn build_tray(app: &AppHandle, icon: Image<'_>) -> tauri::Result<TrayIcon> {
    let builder = TrayIconBuilder::with_id(TRAY_ID)
        .icon(icon)
        .tooltip("Catz")
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button,
                button_state: MouseButtonState::Up,
                position,
                ..
            } = event
            {
                let app = tray.app_handle();
                let context_click = button == MouseButton::Right;
                #[cfg(target_os = "macos")]
                let context_click = context_click
                    || (button == MouseButton::Left && crate::platform::control_pressed());

                if context_click && tray_popup::enabled(app) {
                    if let Err(error) = tray_popup::open(app, position) {
                        eprintln!("Could not open Catz tray menu: {error}");
                        tray_popup::use_native_menu(app);
                    }
                } else if button == MouseButton::Left && !context_click {
                    tray_popup::hide(app);
                    if let Some(runtime) = app.try_state::<Runtime>() {
                        runtime.toggle_visible();
                    }
                }
            }
        });
    if tray_popup::enabled(app) {
        builder.build(app)
    } else {
        let language = app.state::<Runtime>().settings().language;
        builder.menu(&build_tray_menu(app, &language)?).build(app)
    }
}

pub fn handle_menu_event(app: &AppHandle, id: &str) {
    let Some(runtime) = app.try_state::<Runtime>() else {
        return;
    };
    match id {
        "settings" => show_settings_window(app),
        "updates" if !crate::platform::MAC_APP_STORE => show_updates_window(app),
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
    if window.label() == tray_popup::LABEL {
        match event {
            WindowEvent::Focused(false) => tray_popup::hide(window.app_handle()),
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                tray_popup::hide(window.app_handle());
            }
            _ => {}
        }
        return;
    }
    if window.label() == SETTINGS_LABEL {
        match event {
            #[cfg(target_os = "macos")]
            WindowEvent::Focused(true) => {
                if let Some(runtime) = window.try_state::<Runtime>() {
                    runtime.refresh_permissions();
                    runtime.emit_status();
                }
            }
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                let _ = window.hide();
            }
            _ => {}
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
    if matches!(
        event,
        WindowEvent::Moved(_) | WindowEvent::ScaleFactorChanged { .. }
    ) {
        if let Some(viewport) = app
            .get_webview_window(MAIN_LABEL)
            .as_ref()
            .and_then(pet_viewport)
        {
            let _ = app.emit_to(MAIN_LABEL, "pet-viewport", viewport);
        }
    }
}

pub(crate) fn pet_viewport(window: &WebviewWindow) -> Option<serde_json::Value> {
    let origin = window.inner_position().ok()?;
    let scale = window.scale_factor().ok().filter(|scale| *scale > 0.0)?;
    let monitor = window.current_monitor().ok()??;
    let area = monitor.work_area();
    let position = area.position;
    let size = area.size;
    let left = (f64::from(position.x) - f64::from(origin.x)) / scale;
    let top = (f64::from(position.y) - f64::from(origin.y)) / scale;
    Some(serde_json::json!({
        "left": left, "right": left + f64::from(size.width) / scale,
        "top": top, "bottom": top + f64::from(size.height) / scale,
    }))
}

pub fn begin_drag(app: &AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window(MAIN_LABEL)
        .ok_or_else(|| "main window not found".to_string())?;
    if let Some(runtime) = app.try_state::<Runtime>() {
        runtime.set_dragging(true);
    }
    let result = window.start_dragging().map_err(|error| error.to_string());
    if result.is_err() {
        if let Some(runtime) = app.try_state::<Runtime>() {
            runtime.set_dragging(false);
        }
    }
    result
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




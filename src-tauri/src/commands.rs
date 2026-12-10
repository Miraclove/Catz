use serde_json::{json, Value};
use tauri::{AppHandle, Manager, State, WebviewWindow};

use crate::ai;
use crate::ai_providers::{Connection, Provider, PROVIDERS};
use crate::desktop;
use crate::distribution::Channel;
use crate::mcp;
use crate::notify;
use crate::platform;
#[cfg(not(all(target_os = "macos", feature = "mac-app-store")))]
use crate::plugins;
use crate::runtime::{HitRegion, Runtime};
use crate::settings::CustomCat;
use crate::tray_popup;

#[tauri::command]
pub fn get_state(window: WebviewWindow, runtime: State<'_, Runtime>) -> Value {
    json!({
        "settings": runtime.settings(),
        "input": runtime.frame(),
        "version": env!("CARGO_PKG_VERSION"),
        "platform": std::env::consts::OS,
        "macAppStore": platform::MAC_APP_STORE,
        "distributionChannel": Channel::current(),
        "petPresence": runtime.pet_presence(),
        "petViewport": desktop::pet_viewport(&window),
    })
}

#[tauri::command]
pub fn get_settings_state(runtime: State<'_, Runtime>, updates: State<'_, crate::updates::Updates>) -> Value {
    #[cfg(target_os = "macos")]
    let uses_system_preferences = {
        runtime.refresh_permissions();
        unsafe { catz_uses_system_preferences() }
    };
    #[cfg(not(target_os = "macos"))]
    let uses_system_preferences = false;

    json!({
        "settings": runtime.settings(),
        "status": runtime.status(),
        "version": env!("CARGO_PKG_VERSION"),
        "platform": std::env::consts::OS,
        "macAppStore": platform::MAC_APP_STORE,
        "desktopAvailable": runtime.desktop_available(),
        "notificationsAvailable": runtime.notifications_available(),
        "usesSystemPreferences": uses_system_preferences,
        "distributionChannel": Channel::current(),
        "update": updates.offer(),
    })
}

#[tauri::command]
pub fn update_settings(
    runtime: State<'_, Runtime>,
    patch: Value,
) -> Result<Value, String> {
    let settings = runtime.update_settings(&patch)?;
    Ok(json!(settings))
}

#[tauri::command]
pub fn update_desktop_icon(
    window: WebviewWindow,
    rgba: Vec<u8>,
    appearance: Option<tray_popup::CatAppearance>,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Only the pet window can update the desktop icon.".into());
    }
    desktop::update_desktop_icon(window.app_handle(), rgba)?;
    if let Some(appearance) = appearance {
        tray_popup::set_appearance(window.app_handle(), appearance);
    }
    Ok(())
}

#[tauri::command]
pub fn set_hit_regions(runtime: State<'_, Runtime>, regions: Vec<HitRegion>) {
    runtime.set_hit_regions(regions);
}

#[tauri::command]
pub fn finish_pet_motion(window: WebviewWindow, runtime: State<'_, Runtime>, id: u64) {
    if window.label() == "main" {
        runtime.finish_pet_motion(id);
    }
}

#[tauri::command]
pub async fn setup_input_monitoring(window: WebviewWindow) -> Result<(), String> {
    if !cfg!(target_os = "macos") || !matches!(window.label(), "main" | "settings") {
        return Err("Open Input Monitoring from Catz on macOS.".into());
    }
    #[cfg(target_os = "macos")]
    tauri::async_runtime::spawn_blocking(move || window.state::<Runtime>().setup_input_monitoring())
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())?;
    Ok(())
}

#[cfg(target_os = "macos")]
extern "C" {
    fn catz_uses_system_preferences() -> bool;
    fn catz_play_permission_meow(bytes: *const u8, length: usize);
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub fn play_permission_meow(window: WebviewWindow, runtime: State<'_, Runtime>) -> Result<(), String> {
    if window.label() != "main" || runtime.permissions().input_monitoring {
        return Ok(());
    }
    const RECORDING: &[u8] = include_bytes!("../../assets/meow-permission.wav");
    window.run_on_main_thread(|| unsafe { catz_play_permission_meow(RECORDING.as_ptr(), RECORDING.len()) })
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn open_privacy_policy(window: WebviewWindow) -> Result<(), String> {
    if window.label() != "settings" {
        return Err("Open Catz Settings to view the privacy policy.".into());
    }
    platform::open_external("https://miraclove.github.io/Catz/privacy.html".as_ref())
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn begin_drag(app: AppHandle) -> Result<(), String> {
    desktop::begin_drag(&app)
}

#[tauri::command]
pub async fn reset_position(app: AppHandle) -> Result<(), String> {
    desktop::reset_position(&app)
}

#[tauri::command]
pub async fn reset_window_bounds(
    app: AppHandle,
    width: u32,
    height: u32,
) -> Result<String, String> {
    desktop::reset_window_bounds(&app, width, height)?;
    Ok(String::new())
}

#[tauri::command]
pub async fn quit_app(app: AppHandle) -> Result<(), String> {
    if let Some(runtime) = app.try_state::<Runtime>() {
        runtime.save_now();
    }
    app.exit(0);
    Ok(())
}

#[tauri::command]
pub async fn open_settings(app: AppHandle, updates: Option<bool>) {
    if updates == Some(true) && !platform::MAC_APP_STORE {
        desktop::show_updates_window(&app);
    } else {
        desktop::show_settings_window(&app);
    }
}

#[tauri::command]
pub async fn close_settings(app: AppHandle) -> Result<(), String> {
    desktop::close_settings(&app)
}

#[tauri::command]
pub async fn open_pet_menu(
    app: AppHandle,
    x: Option<f64>,
    y: Option<f64>,
) -> Result<(), String> {
    desktop::open_pet_menu(&app, x, y)
}

#[tauri::command]
pub async fn set_pet_menu_focus(window: WebviewWindow, open: bool) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Only the pet window can open the pet menu.".into());
    }
    desktop::set_pet_menu_focus(&window, open)
}

#[tauri::command]
pub async fn pet_menu_action(window: WebviewWindow, action: String) -> Result<(), String> {
    if !matches!(action.as_str(), "settings" | "updates" | "pause" | "privacy" | "toggle" | "quit") {
        return Err("Invalid pet menu action.".into());
    }
    if window.label() == "main" {
        desktop::handle_menu_event(window.app_handle(), &action);
        Ok(())
    } else {
        tray_popup::on_main(&window, move |app| {
            tray_popup::hide(app);
            desktop::handle_menu_event(app, &action);
        })
    }
}

#[tauri::command]
pub async fn tray_menu_ready(window: WebviewWindow) -> Result<(), String> {
    tray_popup::on_main(&window, tray_popup::ready)
}

#[tauri::command]
pub async fn close_tray_menu(window: WebviewWindow) -> Result<(), String> {
    tray_popup::on_main(&window, tray_popup::hide)
}

#[tauri::command]
pub fn get_mcp_config(runtime: State<'_, Runtime>) -> Result<Value, String> {
    runtime.require_notifications()?;
    let launcher = platform::launcher().unwrap_or_else(|_| platform::Launcher {
        executable: "Catz".into(),
        arguments: &[],
    });
    Ok(json!({
        "command": launcher.executable.display().to_string(),
        "args": launcher.mcp_args().collect::<Vec<_>>(),
        "runtimeFile": notify::runtime_path().display().to_string(),
        "tools": ["catz_notify", "catz_react", "catz_status"],
    }))
}

#[tauri::command]
pub fn ai_providers() -> &'static [Provider] {
    PROVIDERS
}

#[tauri::command]
pub fn save_ai_key(
    runtime: State<'_, Runtime>,
    key: String,
    provider: Option<String>,
    base_url: Option<String>,
) -> Result<(), String> {
    let connection = Connection::resolve(&runtime.settings(), provider.as_deref(), base_url.as_deref())?;
    ai::save_key(&connection, &key)
}

#[tauri::command]
pub fn clear_ai_key(
    runtime: State<'_, Runtime>,
    provider: Option<String>,
    base_url: Option<String>,
) -> Result<(), String> {
    let settings = runtime.settings();
    let connection = Connection::resolve(&settings, provider.as_deref(), base_url.as_deref())?;
    ai::clear_key(&connection, &settings)
}

#[tauri::command]
pub fn ai_status(
    runtime: State<'_, Runtime>,
    provider: Option<String>,
    base_url: Option<String>,
) -> Value {
    let configured = Connection::resolve(&runtime.settings(), provider.as_deref(), base_url.as_deref())
        .is_ok_and(|connection| ai::key_configured(&connection));
    json!({"configured": configured})
}

#[tauri::command]
pub async fn ai_generate_cat(
    runtime: State<'_, Runtime>,
    image: String,
    name: String,
    key: Option<String>,
    back_image: Option<String>,
    provider: Option<String>,
    base_url: Option<String>,
    model: Option<String>,
) -> Result<CustomCat, String> {
    let settings = runtime.settings();
    let connection = Connection::resolve(&settings, provider.as_deref(), base_url.as_deref())?;
    tauri::async_runtime::spawn_blocking(move || {
        ai::generate_cat(
            &connection, &image, back_image.as_deref(), &name,
            model.as_deref().unwrap_or(&settings.ai_model), key.as_deref(),
        )
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn ai_list_models(
    runtime: State<'_, Runtime>,
    provider: Option<String>,
    base_url: Option<String>,
    key: Option<String>,
) -> Result<Vec<String>, String> {
    let connection = Connection::resolve(&runtime.settings(), provider.as_deref(), base_url.as_deref())?;
    tauri::async_runtime::spawn_blocking(move || {
        ai::list_models(&connection, key.as_deref())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn mcp_test_server(
    runtime: State<'_, Runtime>,
    command: String,
    args: Vec<String>,
    env: std::collections::HashMap<String, String>,
) -> Result<Value, String> {
    runtime.require_desktop()?;
    tauri::async_runtime::spawn_blocking(move || mcp::test_server(&command, &args, &env))
        .await
        .map_err(|error| error.to_string())?
}

#[cfg(not(all(target_os = "macos", feature = "mac-app-store")))]
#[tauri::command]
pub fn list_plugins() -> Result<Vec<plugins::PluginManifest>, String> {
    plugins::list()
}

#[cfg(not(all(target_os = "macos", feature = "mac-app-store")))]
#[tauri::command]
pub fn plugin_source(id: String) -> Result<Value, String> {
    let (manifest, source) = plugins::source(&id)?;
    Ok(json!({"manifest": manifest, "source": source}))
}

#[cfg(not(all(target_os = "macos", feature = "mac-app-store")))]
#[tauri::command]
pub fn install_example_plugin() -> Result<plugins::PluginManifest, String> {
    plugins::install_example()
}

#[cfg(not(all(target_os = "macos", feature = "mac-app-store")))]
#[tauri::command]
pub fn open_plugins_dir() -> Result<(), String> {
    plugins::open_dir()
}


use serde_json::{json, Value};
use tauri::{AppHandle, Manager, State, WebviewWindow};

use crate::ai;
use crate::ai_providers::{Connection, Provider, PROVIDERS};
use crate::desktop;
use crate::mcp;
use crate::notify;
use crate::plugins;
use crate::runtime::{HitRegion, Runtime};
use crate::settings::CustomCat;

#[tauri::command]
pub fn get_state(runtime: State<'_, Runtime>) -> Value {
    json!({
        "settings": runtime.settings(),
        "input": runtime.frame(),
        "version": env!("CARGO_PKG_VERSION"),
    })
}

#[tauri::command]
pub fn get_settings_state(runtime: State<'_, Runtime>, updates: State<'_, crate::updates::Updates>) -> Value {
    json!({
        "settings": runtime.settings(),
        "status": runtime.status(),
        "version": env!("CARGO_PKG_VERSION"),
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
pub fn update_desktop_icon(window: WebviewWindow, rgba: Vec<u8>) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Only the pet window can update the desktop icon.".into());
    }
    desktop::update_desktop_icon(window.app_handle(), rgba)
}

#[tauri::command]
pub fn set_hit_regions(runtime: State<'_, Runtime>, regions: Vec<HitRegion>) {
    runtime.set_hit_regions(regions);
}

#[tauri::command]
pub fn request_permission(
    runtime: State<'_, Runtime>,
    kind: String,
) -> Result<bool, String> {
    Ok(runtime.request_permission(&kind))
}

#[tauri::command]
pub fn open_privacy_settings(
    runtime: State<'_, Runtime>,
    kind: String,
) -> Result<(), String> {
    runtime.open_privacy_settings(&kind);
    Ok(())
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
    if updates == Some(true) {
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
pub fn get_mcp_config() -> Value {
    let command = std::env::current_exe()
        .map(|path| path.display().to_string())
        .unwrap_or_else(|_| "Catz".into());
    json!({
        "command": command,
        "args": ["--mcp"],
        "runtimeFile": notify::runtime_path().display().to_string(),
        "tools": ["catz_notify", "catz_react", "catz_status"],
    })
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
    command: String,
    args: Vec<String>,
    env: std::collections::HashMap<String, String>,
) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || mcp::test_server(&command, &args, &env))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub fn list_plugins() -> Result<Vec<plugins::PluginManifest>, String> {
    plugins::list()
}

#[tauri::command]
pub fn plugin_source(id: String) -> Result<Value, String> {
    let (manifest, source) = plugins::source(&id)?;
    Ok(json!({"manifest": manifest, "source": source}))
}

#[tauri::command]
pub fn install_example_plugin() -> Result<plugins::PluginManifest, String> {
    plugins::install_example()
}

#[tauri::command]
pub fn open_plugins_dir() -> Result<(), String> {
    plugins::open_dir()
}


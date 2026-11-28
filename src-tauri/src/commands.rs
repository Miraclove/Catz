use serde_json::{json, Value};
use tauri::{AppHandle, Manager, State};

use crate::desktop;
use crate::runtime::{HitRegion, Runtime};

#[tauri::command]
pub fn get_state(runtime: State<'_, Runtime>) -> Value {
    json!({
        "settings": runtime.settings(),
        "input": runtime.frame(),
        "version": env!("CARGO_PKG_VERSION"),
    })
}

#[tauri::command]
pub fn get_settings_state(runtime: State<'_, Runtime>) -> Value {
    json!({
        "settings": runtime.settings(),
        "status": runtime.status(),
        "version": env!("CARGO_PKG_VERSION"),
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
pub async fn open_settings(app: AppHandle) {
    desktop::show_settings_window(&app);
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


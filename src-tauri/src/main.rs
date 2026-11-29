#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ai;
mod ai_providers;
mod commands;
mod desktop;
mod input;
mod labels;
mod mcp;
mod notify;
mod platform;
mod plugins;
mod runtime;
mod settings;
mod updates;

use std::error::Error;
use std::io;

use tauri::{Manager, RunEvent};

use runtime::Runtime;

fn main() {
    let arguments: Vec<String> = std::env::args().collect();
    if arguments.iter().any(|argument| argument == "--mcp") {
        mcp::run_stdio();
        return;
    }
    if let Some(index) = arguments.iter().position(|argument| argument == "--notify") {
        mcp::run_notify(&arguments[index + 1..]);
        return;
    }

    std::panic::set_hook(Box::new(|info| {
        let backtrace = std::backtrace::Backtrace::force_capture();
        let text = format!("{info}\n{backtrace}\n");
        let _ = std::fs::write(
            std::env::temp_dir().join("catz-panic.log"),
            text.as_bytes(),
        );
        eprintln!("{info}");
    }));

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(
            |app, _arguments, _working_directory| {
                if let Some(runtime) = app.try_state::<Runtime>() {
                    runtime.show_main();
                }
                desktop::show_settings_window(app);
            },
        ))
        .manage(updates::Updates::default())
        .invoke_handler(tauri::generate_handler![
            commands::get_state,
            commands::get_settings_state,
            commands::update_settings,
            commands::update_desktop_icon,
            commands::set_hit_regions,
            commands::request_permission,
            commands::open_privacy_settings,
            commands::begin_drag,
            commands::reset_position,
            commands::reset_window_bounds,
            commands::quit_app,
            commands::open_settings,
            commands::close_settings,
            updates::check_for_updates,
            updates::download_update,
            updates::open_update_release,
            commands::open_pet_menu,
            commands::get_mcp_config,
            commands::ai_providers,
            commands::save_ai_key,
            commands::clear_ai_key,
            commands::ai_status,
            commands::ai_generate_cat,
            commands::ai_list_models,
            commands::mcp_test_server,
            commands::list_plugins,
            commands::plugin_source,
            commands::install_example_plugin,
            commands::open_plugins_dir,
        ])
        .on_menu_event(|app, event| {
            desktop::handle_menu_event(app, event.id().as_ref());
        })
        .on_window_event(|window, event| {
            desktop::handle_window_event(window, event);
        })
        .setup(|app| {
            let runtime = Runtime::new(app.handle().clone()).map_err(|error| {
                Box::new(io::Error::new(io::ErrorKind::Other, error)) as Box<dyn Error>
            })?;
            ai::migrate_legacy_openai_key(&runtime.settings());
            desktop::setup(app, runtime)?;
            if let Err(error) = notify::start(app.handle().clone()) {
                eprintln!("failed to start local notification API: {error}");
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Catz");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            if let Some(runtime) = app_handle.try_state::<Runtime>() {
                runtime.save_now();
            }
        }
    });
}

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod agent_links;
mod codex_session;
mod ai;
mod ai_providers;
mod autostart;
mod christmas_workshop;
mod commands;
mod desktop;
mod distribution;
mod input;
mod keyboard_layout;
mod labels;
mod mcp;
#[cfg(all(target_os = "macos", feature = "mac-app-store"))]
mod native_canvas;
mod notify;
mod platform;
#[cfg(not(all(target_os = "macos", feature = "mac-app-store")))]
mod plugins;
mod presence;
mod runtime;
mod settings;
mod tray_popup;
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
            #[cfg(all(target_os = "macos", feature = "mac-app-store"))]
            native_canvas::present_native_canvas,
            #[cfg(all(target_os = "macos", feature = "mac-app-store"))]
            native_canvas::set_native_overlay_regions,
            commands::get_state,
            commands::get_settings_state,
            keyboard_layout::get_keyboard_layout,
            autostart::get_autostart,
            autostart::set_autostart,
            commands::update_settings,
            commands::update_desktop_icon,
            commands::set_hit_regions,
            commands::finish_pet_motion,
            commands::setup_input_monitoring,
            #[cfg(target_os = "macos")]
            commands::play_permission_meow,
            commands::open_privacy_policy,
            commands::begin_drag,
            commands::reset_position,
            commands::reset_window_bounds,
            commands::quit_app,
            commands::open_settings,
            commands::close_settings,
            christmas_workshop::unwrap_christmas_gift,
            christmas_workshop::save_christmas_card,
            updates::check_for_updates,
            updates::download_update,
            updates::open_update_release,
            updates::open_update_store,
            commands::open_pet_menu,
            commands::set_pet_menu_focus,
            commands::pet_menu_action,
            commands::tray_menu_ready,
            commands::close_tray_menu,
            commands::get_mcp_config,
            #[cfg(not(all(target_os = "macos", feature = "mac-app-store")))]
            agent_links::connect_agent,
            agent_links::test_codex_notification,
            commands::ai_providers,
            commands::save_ai_key,
            commands::clear_ai_key,
            commands::ai_status,
            commands::ai_generate_cat,
            commands::ai_list_models,
            #[cfg(not(all(target_os = "macos", feature = "mac-app-store")))]
            commands::mcp_test_server,
            #[cfg(not(all(target_os = "macos", feature = "mac-app-store")))]
            commands::list_plugins,
            #[cfg(not(all(target_os = "macos", feature = "mac-app-store")))]
            commands::plugin_source,
            #[cfg(not(all(target_os = "macos", feature = "mac-app-store")))]
            commands::install_example_plugin,
            #[cfg(not(all(target_os = "macos", feature = "mac-app-store")))]
            commands::open_plugins_dir,
        ])
        .on_menu_event(|app, event| {
            desktop::handle_menu_event(app, event.id().as_ref());
        })
        .on_window_event(|window, event| {
            desktop::handle_window_event(window, event);
        })
        .setup(|app| {
            let startup: Result<(), Box<dyn Error>> = (|| {
                let runtime = Runtime::new(app.handle().clone()).map_err(io::Error::other)?;
                ai::migrate_legacy_openai_key(&runtime.settings());
                desktop::setup(app, runtime.clone())?;
                if runtime.desktop_available() {
                    match notify::start(app.handle().clone()) {
                        Ok(info) => { app.manage(info); }
                        Err(error) => eprintln!("failed to start local notification API: {error}"),
                    }
                }
                runtime.start();
                Ok(())
            })();
            if let Err(error) = startup {
                let message = format!("Could not start Catz: {error}");
                eprintln!("{message}");
                let _ = std::fs::write(std::env::temp_dir().join("catz-startup-error.log"), message);
                app.handle().exit(1);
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

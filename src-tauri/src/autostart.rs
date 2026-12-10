#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutostartStatus {
    available: bool,
    enabled: bool,
    blocked: bool,
    managed_by_windows: bool,
}

#[tauri::command]
pub async fn get_autostart() -> Result<AutostartStatus, String> {
    #[cfg(target_os = "windows")]
    if crate::platform::has_package_identity() {
        return store_autostart(None).await;
    }

    #[cfg(target_os = "windows")]
    let blocked = imp::write_is_blocked();
    #[cfg(not(target_os = "windows"))]
    let blocked = false;
    Ok(AutostartStatus {
        available: imp::AVAILABLE,
        enabled: imp::is_enabled().map_err(autostart_error)?,
        blocked,
        managed_by_windows: false,
    })
}

#[tauri::command]
pub async fn set_autostart(window: tauri::WebviewWindow, enabled: bool) -> Result<AutostartStatus, String> {
    if window.label() != "settings" {
        return Err("Open Catz Settings to change launch at sign-in.".into());
    }
    #[cfg(target_os = "windows")]
    if crate::platform::has_package_identity() {
        return store_autostart(Some(enabled)).await;
    }
    imp::set_enabled(enabled).map_err(autostart_error)?;
    get_autostart().await
}

#[cfg(target_os = "windows")]
async fn store_autostart(enabled: Option<bool>) -> Result<AutostartStatus, String> {
    tauri::async_runtime::spawn_blocking(move || imp::store_status(enabled))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

fn autostart_error(error: std::io::Error) -> String {
    if cfg!(target_os = "windows") && error.kind() == std::io::ErrorKind::PermissionDenied {
        return "startupPermissionDenied".into();
    }
    error.to_string()
}

#[cfg(any(
    target_os = "windows",
    target_os = "linux",
    all(target_os = "macos", not(feature = "mac-app-store"))
))]
fn missing_is_none<T>(result: std::io::Result<T>) -> std::io::Result<Option<T>> {
    match result {
        Ok(value) => Ok(Some(value)),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

#[cfg(target_os = "windows")]
mod imp {
    use super::{missing_is_none, AutostartStatus};
    use std::ffi::OsString;
    use std::io;
    use std::os::windows::ffi::{OsStrExt, OsStringExt};
    use std::path::Path;

    use windows::core::HSTRING;
    use windows::ApplicationModel::{StartupTask, StartupTaskState};
    use windows::Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED};
    use winreg::{
        enums::{HKEY_CURRENT_USER, KEY_QUERY_VALUE, KEY_SET_VALUE},
        RegKey,
    };

    pub const AVAILABLE: bool = true;
    const RUN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
    const ENTRY_NAME: &str = "Catz";
    const QUOTE: u16 = b'"' as u16;

    pub fn store_status(enabled: Option<bool>) -> windows::core::Result<AutostartStatus> {
        unsafe { RoInitialize(RO_INIT_MULTITHREADED)? };
        let result = (|| {
            let task = StartupTask::GetAsync(&HSTRING::from("CatzStartup"))?.join()?;
            let mut state = task.State()?;
            match (enabled, state) {
                (Some(true), StartupTaskState::Disabled) => {
                    state = task.RequestEnableAsync()?.join()?;
                }
                (Some(false), StartupTaskState::Enabled) => {
                    task.Disable()?;
                    state = task.State()?;
                }
                _ => {}
            }
            Ok(AutostartStatus {
                available: true,
                enabled: matches!(state, StartupTaskState::Enabled | StartupTaskState::EnabledByPolicy),
                blocked: matches!(
                    state,
                    StartupTaskState::DisabledByUser | StartupTaskState::DisabledByPolicy | StartupTaskState::EnabledByPolicy
                ),
                managed_by_windows: true,
            })
        })();
        unsafe { RoUninitialize() };
        result
    }

    pub fn is_enabled() -> io::Result<bool> {
        is_registered(&RegKey::predef(HKEY_CURRENT_USER))
    }

    pub fn write_is_blocked() -> bool {
        RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey_with_flags(RUN_KEY, KEY_SET_VALUE)
            .is_err_and(|error| error.kind() == io::ErrorKind::PermissionDenied)
    }

    pub fn set_enabled(enabled: bool) -> io::Result<()> {
        let registry = RegKey::predef(HKEY_CURRENT_USER);
        if enabled {
            register(&registry, &std::env::current_exe()?)
        } else {
            unregister(&registry)
        }
    }

    fn is_registered(registry: &RegKey) -> io::Result<bool> {
        let command = missing_is_none(
            registry
                .open_subkey_with_flags(RUN_KEY, KEY_QUERY_VALUE)
                .and_then(|key| key.get_value::<OsString, _>(ENTRY_NAME)),
        )?;
        let Some(command) = command else {
            return Ok(false);
        };
        let wide: Vec<_> = command.encode_wide().collect();
        let path = match wide.as_slice() {
            [QUOTE, path @ .., QUOTE] => path,
            path => path,
        };
        let path = OsString::from_wide(path);
        let path = Path::new(&path);
        Ok(path.is_absolute() && path.is_file())
    }

    fn register(registry: &RegKey, executable: &Path) -> io::Result<()> {
        let mut command = OsString::from("\"");
        command.push(executable);
        command.push("\"");
        if command.encode_wide().count() > 260 {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "The executable path exceeds the Windows Run command limit",
            ));
        }
        let (key, _) = registry.create_subkey_with_flags(RUN_KEY, KEY_SET_VALUE)?;
        key.set_value(ENTRY_NAME, &command)
    }

    fn unregister(registry: &RegKey) -> io::Result<()> {
        missing_is_none(
            registry
                .open_subkey_with_flags(RUN_KEY, KEY_SET_VALUE)
                .and_then(|key| key.delete_value(ENTRY_NAME)),
        )?;
        Ok(())
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn registers_the_executable_and_removes_only_its_own_entry() -> io::Result<()> {
            let fixture = tempfile::tempdir_in(env!("CARGO_MANIFEST_DIR"))?;
            let registry = RegKey::load_app_key(fixture.path().join("registry.dat"), true)?;
            let executable = fixture.path().join("猫 desktop.exe");
            std::fs::write(&executable, [])?;

            assert!(!is_registered(&registry)?);
            let (run, _) = registry.create_subkey(RUN_KEY)?;
            run.set_value("OtherApp", &"other.exe")?;

            register(&registry, &executable)?;
            assert_eq!(
                run.get_value::<String, _>(ENTRY_NAME)?,
                format!("\"{}\"", executable.display())
            );
            assert!(is_registered(&registry)?);

            unregister(&registry)?;
            unregister(&registry)?;
            assert!(!is_registered(&registry)?);
            assert_eq!(run.get_value::<String, _>("OtherApp")?, "other.exe");
            Ok(())
        }

        #[test]
        fn recognizes_an_older_copy_and_ignores_a_missing_target() -> io::Result<()> {
            let fixture = tempfile::tempdir_in(env!("CARGO_MANIFEST_DIR"))?;
            let registry = RegKey::load_app_key(fixture.path().join("registry.dat"), true)?;
            let executable = fixture.path().join("Catz old.exe");
            let (run, _) = registry.create_subkey(RUN_KEY)?;
            run.set_value(ENTRY_NAME, &format!("\"{}\"", executable.display()))?;

            std::fs::write(&executable, [])?;
            assert!(is_registered(&registry)?);
            std::fs::remove_file(executable)?;
            assert!(!is_registered(&registry)?);
            Ok(())
        }
    }
}

#[cfg(all(target_os = "macos", not(feature = "mac-app-store")))]
mod imp {
    use super::missing_is_none;
    use atomicwrites::{AllowOverwrite, AtomicFile};
    use plist::{Dictionary, Value};
    use std::fs;
    use std::io;
    use std::path::{Path, PathBuf};

    pub const AVAILABLE: bool = true;
    const LABEL: &str = "com.miraclove.catz.autostart";
    const BUNDLE_ID: &str = "com.miraclove.catz";

    fn launch_agents() -> io::Result<PathBuf> {
        dirs::home_dir()
            .map(|home| home.join("Library/LaunchAgents"))
            .ok_or_else(|| {
                io::Error::new(io::ErrorKind::NotFound, "The home directory is unavailable")
            })
    }

    pub fn is_enabled() -> io::Result<bool> {
        let path = launch_agents()?.join(format!("{LABEL}.plist"));
        let agent: Dictionary = match plist::from_file(path) {
            Ok(agent) => agent,
            Err(error)
                if error
                    .as_io()
                    .is_some_and(|error| error.kind() != io::ErrorKind::NotFound) =>
            {
                return Err(io::Error::other(error));
            }
            Err(_) => return Ok(false),
        };
        let executable = agent
            .get("ProgramArguments")
            .and_then(Value::as_array)
            .and_then(|args| args.first())
            .and_then(Value::as_string)
            .map(Path::new);
        Ok(agent.get("Label").and_then(Value::as_string) == Some(LABEL)
            && agent.get("RunAtLoad").and_then(Value::as_boolean) == Some(true)
            && executable.is_some_and(|path| path.is_absolute() && path.is_file()))
    }

    pub fn set_enabled(enabled: bool) -> io::Result<()> {
        let directory = launch_agents()?;
        let path = directory.join(format!("{LABEL}.plist"));
        if !enabled {
            missing_is_none(fs::remove_file(path))?;
            return Ok(());
        }

        let executable = std::env::current_exe()?;
        let executable = executable.to_str().ok_or_else(|| {
            io::Error::new(io::ErrorKind::InvalidData, "The executable path is not valid UTF-8")
        })?;
        let agent = Dictionary::from_iter([
            ("Label", Value::String(LABEL.into())),
            (
                "ProgramArguments",
                Value::Array(vec![Value::String(executable.into())]),
            ),
            ("LimitLoadToSessionType", Value::String("Aqua".into())),
            ("RunAtLoad", Value::Boolean(true)),
            (
                "AssociatedBundleIdentifiers",
                Value::Array(vec![Value::String(BUNDLE_ID.into())]),
            ),
        ]);
        fs::create_dir_all(directory)?;
        AtomicFile::new(path, AllowOverwrite)
            .write(|file| plist::to_writer_xml(file, &agent))
            .map_err(io::Error::other)
    }
}

#[cfg(target_os = "linux")]
mod imp {
    use super::missing_is_none;
    use atomicwrites::{AllowOverwrite, AtomicFile};
    use gtk::glib::{find_program_in_path, shell_parse_argv, KeyFile, KeyFileFlags};
    use std::fs;
    use std::io::{self, Write};
    use std::path::{Path, PathBuf};

    use crate::platform::Launcher;

    pub const AVAILABLE: bool = true;
    const GROUP: &str = "Desktop Entry";

    fn entry_path() -> io::Result<PathBuf> {
        dirs::config_dir()
            .map(|path| path.join("autostart/com.miraclove.catz.desktop"))
            .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, "The config directory is unavailable"))
    }

    pub fn is_enabled() -> io::Result<bool> {
        let Some(contents) = missing_is_none(fs::read_to_string(entry_path()?))? else {
            return Ok(false);
        };
        let entry = KeyFile::new();
        if entry.load_from_data(&contents, KeyFileFlags::NONE).is_err()
            || entry.boolean(GROUP, "Hidden").unwrap_or(false)
            || !entry.boolean(GROUP, "X-GNOME-Autostart-enabled").unwrap_or(true)
        {
            return Ok(false);
        }
        let target_exists = entry.string(GROUP, "TryExec").is_ok_and(|executable| {
            let executable = Path::new(executable.as_str());
            executable.is_absolute() && find_program_in_path(executable).is_some()
        });
        let command_exists = entry
            .string(GROUP, "Exec")
            .and_then(|command| shell_parse_argv(command.as_str()))
            .is_ok_and(|args| args.first().is_some_and(|program| find_program_in_path(program).is_some()));
        Ok(target_exists && command_exists)
    }

    pub fn set_enabled(enabled: bool) -> io::Result<()> {
        let path = entry_path()?;
        if !enabled {
            missing_is_none(fs::remove_file(path))?;
            return Ok(());
        }

        write_entry(&path, &crate::platform::launcher()?)
    }

    fn write_entry(path: &Path, launcher: &Launcher) -> io::Result<()> {
        let executable = launcher.executable.to_str().ok_or_else(|| {
            io::Error::new(io::ErrorKind::InvalidData, "The executable path is not valid UTF-8")
        })?;

        // GIO looks up argv[0] before expanding %% to %. Pass paths with a
        // percent through a fixed exec command that receives the path as a positional argument.
        let mut command = if executable.contains('%') {
            String::from(r#"/bin/sh -c "exec \"\$@\"" catz ""#)
        } else {
            String::from("\"")
        };
        // Quote the executable using the Desktop Entry rules before KeyFile escapes the value.
        for character in executable.chars() {
            match character {
                '"' | '`' | '$' | '\\' => command.push('\\'),
                '%' => command.push('%'),
                _ => {}
            }
            command.push(character);
        }
        command.push('"');
        for argument in launcher.arguments {
            command.push(' ');
            command.push_str(argument);
        }

        let entry = KeyFile::new();
        entry.set_string(GROUP, "Type", "Application");
        entry.set_string(GROUP, "Name", "Catz");
        entry.set_string(GROUP, "Icon", "catz");
        entry.set_string(GROUP, "Exec", &command);
        entry.set_string(GROUP, "TryExec", executable);

        fs::create_dir_all(path.parent().expect("autostart entry has a parent"))?;
        AtomicFile::new(path, AllowOverwrite)
            .write(|file| file.write_all(entry.to_data().as_bytes()))
            .map_err(io::Error::other)
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn autostart_quotes_an_appimage_path() -> io::Result<()> {
            let directory = tempfile::tempdir()?;
            let launcher = Launcher {
                executable: directory.path().join("猫 \"$100%\\.AppImage"),
                arguments: &["--appimage-extract-and-run"],
            };
            let path = directory.path().join("autostart/catz.desktop");
            write_entry(&path, &launcher)?;

            let entry = KeyFile::new();
            entry.load_from_file(path, KeyFileFlags::NONE).map_err(io::Error::other)?;
            assert_eq!(entry.string(GROUP, "TryExec").unwrap(), launcher.executable.to_str().unwrap());
            let prefix = directory.path().to_str().unwrap();
            assert_eq!(
                entry.string(GROUP, "Exec").unwrap(),
                format!(r#"/bin/sh -c "exec \"\$@\"" catz "{prefix}/猫 \"\$100%%\\.AppImage" --appimage-extract-and-run"#)
            );
            Ok(())
        }
    }
}

#[cfg(not(any(
    target_os = "windows",
    target_os = "linux",
    all(target_os = "macos", not(feature = "mac-app-store"))
)))]
mod imp {
    use std::io;

    pub const AVAILABLE: bool = false;

    pub fn is_enabled() -> io::Result<bool> {
        Ok(false)
    }

    pub fn set_enabled(_enabled: bool) -> io::Result<()> {
        Err(io::Error::new(
            io::ErrorKind::Unsupported,
            "Launch at sign-in is unavailable on this platform",
        ))
    }
}

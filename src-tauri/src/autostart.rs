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

#[cfg(any(target_os = "windows", target_os = "macos"))]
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

#[cfg(target_os = "macos")]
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

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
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

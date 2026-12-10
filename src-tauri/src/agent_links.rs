use std::ffi::{OsStr, OsString};
use std::fs;
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, ExitStatus, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use atomicwrites::{AllowOverwrite, AtomicFile, DisallowOverwrite};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use tauri::WebviewWindow;

use crate::platform::Launcher;

static SETUP: Mutex<()> = Mutex::new(());
const CODEX_ADD: &[&str] = &["mcp", "add", "catz", "--"];
const CLAUDE_CODE_ADD: &[&str] = &[
    "mcp", "add", "--transport", "stdio", "--scope", "user", "catz", "--",
];
const CLAUDE_DESKTOP_CONFIG: &str = "claude_desktop_config.json";
#[cfg(windows)]
const CLAUDE_DESKTOP_PACKAGE: &str = "Claude_pzs8sxrjxfjjc";

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub(crate) enum Agent {
    Codex,
    ClaudeDesktop,
    ClaudeCode,
}

fn add_args(prefix: &[&str], catz: &Launcher) -> Vec<OsString> {
    prefix
        .iter()
        .map(OsString::from)
        .chain([catz.executable.as_os_str().to_owned()])
        .chain(catz.mcp_args().map(OsString::from))
        .collect()
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum SetupResult {
    Added,
    AlreadyAdded,
    CodexConfigured,
    MissingCli,
    MissingApp,
    Conflict,
    InvalidConfig,
    PermissionDenied,
    ConfigChanged,
    TimedOut,
    Failed,
}

fn find_cli(name: &str) -> Option<PathBuf> {
    let user_bin = dirs::home_dir().map(|home| home.join(".local/bin"));
    #[cfg(windows)]
    let standard_bins = dirs::data_local_dir().into_iter().flat_map(|dir| {
        [dir.join("Microsoft/WinGet/Links"), dir.join("Microsoft/WindowsApps")]
    });
    #[cfg(not(windows))]
    let standard_bins = [PathBuf::from("/opt/homebrew/bin"), PathBuf::from("/usr/local/bin")];
    #[cfg(windows)]
    let executables = [format!("{name}.exe"), format!("{name}.cmd")];
    #[cfg(not(windows))]
    let executables = [name.to_owned()];
    let path = std::env::var_os("PATH").unwrap_or_default();
    std::env::split_paths(&path)
        .chain(user_bin)
        .chain(standard_bins)
        .filter(|dir| dir.is_absolute())
        .flat_map(|dir| executables.iter().map(move |name| dir.join(name)))
        .find(|file| file.is_file())
}

fn find_codex_cli() -> io::Result<Option<PathBuf>> {
    if let Some(cli) = find_cli("codex") {
        return Ok(Some(cli));
    }

    // A desktop launch may not inherit the terminal's PATH.
    #[cfg(windows)]
    let bundled = windows_packages::install_dirs("OpenAI.Codex_2p2nqsd0c76g0")?
        .into_iter()
        .map(|dir| dir.join("app/resources/codex.exe"))
        .find(|path| path.is_file());
    #[cfg(target_os = "macos")]
    let bundled = [PathBuf::from("/Applications")]
        .into_iter()
        .chain(dirs::home_dir().map(|dir| dir.join("Applications")))
        .map(|dir| dir.join("Codex.app/Contents/Resources/codex"))
        .find(|path| path.is_file());
    #[cfg(not(any(windows, target_os = "macos")))]
    let bundled = None;

    Ok(bundled)
}

struct CliOutput {
    status: ExitStatus,
    stdout: Vec<u8>,
    stderr: Vec<u8>,
}

fn capture(mut pipe: impl Read + Send + 'static, limit: u64) -> std::thread::JoinHandle<Vec<u8>> {
    std::thread::spawn(move || {
        let mut bytes = Vec::new();
        let _ = (&mut pipe).take(limit).read_to_end(&mut bytes);
        let _ = io::copy(&mut pipe, &mut io::sink());
        bytes
    })
}

fn run_cli(cli: &Path, args: impl IntoIterator<Item = impl AsRef<OsStr>>) -> io::Result<CliOutput> {
    let mut command = Command::new(cli);
    command.args(args).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    // Resolve user-level configuration independently of the app's launch folder.
    if let Some(home) = dirs::home_dir().filter(|path| path.is_dir()) {
        command.current_dir(home);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    let mut child = command.spawn()?;
    let stdout = child.stdout.take().map(|pipe| capture(pipe, 4 * 1024 * 1024));
    let stderr = child.stderr.take().map(|pipe| capture(pipe, 128 * 1024));
    let deadline = Instant::now() + Duration::from_secs(8);
    loop {
        if let Some(status) = child.try_wait()? {
            return Ok(CliOutput {
                status,
                stdout: stdout.and_then(|pipe| pipe.join().ok()).unwrap_or_default(),
                stderr: stderr.and_then(|pipe| pipe.join().ok()).unwrap_or_default(),
            });
        }
        if Instant::now() >= deadline {
            let _ = child.kill();
            let _ = child.wait();
            return Err(io::Error::new(io::ErrorKind::TimedOut, "Agent setup timed out"));
        }
        std::thread::sleep(Duration::from_millis(40));
    }
}

fn existing_registration(config: &Value, catz: &Launcher) -> SetupResult {
    let transport = config.get("transport").unwrap_or(config);
    let is_stdio = transport.get("url").is_none()
        && transport.get("type").map_or(true, |kind| kind.as_str() == Some("stdio"));
    let matches_path = transport.get("command").and_then(Value::as_str).is_some_and(|path| {
        let path = Path::new(path);
        path == catz.executable
            || (path.is_absolute() && matches!((path.canonicalize(), catz.executable.canonicalize()), (Ok(a), Ok(b)) if a == b))
    });
    let matches_args = transport.get("args").and_then(Value::as_array).is_some_and(|args| {
        args.len() == catz.arguments.len() + 1
            && args.iter().zip(catz.mcp_args()).all(|(arg, expected)| arg.as_str() == Some(expected))
    });
    if is_stdio && matches_path && matches_args && config.get("enabled").and_then(Value::as_bool) != Some(false) {
        SetupResult::AlreadyAdded
    } else {
        SetupResult::Conflict
    }
}

fn codex_registration(output: &[u8], catz: &Launcher) -> serde_json::Result<Option<SetupResult>> {
    #[derive(Deserialize)]
    struct Server {
        name: String,
        #[serde(flatten)]
        configuration: Value,
    }

    let servers: Vec<Server> = serde_json::from_slice(output)?;
    Ok(servers
        .into_iter()
        .find(|server| server.name == "catz")
        .map(|server| existing_registration(&server.configuration, catz)))
}

fn cli_failure(stderr: &[u8]) -> SetupResult {
    let diagnostics = String::from_utf8_lossy(stderr);
    let errors = diagnostics
        .lines()
        .filter(|line| !line.trim_start().starts_with("WARNING:"))
        .collect::<Vec<_>>()
        .join("\n")
        .to_ascii_lowercase();
    if ["access is denied", "permission denied", "eacces", "eperm"]
        .iter()
        .any(|reason| errors.contains(reason))
    {
        SetupResult::PermissionDenied
    } else if errors.contains("toml parse error") || errors.contains("failed to load bootstrap configuration") {
        SetupResult::InvalidConfig
    } else {
        SetupResult::Failed
    }
}

fn connect_codex(cli: &Path, catz: &Launcher) -> io::Result<SetupResult> {
    let existing = run_cli(cli, ["mcp", "list", "--json"])?;
    if !existing.status.success() {
        return Ok(cli_failure(&existing.stderr));
    }
    match codex_registration(&existing.stdout, catz).map_err(io::Error::other)? {
        Some(SetupResult::AlreadyAdded) => {}
        Some(result) => return Ok(result),
        None => {
            let added = run_cli(cli, add_args(CODEX_ADD, catz))?;
            if !added.status.success() {
                return Ok(cli_failure(&added.stderr));
            }
        }
    }
    let codex_dir = crate::codex_session::directory()
        .ok_or_else(|| io::Error::other("No Codex user directory"))?;
    add_codex_stop_hook(&codex_dir.join("hooks.json"))?;
    Ok(SetupResult::CodexConfigured)
}

fn read_optional(path: &Path) -> io::Result<Option<Vec<u8>>> {
    match fs::read(path) {
        Ok(bytes) => Ok(Some(bytes)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

fn read_json_object(bytes: &[u8]) -> io::Result<Map<String, Value>> {
    let bytes = bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes);
    serde_json::from_slice(bytes).map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error))
}

fn write_json_config(path: &Path, original: Option<&[u8]>, config: &Map<String, Value>) -> io::Result<()> {
    let directory = path.parent().ok_or_else(|| io::Error::other("Configuration has no directory"))?;
    fs::create_dir_all(directory)?;
    let overwrite = if original.is_some() { AllowOverwrite } else { DisallowOverwrite };
    AtomicFile::new(path, overwrite)
        .write(|file| {
            serde_json::to_writer_pretty(&mut *file, config)?;
            file.write_all(b"\n")?;
            if read_optional(path)?.as_deref() != original {
                return Err(io::Error::new(io::ErrorKind::AlreadyExists, "Configuration changed"));
            }
            Ok(())
        })
        .map_err(|error| match error {
            atomicwrites::Error::User(error) | atomicwrites::Error::Internal(error) => error,
        })
}

fn add_codex_stop_hook(path: &Path) -> io::Result<()> {
    let invalid_hooks = || io::Error::new(io::ErrorKind::InvalidData, "Invalid Codex hook configuration");
    let original = read_optional(path)?;
    let mut config = original.as_deref().map(read_json_object).transpose()?.unwrap_or_default();
    let hooks = config.entry("hooks").or_insert_with(|| json!({})).as_object_mut().ok_or_else(invalid_hooks)?;
    let stop = hooks.entry("Stop").or_insert_with(|| json!([])).as_array_mut().ok_or_else(invalid_hooks)?;
    let handler = json!({
        "type": "mcp_tool",
        "server": "catz",
        "tool": "catz_notify",
        "input": {"source": "Codex", "message": "Task finished", "status": "done",
                  "taskId": "${turn_id}", "sessionId": "${session_id}", "hook": true},
        "timeout": 5
    });
    let mut previous_handler = handler.clone();
    previous_handler["input"].as_object_mut().unwrap().remove("sessionId");
    for group in stop.iter_mut() {
        let handlers = group.get_mut("hooks").and_then(Value::as_array_mut).ok_or_else(invalid_hooks)?;
        for hook in handlers {
            if hook["type"] == "mcp_tool" && hook["server"] == "catz" && hook["tool"] == "catz_notify" {
                if *hook == previous_handler {
                    *hook = handler;
                    return write_json_config(path, original.as_deref(), &config);
                }
                return Ok(());
            }
        }
    }
    // Codex reviews and trusts the hook in its own UI before it can run.
    stop.push(json!({ "hooks": [handler] }));
    write_json_config(path, original.as_deref(), &config)
}

fn invalid_mcp_servers() -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, "mcpServers must be a JSON object")
}

fn claude_code_registration(path: &Path, catz: &Launcher) -> io::Result<Option<SetupResult>> {
    let Some(bytes) = read_optional(path)? else {
        return Ok(None);
    };
    let config = read_json_object(&bytes)?;
    let Some(servers) = config.get("mcpServers") else {
        return Ok(None);
    };
    let servers = servers.as_object().ok_or_else(invalid_mcp_servers)?;
    Ok(servers.get("catz").map(|server| existing_registration(server, catz)))
}

fn connect_claude_code(cli: &Path, catz: &Launcher) -> io::Result<SetupResult> {
    let home = dirs::home_dir().ok_or_else(|| io::Error::other("Home directory is unavailable"))?;
    let folder = std::env::var_os("CLAUDE_CONFIG_DIR")
        .filter(|dir| !dir.is_empty())
        .map_or(home.clone(), |dir| home.join(dir));
    let config = folder.join(".claude.json");
    if let Some(result) = claude_code_registration(&config, catz)? {
        return Ok(result);
    }
    let added = run_cli(cli, add_args(CLAUDE_CODE_ADD, catz))?;
    Ok(match claude_code_registration(&config, catz)? {
        Some(SetupResult::AlreadyAdded) if added.status.success() => SetupResult::Added,
        Some(result) => result,
        None => cli_failure(&added.stderr),
    })
}

fn find_claude_desktop_config() -> io::Result<Option<PathBuf>> {
    #[cfg(windows)]
    if let Some(local) = dirs::data_local_dir() {
        // Claude's MSIX package stores its Roaming AppData in the package cache.
        let packaged = local.join("Packages").join(CLAUDE_DESKTOP_PACKAGE).join("LocalCache/Roaming/Claude");
        if packaged.is_dir() || !windows_packages::install_dirs(CLAUDE_DESKTOP_PACKAGE)?.is_empty() {
            return Ok(Some(packaged.join(CLAUDE_DESKTOP_CONFIG)));
        }
    }

    Ok(dirs::config_dir()
        .map(|dir| dir.join("Claude"))
        .filter(|dir| dir.is_dir())
        .map(|dir| dir.join(CLAUDE_DESKTOP_CONFIG)))
}

fn connect_claude_desktop(path: &Path, catz: &Launcher) -> io::Result<SetupResult> {
    let original = read_optional(path)?;
    let mut config = original.as_deref().map(read_json_object).transpose()?.unwrap_or_default();
    let servers = config
        .entry("mcpServers")
        .or_insert_with(|| Value::Object(Map::new()))
        .as_object_mut()
        .ok_or_else(invalid_mcp_servers)?;
    if let Some(server) = servers.get("catz") {
        return Ok(existing_registration(server, catz));
    }
    let command = catz.executable.to_str().ok_or_else(|| io::Error::other("Catz path is not valid text"))?;
    servers.insert("catz".into(), json!({ "command": command, "args": catz.mcp_args().collect::<Vec<_>>() }));

    write_json_config(path, original.as_deref(), &config)?;
    Ok(SetupResult::Added)
}

fn setup_error(error: io::Error) -> SetupResult {
    match error.kind() {
        io::ErrorKind::PermissionDenied => SetupResult::PermissionDenied,
        io::ErrorKind::InvalidData => SetupResult::InvalidConfig,
        io::ErrorKind::AlreadyExists => SetupResult::ConfigChanged,
        io::ErrorKind::TimedOut => SetupResult::TimedOut,
        _ => SetupResult::Failed,
    }
}

fn connect(agent: Agent) -> io::Result<SetupResult> {
    let catz = crate::platform::launcher()?;
    match agent {
        Agent::Codex => find_codex_cli()?.map_or(Ok(SetupResult::MissingCli), |cli| connect_codex(&cli, &catz)),
        Agent::ClaudeDesktop => find_claude_desktop_config()?.map_or(Ok(SetupResult::MissingApp), |path| connect_claude_desktop(&path, &catz)),
        Agent::ClaudeCode => find_cli("claude").map_or(Ok(SetupResult::MissingCli), |cli| connect_claude_code(&cli, &catz)),
    }
}

#[tauri::command]
pub async fn connect_agent(
    window: WebviewWindow,
    agent: Agent,
    runtime: tauri::State<'_, crate::runtime::Runtime>,
) -> Result<SetupResult, String> {
    if window.label() != "settings" {
        return Err("Open Catz Settings to connect an agent.".into());
    }
    runtime.require_notifications()?;
    tauri::async_runtime::spawn_blocking(move || {
        let _setup = SETUP.lock().unwrap_or_else(|error| error.into_inner());
        connect(agent).unwrap_or_else(setup_error)
    }).await.map_err(|_| "Agent setup failed.".into())
}

#[tauri::command]
pub async fn test_codex_notification(
    window: WebviewWindow,
    runtime: tauri::State<'_, crate::runtime::Runtime>,
) -> Result<(), String> {
    if window.label() != "settings" {
        return Err("Open Catz Settings to test notifications.".into());
    }
    runtime.require_notifications()?;
    tauri::async_runtime::spawn_blocking(|| {
        crate::notify::notify_sync("Codex", "Test notification", "done", "", None)
    })
    .await
    .map_err(|_| "Catz notification test failed.".to_string())?
}

#[cfg(windows)]
mod windows_packages {
    use std::ffi::OsString;
    use std::io;
    use std::os::windows::ffi::OsStringExt;
    use std::path::PathBuf;
    use std::ptr::null_mut;

    const INSUFFICIENT_BUFFER: i32 = 122;

    #[link(name = "kernel32")]
    extern "system" {
        fn GetPackagesByPackageFamily(
            family: *const u16,
            count: *mut u32,
            names: *mut *mut u16,
            buffer_len: *mut u32,
            buffer: *mut u16,
        ) -> i32;
        fn GetPackagePathByFullName(name: *const u16, path_len: *mut u32, path: *mut u16) -> i32;
    }

    pub(super) fn install_dirs(family: &str) -> io::Result<Vec<PathBuf>> {
        let family: Vec<_> = family.encode_utf16().chain([0]).collect();
        let mut count = 0;
        let mut buffer_len = 0;
        // The first call obtains the sizes for the name pointers and their backing storage.
        let result = unsafe {
            GetPackagesByPackageFamily(family.as_ptr(), &mut count, null_mut(), &mut buffer_len, null_mut())
        };
        match result {
            0 => return Ok(Vec::new()),
            INSUFFICIENT_BUFFER => {}
            code => return Err(io::Error::from_raw_os_error(code)),
        }
        let mut names = vec![null_mut(); count as usize];
        let mut buffer = vec![0; buffer_len as usize];
        // Both buffers remain allocated until all returned package names have been used.
        let result = unsafe {
            GetPackagesByPackageFamily(family.as_ptr(), &mut count, names.as_mut_ptr(), &mut buffer_len, buffer.as_mut_ptr())
        };
        if result != 0 {
            return Err(io::Error::from_raw_os_error(result));
        }
        names.truncate(count as usize);
        names.into_iter().map(package_dir).collect()
    }

    fn package_dir(name: *mut u16) -> io::Result<PathBuf> {
        let mut len = 0;
        // `name` is a NUL-terminated string in the result of GetPackagesByPackageFamily.
        let result = unsafe { GetPackagePathByFullName(name, &mut len, null_mut()) };
        if result != INSUFFICIENT_BUFFER {
            return Err(io::Error::from_raw_os_error(result));
        }
        let mut path = vec![0; len as usize];
        // The allocated array has the capacity returned by the first call.
        let result = unsafe { GetPackagePathByFullName(name, &mut len, path.as_mut_ptr()) };
        if result != 0 {
            return Err(io::Error::from_raw_os_error(result));
        }
        path.truncate(len.saturating_sub(1) as usize);
        Ok(OsString::from_wide(&path).into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn direct_launcher(executable: impl Into<PathBuf>) -> Launcher {
        Launcher { executable: executable.into(), arguments: &[] }
    }

    #[test]
    fn local_agent_commands_keep_the_executable_and_its_flag_separate() {
        let catz = direct_launcher("C:/Program Files/Catz/catz.exe");
        for prefix in [CODEX_ADD, CLAUDE_CODE_ADD] {
            let args = add_args(prefix, &catz);
            assert_eq!(&args[args.len() - 3..], [OsStr::new("--"), catz.executable.as_os_str(), OsStr::new("--mcp")]);
        }
    }

    #[test]
    fn agent_registrations_keep_appimage_extraction_before_the_mcp_flag() {
        let catz = Launcher {
            executable: "/tmp/Catz Linux.AppImage".into(),
            arguments: &["--appimage-extract-and-run"],
        };
        let args = add_args(CODEX_ADD, &catz);
        assert_eq!(
            &args[CODEX_ADD.len()..],
            [catz.executable.as_os_str(), OsStr::new("--appimage-extract-and-run"), OsStr::new("--mcp")]
        );
        let config = json!({"command":catz.executable,"args":["--appimage-extract-and-run","--mcp"]});
        assert_eq!(existing_registration(&config, &catz), SetupResult::AlreadyAdded);
    }

    #[test]
    fn existing_connections_are_only_matched_to_the_same_stdio_program() {
        let catz = direct_launcher("C:/Program Files/Catz/catz.exe");
        let mut current = json!({"transport":{"command":catz.executable,"args":["--mcp"]}});
        assert_eq!(existing_registration(&current, &catz), SetupResult::AlreadyAdded);
        current["enabled"] = json!(false);
        assert_eq!(existing_registration(&current, &catz), SetupResult::Conflict);
        current["enabled"] = json!(true);
        current["transport"]["type"] = json!("http");
        assert_eq!(existing_registration(&current, &catz), SetupResult::Conflict);
        assert_eq!(existing_registration(&json!({"url":"https://example.invalid"}), &catz), SetupResult::Conflict);
    }

    #[test]
    fn codex_list_distinguishes_a_missing_entry_from_a_conflict() {
        let launcher = direct_launcher("C:/Program Files/Catz/catz.exe");
        assert_eq!(codex_registration(b"[]", &launcher).unwrap(), None);
        let other = br#"[{"name":"extensions","enabled":true,"transport":{"type":"streamable_http","url":"https://example.invalid"}}]"#;
        assert_eq!(codex_registration(other, &launcher).unwrap(), None);
        let catz = br#"[{"name":"catz","enabled":true,"transport":{"type":"stdio","command":"C:/Program Files/Catz/catz.exe","args":["--mcp"],"env":null,"env_vars":[],"cwd":null},"startup_timeout_sec":null,"tool_timeout_sec":null,"auth_status":"unsupported"}]"#;
        assert_eq!(codex_registration(catz, &launcher).unwrap(), Some(SetupResult::AlreadyAdded));
        let conflict = br#"[{"name":"catz","enabled":true,"transport":{"type":"streamable_http","url":"https://example.invalid"}}]"#;
        assert_eq!(codex_registration(conflict, &launcher).unwrap(), Some(SetupResult::Conflict));
    }

    #[test]
    fn cli_setup_errors_distinguish_permissions_from_malformed_config() {
        let denied = b"Error: failed to write MCP servers to config.toml\n\nCaused by:\n    Access is denied. (os error 5)";
        let invalid = b"Error: failed to load bootstrap configuration\n\nCaused by:\n    TOML parse error at line 1, column 12";
        assert_eq!(cli_failure(denied), SetupResult::PermissionDenied);
        assert_eq!(cli_failure(invalid), SetupResult::InvalidConfig);
        assert_eq!(cli_failure(b"unexpected output"), SetupResult::Failed);
    }

    #[test]
    fn codex_setup_adds_a_single_stop_hook_and_keeps_existing_hooks() -> io::Result<()> {
        let fixture = tempfile::tempdir_in(env!("CARGO_MANIFEST_DIR"))?;
        let path = fixture.path().join("hooks.json");
        let original = json!({"description": "My hooks", "hooks": {
            "Stop": [{"hooks": [{"type": "command", "command": "existing"}]}],
            "SessionStart": [{"hooks": [{"type": "command", "command": "setup"}]}]
        }});
        fs::write(&path, serde_json::to_vec(&original)?)?;
        add_codex_stop_hook(&path)?;
        let first = fs::read(&path)?;
        let saved: Value = serde_json::from_slice(&first)?;
        assert_eq!(saved["description"], original["description"]);
        assert_eq!(saved["hooks"]["SessionStart"], original["hooks"]["SessionStart"]);
        assert_eq!(saved["hooks"]["Stop"][0], original["hooks"]["Stop"][0]);
        let hook = &saved["hooks"]["Stop"][1]["hooks"][0];
        assert_eq!(hook["type"], "mcp_tool");
        assert_eq!(hook["server"], "catz");
        assert_eq!(hook["tool"], "catz_notify");
        assert_eq!(hook["input"]["message"], "Task finished");
        assert_eq!(hook["input"]["hook"], true);
        assert_eq!(hook["input"]["sessionId"], "${session_id}");
        add_codex_stop_hook(&path)?;
        assert_eq!(fs::read(&path)?, first);
        Ok(())
    }

    #[test]
    fn codex_setup_upgrades_the_original_hook_and_keeps_custom_input() -> io::Result<()> {
        let fixture = tempfile::tempdir_in(env!("CARGO_MANIFEST_DIR"))?;
        let path = fixture.path().join("hooks.json");
        let mut original = json!({"hooks": {"Stop": [{"hooks": [{
            "type": "mcp_tool", "server": "catz", "tool": "catz_notify", "timeout": 5,
            "input": {"source": "Codex", "message": "Task finished", "status": "done",
                      "taskId": "${turn_id}", "hook": true}
        }]}]}});
        fs::write(&path, serde_json::to_vec(&original)?)?;
        add_codex_stop_hook(&path)?;
        let updated: Value = serde_json::from_slice(&fs::read(&path)?)?;
        let groups = updated["hooks"]["Stop"].as_array().unwrap();
        assert_eq!(groups.len(), 1);
        assert_eq!(groups[0]["hooks"][0]["input"]["sessionId"], "${session_id}");

        original["hooks"]["Stop"][0]["hooks"][0]["input"]["message"] = json!("Custom completion");
        let custom = serde_json::to_vec(&original)?;
        fs::write(&path, &custom)?;
        add_codex_stop_hook(&path)?;
        assert_eq!(fs::read(&path)?, custom);
        Ok(())
    }

    #[test]
    fn codex_setup_leaves_invalid_hook_config_in_place() -> io::Result<()> {
        let fixture = tempfile::tempdir_in(env!("CARGO_MANIFEST_DIR"))?;
        let path = fixture.path().join("hooks.json");
        let invalid = br#"{"hooks":{"Stop":{"hooks":[]}}}"#;
        fs::write(&path, invalid)?;
        assert_eq!(add_codex_stop_hook(&path).unwrap_err().kind(), io::ErrorKind::InvalidData);
        assert_eq!(fs::read(&path)?, invalid);
        Ok(())
    }

    #[cfg(windows)]
    #[test]
    fn desktop_setup_upserts_once_and_preserves_other_settings() -> io::Result<()> {
        let fixture = tempfile::tempdir_in(env!("CARGO_MANIFEST_DIR"))?;
        let config_path = fixture.path().join("claude_desktop_config.json");
        let catz = direct_launcher(fixture.path().join("猫 Catz.exe"));
        let previous = br#"{"preferences":{"theme":"dark"},"mcpServers":{"other":{"command":"other.exe","args":["--tool"]}}}"#;
        std::fs::write(&config_path, previous)?;

        assert_eq!(connect_claude_desktop(&config_path, &catz)?, SetupResult::Added);
        let saved = std::fs::read(&config_path)?;
        assert_eq!(serde_json::from_slice::<Value>(&saved)?, json!({
            "preferences": {"theme":"dark"},
            "mcpServers": {
                "other": {"command":"other.exe", "args":["--tool"]},
                "catz": {"command":catz.executable, "args":["--mcp"]}
            }
        }));
        assert_eq!(connect_claude_desktop(&config_path, &catz)?, SetupResult::AlreadyAdded);
        assert_eq!(connect_claude_desktop(&config_path, &direct_launcher("C:/Other/Catz.exe"))?, SetupResult::Conflict);
        assert_eq!(std::fs::read(&config_path)?, saved);
        Ok(())
    }

    #[cfg(windows)]
    #[test]
    fn desktop_setup_leaves_invalid_settings_in_place() -> io::Result<()> {
        let fixture = tempfile::tempdir_in(env!("CARGO_MANIFEST_DIR"))?;
        let config_path = fixture.path().join("claude_desktop_config.json");
        for invalid in [b"[invalid".as_slice(), br#"{"mcpServers":[]}"#] {
            std::fs::write(&config_path, invalid)?;
            assert_eq!(
                connect_claude_desktop(&config_path, &direct_launcher("C:/Catz.exe")).unwrap_err().kind(),
                io::ErrorKind::InvalidData
            );
            assert_eq!(std::fs::read(&config_path)?, invalid);
        }
        Ok(())
    }
}

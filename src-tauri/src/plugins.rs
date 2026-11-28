use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginManifest {
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub version: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub entry: String,
    #[serde(default)]
    pub permissions: Vec<String>,
    #[serde(default)]
    pub dir: String,
}

pub fn plugins_dir() -> PathBuf {
    dirs::data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("com.miraclove.catz")
        .join("plugins")
}

pub fn ensure_dir() -> Result<PathBuf, String> {
    let dir = plugins_dir();
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir)
}

pub fn list() -> Result<Vec<PluginManifest>, String> {
    let dir = ensure_dir()?;
    let mut plugins = Vec::new();
    let Ok(entries) = fs::read_dir(&dir) else {
        return Ok(plugins);
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let Ok(text) = fs::read_to_string(path.join("catz-plugin.json")) else {
            continue;
        };
        let Ok(mut manifest) = serde_json::from_str::<PluginManifest>(&text) else {
            continue;
        };
        if !valid_id(&manifest.id)
            || path.file_name().and_then(|name| name.to_str()) != Some(manifest.id.as_str())
        {
            continue;
        }
        if manifest.entry.is_empty() || manifest.entry.contains("..") {
            manifest.entry = "index.js".into();
        }
        manifest.dir = path.display().to_string();
        plugins.push(manifest);
    }
    plugins.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(plugins)
}

pub fn source(id: &str) -> Result<(PluginManifest, String), String> {
    if !valid_id(id) {
        return Err("Invalid plugin id.".into());
    }
    let dir = plugins_dir().join(id);
    let manifest_text = fs::read_to_string(dir.join("catz-plugin.json"))
        .map_err(|error| format!("Plugin manifest not found: {error}"))?;
    let mut manifest: PluginManifest =
        serde_json::from_str(&manifest_text).map_err(|error| error.to_string())?;
    if manifest.entry.is_empty() || manifest.entry.contains("..") {
        manifest.entry = "index.js".into();
    }
    manifest.dir = dir.display().to_string();
    let source = fs::read_to_string(dir.join(&manifest.entry))
        .map_err(|error| format!("Plugin entry not found: {error}"))?;
    Ok((manifest, source))
}

pub fn open_dir() -> Result<(), String> {
    let dir = ensure_dir()?;
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&dir)
            .spawn()
            .map_err(|error| error.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&dir)
            .spawn()
            .map_err(|error| error.to_string())?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(&dir)
            .spawn()
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

pub fn install_example() -> Result<PluginManifest, String> {
    let dir = ensure_dir()?.join("paw-counter");
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    fs::write(
        dir.join("catz-plugin.json"),
        include_str!("../../plugins/paw-counter/catz-plugin.json"),
    )
    .map_err(|error| error.to_string())?;
    fs::write(
        dir.join("index.js"),
        include_str!("../../plugins/paw-counter/index.js"),
    )
    .map_err(|error| error.to_string())?;
    let manifest = list()?
        .into_iter()
        .find(|plugin| plugin.id == "paw-counter")
        .ok_or_else(|| "Example plugin did not install.".to_string())?;
    Ok(manifest)
}

fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 64
        && id
            .chars()
            .all(|ch| ch.is_ascii_lowercase() || ch.is_ascii_digit() || ch == '-')
}

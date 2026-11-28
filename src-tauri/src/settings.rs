use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use atomicwrites::{AllowOverwrite, AtomicFile};
use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const DEFAULT_KEYBOARD_TONE: &str = "mx-clear";
pub const DEFAULT_MOUSE_TONE: &str = "crisp";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct CustomCat {
    pub id: String,
    pub name: String,
    pub fur: String,
    pub edge: String,
    pub iris: String,
    pub whisker: String,
    pub point: Option<String>,
    pub tabby: bool,
    pub source: String,
    pub confidence: Option<f64>,
}

impl Default for CustomCat {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: "New cat".into(),
            fur: "#19171b".into(),
            edge: "#333036".into(),
            iris: "#e5f672".into(),
            whisker: "#b4aead".into(),
            point: None,
            tabby: false,
            source: "local".into(),
            confidence: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct McpServerConfig {
    pub id: String,
    pub name: String,
    pub command: String,
    pub args: Vec<String>,
    pub env: HashMap<String, String>,
    pub enabled: bool,
    pub watch_tool: Option<String>,
    pub watch_args: Value,
    pub poll_interval_secs: u64,
}

impl Default for McpServerConfig {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: "MCP server".into(),
            command: String::new(),
            args: Vec::new(),
            env: HashMap::new(),
            enabled: false,
            watch_tool: None,
            watch_args: Value::Object(Default::default()),
            poll_interval_secs: 20,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    pub breed: String,
    pub keyboard_sound: bool,
    pub mouse_sound: bool,
    pub keyboard_tone: String,
    pub mouse_tone: String,
    pub keyboard_volume: u8,
    pub mouse_volume: u8,
    pub handover_animation: bool,
    pub duel_voice: bool,
    pub scale: f64,
    pub show_key_labels: bool,
    pub show_key_bubbles: bool,
    pub privacy_mode: bool,
    pub paused: bool,
    pub click_through: bool,
    pub always_on_top: bool,
    pub reduced_motion: bool,
    pub custom_cats: Vec<CustomCat>,
    pub ai_base_url: String,
    pub ai_model: String,
    pub mcp_servers: Vec<McpServerConfig>,
    pub enabled_plugins: Vec<String>,
    pub language: String,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            breed: "black".into(),
            keyboard_sound: false,
            mouse_sound: false,
            keyboard_tone: DEFAULT_KEYBOARD_TONE.into(),
            mouse_tone: DEFAULT_MOUSE_TONE.into(),
            keyboard_volume: 50,
            mouse_volume: 50,
            handover_animation: true,
            duel_voice: true,
            scale: 1.0,
            show_key_labels: false,
            show_key_bubbles: true,
            privacy_mode: false,
            paused: false,
            click_through: false,
            always_on_top: true,
            reduced_motion: false,
            custom_cats: Vec::new(),
            ai_base_url: "https://api.openai.com/v1".into(),
            ai_model: "gpt-4o-mini".into(),
            mcp_servers: Vec::new(),
            enabled_plugins: Vec::new(),
            language: "en".into(),
        }
    }
}

impl Settings {
    pub fn sanitize(&mut self) {
        self.custom_cats.retain(|cat| {
            !cat.id.is_empty()
                && !matches!(cat.id.as_str(), "black" | "huangzongzi" | "siamese")
                && cat.id.starts_with("custom-")
        });
        for cat in &mut self.custom_cats {
            cat.name = cat.name.trim().to_string();
            if cat.name.is_empty() {
                cat.name = "Custom cat".into();
            }
            if cat.name.len() > 40 {
                cat.name.truncate(40);
            }
            cat.fur = clean_color(&cat.fur, "#19171b");
            cat.edge = clean_color(&cat.edge, "#333036");
            cat.iris = clean_color(&cat.iris, "#e5f672");
            cat.whisker = clean_color(&cat.whisker, "#b4aead");
            cat.point = cat.point.as_ref().map(|color| clean_color(color, "#3d2c22"));
            cat.source = if cat.source == "ai" { "ai" } else { "local" }.into();
        }
        self.custom_cats.dedup_by(|a, b| a.id == b.id);

        if !matches!(self.breed.as_str(), "black" | "huangzongzi" | "siamese")
            && !self.custom_cats.iter().any(|cat| cat.id == self.breed)
        {
            self.breed = "black".into();
        }
        if !matches!(self.keyboard_tone.as_str(), "mx-clear" | "mx-blue") {
            self.keyboard_tone = DEFAULT_KEYBOARD_TONE.into();
        }
        if !matches!(self.mouse_tone.as_str(), "crisp" | "g502") {
            self.mouse_tone = DEFAULT_MOUSE_TONE.into();
        }
        self.keyboard_volume = self.keyboard_volume.min(100);
        self.mouse_volume = self.mouse_volume.min(100);
        self.scale = self.scale.clamp(0.65, 1.4);
        if !self.scale.is_finite() {
            self.scale = 1.0;
        }
        if self.ai_base_url.trim().is_empty() {
            self.ai_base_url = "https://api.openai.com/v1".into();
        }
        if self.ai_model.trim().is_empty() {
            self.ai_model = "gpt-4o-mini".into();
        }
        self.mcp_servers.retain(|server| !server.command.trim().is_empty());
        for server in &mut self.mcp_servers {
            if server.id.is_empty() {
                server.id = format!("mcp-{}", now_id());
            }
            if server.name.trim().is_empty() {
                server.name = "MCP server".into();
            }
            server.poll_interval_secs = server.poll_interval_secs.clamp(5, 3600);
        }
        self.mcp_servers.dedup_by(|a, b| a.id == b.id);

        self.enabled_plugins.retain(|id| {
            !id.is_empty()
                && id
                    .chars()
                    .all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' || ch == '.')
        });
        self.enabled_plugins.sort();
        self.enabled_plugins.dedup();

        if !matches!(
            self.language.as_str(),
            "en" | "zh-CN" | "ja" | "ko" | "es" | "fr" | "de" | "pt-BR" | "ru"
        ) {
            self.language = "en".into();
        }
    }

    pub fn merged_with(&self, patch: &Value) -> Result<Self, String> {
        let mut value = serde_json::to_value(self).map_err(|e| e.to_string())?;
        let map = value.as_object_mut().ok_or("settings must be an object")?;
        if let Some(patch) = patch.as_object() {
            for (key, item) in patch {
                if map.contains_key(key) {
                    map.insert(key.clone(), item.clone());
                }
            }
        }
        let mut next: Settings = serde_json::from_value(value).map_err(|e| e.to_string())?;
        next.sanitize();
        Ok(next)
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct WindowPos {
    pub x: i32,
    pub y: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
struct Store {
    settings: Settings,
    window: Option<WindowPos>,
}

impl Default for Store {
    fn default() -> Self {
        Self {
            settings: Settings::default(),
            window: None,
        }
    }
}

#[derive(Debug, Clone)]
pub struct LoadedStore {
    pub settings: Settings,
    pub window: Option<WindowPos>,
}

pub fn store_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("settings.json")
}

pub fn load(path: &Path) -> LoadedStore {
    let fallback = LoadedStore {
        settings: Settings::default(),
        window: None,
    };
    let Ok(text) = fs::read_to_string(path) else {
        return fallback;
    };

    let parsed: Result<LoadedStore, String> = (|| {
        let value: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
        if value.get("settings").is_some() {
            let mut store: Store = serde_json::from_value(value).map_err(|e| e.to_string())?;
            store.settings.sanitize();
            Ok(LoadedStore {
                settings: store.settings,
                window: store.window,
            })
        } else {
            // Migrate an early flat settings file.
            let mut settings: Settings = serde_json::from_value(value).map_err(|e| e.to_string())?;
            settings.sanitize();
            Ok(LoadedStore {
                settings,
                window: None,
            })
        }
    })();

    match parsed {
        Ok(store) => store,
        Err(error) => {
            eprintln!("settings.json parse failed: {error}");
            let backup = path.with_extension("json.bak");
            let _ = fs::copy(path, &backup);
            fallback
        }
    }
}

pub fn save(
    path: &Path,
    settings: &Settings,
    window: Option<WindowPos>,
) -> Result<(), String> {
    let store = Store {
        settings: settings.clone(),
        window,
    };
    let bytes = serde_json::to_vec_pretty(&store).map_err(|e| e.to_string())?;
    AtomicFile::new(path, AllowOverwrite)
        .write(|file| file.write_all(&bytes))
        .map_err(|e| e.to_string())
}

fn clean_color(value: &str, fallback: &str) -> String {
    let value = value.trim();
    if value.len() == 7
        && value.starts_with('#')
        && value[1..].chars().all(|c| c.is_ascii_hexdigit())
    {
        value.to_ascii_lowercase()
    } else {
        fallback.into()
    }
}

pub fn now_id() -> u64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_millis() as u64)
        .unwrap_or(0);
    timestamp ^ ((rand::random::<u32>() as u64) << 20)
}

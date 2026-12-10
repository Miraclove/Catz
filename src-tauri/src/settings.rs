use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use atomicwrites::{AllowOverwrite, AtomicFile};
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;

pub const DEFAULT_KEYBOARD_TONE: &str = "mx-clear";
pub const DEFAULT_MOUSE_TONE: &str = "crisp";
pub const DEFAULT_AI_BASE_URL: &str = "https://api.openai.com/v1";
const MAX_MARKINGS: usize = 8;
const MAX_MARKING_POINTS: usize = 24;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum FaceMarkingKind {
    Mask,
    Patch,
    Blaze,
    Muzzle,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct FaceMarking {
    pub kind: FaceMarkingKind,
    pub color: String,
    pub points: Vec<[f64; 2]>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct BackMarking {
    pub color: String,
    pub points: Vec<[f64; 2]>,
}

fn marking_items(value: &Value) -> impl Iterator<Item = &Value> {
    value
        .as_array()
        .into_iter()
        .flatten()
        .take(MAX_MARKINGS)
}

fn marking_geometry(marking: &Value) -> Option<(String, Vec<[f64; 2]>)> {
    let color = valid_color(marking.get("color")?.as_str()?)?;
    let vertices = marking.get("points")?.as_array()?;
    if !(3..=MAX_MARKING_POINTS).contains(&vertices.len()) {
        return None;
    }
    let points = vertices
        .iter()
        .map(|vertex| match vertex.as_array()?.as_slice() {
            [x, y] => Some([x.as_f64()?.clamp(0.0, 1.0), y.as_f64()?.clamp(0.0, 1.0)]),
            _ => None,
        })
        .collect::<Option<Vec<_>>>()?;
    let area = points
        .iter()
        .zip(points.iter().cycle().skip(1))
        .map(|([x1, y1], [x2, y2])| x1 * y2 - x2 * y1)
        .sum::<f64>();
    (area.abs() > 0.001).then_some((color, points))
}

pub fn parse_face_markings(value: &Value) -> Vec<FaceMarking> {
    marking_items(value)
        .filter_map(|marking| {
            let kind = serde_json::from_value(marking.get("kind")?.clone()).ok()?;
            let (color, points) = marking_geometry(marking)?;
            Some(FaceMarking { kind, color, points })
        })
        .collect()
}

pub fn parse_back_markings(value: &Value) -> Vec<BackMarking> {
    marking_items(value)
        .filter_map(|marking| {
            let (color, points) = marking_geometry(marking)?;
            Some(BackMarking { color, points })
        })
        .collect()
}

fn deserialize_face_markings<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<Vec<FaceMarking>>, D::Error> {
    Option::<Value>::deserialize(deserializer).map(|value| value.as_ref().map(parse_face_markings))
}

fn deserialize_back_markings<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<Vec<BackMarking>>, D::Error> {
    Option::<Value>::deserialize(deserializer).map(|value| value.as_ref().map(parse_back_markings))
}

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
    pub legs: Option<String>,
    pub tabby: bool,
    pub ears: Option<String>,
    #[serde(alias = "face_mask")]
    pub face_mask: Option<String>,
    pub muzzle: Option<String>,
    pub blaze: bool,
    pub chest: Option<String>,
    pub paws: Option<String>,
    #[serde(
        alias = "face_markings",
        deserialize_with = "deserialize_face_markings",
        skip_serializing_if = "Option::is_none"
    )]
    pub face_markings: Option<Vec<FaceMarking>>,
    #[serde(
        alias = "back_markings",
        deserialize_with = "deserialize_back_markings",
        skip_serializing_if = "Option::is_none"
    )]
    pub back_markings: Option<Vec<BackMarking>>,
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
            legs: None,
            tabby: false,
            ears: None,
            face_mask: None,
            muzzle: None,
            blaze: false,
            chest: None,
            paws: None,
            face_markings: None,
            back_markings: None,
            source: "local".into(),
            confidence: None,
        }
    }
}

impl CustomCat {
    pub fn sanitize(&mut self) {
        self.name = self.name.trim().chars().take(40).collect();
        if self.name.is_empty() {
            self.name = "Custom cat".into();
        }
        self.fur = clean_color(&self.fur, "#19171b");
        self.edge = clean_color(&self.edge, "#333036");
        self.iris = clean_color(&self.iris, "#e5f672");
        self.whisker = clean_color(&self.whisker, "#b4aead");
        for color in [
            &mut self.point,
            &mut self.legs,
            &mut self.ears,
            &mut self.face_mask,
            &mut self.muzzle,
            &mut self.chest,
            &mut self.paws,
        ] {
            *color = color.as_deref().and_then(valid_color);
        }
        self.source = if self.source == "ai" { "ai" } else { "local" }.into();
        self.confidence = self
            .confidence
            .filter(|value| value.is_finite())
            .map(|value| value.clamp(0.0, 1.0));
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

fn deserialize_keyboard_layout<'de, D: Deserializer<'de>>(deserializer: D) -> Result<String, D::Error> {
    let value = Value::deserialize(deserializer)?;
    let layout = match value.as_str() {
        Some(
            layout @ ("us" | "uk" | "dvorak" | "colemak" | "zh-cn" | "ja-jis" | "ko-kr"
            | "fr-fr" | "fr-be" | "fr-ca" | "de-de" | "de-ch" | "es-es" | "es-419"
            | "pt-br-abnt2" | "us-intl" | "fr-bepo" | "fr-ch" | "fr-ca-multi" | "de-neo"
            | "ja-kana" | "colemak-dh" | "fr-oss" | "physical:ko-390" | "physical:ko-final"
            | "physical:zh-zhuyin" | "physical:zh-cangjie"),
        ) => layout,
        Some(id) if valid_catalog_layout(id) => id,
        _ => "auto",
    };
    Ok(layout.into())
}

fn valid_catalog_layout(id: &str) -> bool {
    let Some(id) = id.strip_prefix("xkb:") else {
        return false;
    };
    let (layout, variant) = id
        .split_once(':')
        .map_or((id, None), |(layout, variant)| (layout, Some(variant)));
    // The frontend resolves IDs against the shipped catalog. The store checks their syntax.
    (1..=16).contains(&layout.len())
        && layout.bytes().all(|ch| ch.is_ascii_lowercase())
        && variant.map_or(true, |variant| {
            (1..=48).contains(&variant.len())
                && variant
                    .bytes()
                    .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, b'-' | b'_'))
        })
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
    #[serde(deserialize_with = "deserialize_keyboard_layout")]
    pub keyboard_layout: String,
    pub privacy_mode: bool,
    pub paused: bool,
    pub click_through: bool,
    pub always_on_top: bool,
    pub reduced_motion: bool,
    pub christmas_theme: bool,
    pub custom_cats: Vec<CustomCat>,
    pub ai_provider: String,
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
            keyboard_layout: "auto".into(),
            privacy_mode: false,
            paused: false,
            click_through: false,
            always_on_top: true,
            reduced_motion: false,
            christmas_theme: false,
            custom_cats: Vec::new(),
            ai_provider: String::new(),
            ai_base_url: DEFAULT_AI_BASE_URL.into(),
            ai_model: String::new(),
            mcp_servers: Vec::new(),
            enabled_plugins: Vec::new(),
            language: "en".into(),
        }
    }
}

impl Settings {
    pub fn sanitize(&mut self) {
        self.custom_cats.retain(|cat| cat.id.starts_with("custom-"));
        for cat in &mut self.custom_cats {
            cat.sanitize();
        }
        self.custom_cats.dedup_by(|a, b| a.id == b.id);

        if !matches!(self.breed.as_str(), "black" | "huangzongzi" | "siamese" | "ragdoll")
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
        self.ai_provider = self.ai_provider.trim().to_owned();
        if self.ai_provider.is_empty() && self.ai_base_url.trim().is_empty() {
            self.ai_base_url = DEFAULT_AI_BASE_URL.into();
        }
        self.ai_model = self.ai_model.trim().to_owned();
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
    valid_color(value).unwrap_or_else(|| fallback.into())
}

pub fn valid_color(value: &str) -> Option<String> {
    let value = value.trim();
    (value.len() == 7
        && value.starts_with('#')
        && value[1..].bytes().all(|byte| byte.is_ascii_hexdigit()))
    .then(|| value.to_ascii_lowercase())
}

pub fn now_id() -> u64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_millis() as u64)
        .unwrap_or(0);
    timestamp ^ ((rand::random::<u32>() as u64) << 20)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn christmas_theme_defaults_to_off_when_missing() {
        let directory = tempfile::tempdir().unwrap();
        let path = store_path(directory.path());
        let defaults = serde_json::to_value(load(&path).settings).unwrap();
        assert_eq!(defaults["christmasTheme"], false);

        for (contents, breed, scale) in [
            (r#"{}"#, "black", 1.0),
            (r#"{"breed":"siamese","scale":1.15}"#, "siamese", 1.15),
            (
                r#"{"settings":{"breed":"siamese","scale":1.15}}"#,
                "siamese",
                1.15,
            ),
        ] {
            fs::write(&path, contents).unwrap();
            let loaded = load(&path);
            assert_eq!(loaded.settings.breed, breed, "{contents}");
            assert_eq!(loaded.settings.scale, scale, "{contents}");
            let snapshot = serde_json::to_value(loaded.settings).unwrap();
            assert_eq!(snapshot["christmasTheme"], false, "{contents}");
        }
    }

    #[test]
    fn christmas_theme_patches_survive_saving_and_reloading() {
        let directory = tempfile::tempdir().unwrap();
        let path = store_path(directory.path());
        fs::write(
            &path,
            r#"{"settings":{"breed":"siamese","scale":1.15},"window":{"x":-50,"y":120}}"#,
        )
        .unwrap();
        let mut loaded = load(&path);

        for enabled in [true, false] {
            let updated = loaded
                .settings
                .merged_with(&json!({ "christmasTheme": enabled }))
                .unwrap()
                .merged_with(&json!({ "reducedMotion": true }))
                .unwrap();
            save(&path, &updated, loaded.window).unwrap();

            let stored: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
            assert_eq!(stored["settings"]["christmasTheme"], enabled);
            loaded = load(&path);
            assert_eq!(loaded.settings, updated);
            assert_eq!(loaded.settings.breed, "siamese");
            assert_eq!(loaded.settings.scale, 1.15);
            assert!(loaded.settings.reduced_motion);
            let window = loaded.window.unwrap();
            assert_eq!((window.x, window.y), (-50, 120));
        }
    }

    #[test]
    fn ragdoll_is_available_in_fresh_settings() {
        let settings = Settings::default()
            .merged_with(&json!({ "breed": "ragdoll" }))
            .unwrap();
        assert_eq!(settings.breed, "ragdoll");
        assert!(settings.custom_cats.is_empty());
    }

    #[test]
    fn keyboard_layout_round_trips_through_settings_patches_and_the_store() {
        let dir = tempfile::tempdir().unwrap();
        let path = store_path(dir.path());
        fs::write(&path, r#"{"keyboardSound":true,"language":"zh-CN"}"#).unwrap();
        let old = load(&path).settings;
        assert_eq!(serde_json::to_value(&old).unwrap()["keyboardLayout"], "auto");

        let manual = old.merged_with(&json!({"keyboardLayout":"fr-ca"})).unwrap();
        let manual = manual.merged_with(&json!({"language":"ja"})).unwrap();
        save(&path, &manual, Some(WindowPos { x: 12, y: 34 })).unwrap();
        let saved: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        assert_eq!(saved["settings"]["keyboardLayout"], "fr-ca");
        let reloaded = load(&path);
        assert_eq!(reloaded.settings, manual);
        assert!(reloaded.settings.keyboard_sound);
        assert_eq!(reloaded.settings.language, "ja");
        assert_eq!(reloaded.window.unwrap().x, 12);
    }

    #[test]
    fn settings_accept_every_manual_keyboard_choice_and_can_restore_automatic() {
        let mut settings = Settings::default();
        for id in [
            "us", "uk", "dvorak", "colemak", "zh-cn", "ja-jis", "ko-kr", "fr-fr", "fr-be",
            "fr-ca", "de-de", "de-ch", "es-es", "es-419", "pt-br-abnt2", "us-intl", "fr-bepo",
            "fr-ch", "fr-ca-multi", "de-neo", "ja-kana", "colemak-dh", "fr-oss",
            "physical:ko-390", "physical:ko-final", "physical:zh-zhuyin", "physical:zh-cangjie", "auto",
        ] {
            settings = settings.merged_with(&json!({"keyboardLayout": id})).unwrap();
            assert_eq!(settings.keyboard_layout, id);
        }
    }

    #[test]
    fn registered_xkb_preferences_survive_a_store_reload() {
        let dir = tempfile::tempdir().unwrap();
        let path = store_path(dir.path());
        for id in [
            "xkb:pt", "xkb:br:nativo", "xkb:fr:afnor", "xkb:us:workman", "xkb:in:eng",
            "xkb:ma:french", "xkb:us:alt-intl", "xkb:jp:OADG109A", "xkb:hu:101_qwertz_dot_dead",
        ] {
            let settings = Settings::default().merged_with(&json!({"keyboardLayout": id})).unwrap();
            save(&path, &settings, None).unwrap();
            assert_eq!(load(&path).settings.keyboard_layout, id);
        }
    }

    #[test]
    fn invalid_keyboard_layout_entries_fall_back_without_losing_other_settings() {
        let dir = tempfile::tempdir().unwrap();
        let path = store_path(dir.path());
        for invalid in [
            json!("unknown"), json!(null), json!({"source":"xkb"}), json!("xkb:"),
            json!("xkb:fr:"), json!("xkb::bepo"), json!("xkb:fr:bepo:extra"),
            json!("xkb:fr:../bepo"), json!("xkb:fr:é"), json!(format!("xkb:fr:{}", "z".repeat(80))),
            json!("physical:other"),
        ] {
            fs::write(&path, json!({
                "settings": {"keyboardLayout": invalid, "privacyMode": true},
                "window": {"x": 42, "y": 13}
            }).to_string()).unwrap();
            let loaded = load(&path);
            let saved = serde_json::to_value(&loaded.settings).unwrap();
            assert_eq!(saved["keyboardLayout"], "auto");
            assert!(loaded.settings.privacy_mode);
            assert_eq!(loaded.window.unwrap().x, 42);
            assert!(!path.with_extension("json.bak").exists());
        }
    }
}

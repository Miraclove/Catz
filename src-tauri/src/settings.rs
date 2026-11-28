use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use atomicwrites::{AllowOverwrite, AtomicFile};
use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const DEFAULT_KEYBOARD_TONE: &str = "mx-clear";
pub const DEFAULT_MOUSE_TONE: &str = "crisp";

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
        }
    }
}

impl Settings {
    pub fn sanitize(&mut self) {
        if !matches!(self.breed.as_str(), "black" | "huangzongzi" | "siamese") {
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

use reqwest::blocking::Client;
use serde::Deserialize;
use serde_json::{json, Value};
use std::time::Duration;

use crate::settings::{now_id, CustomCat, Settings};

const KEYRING_SERVICE: &str = "com.miraclove.catz";
const KEYRING_USER: &str = "llm-api-key";

fn entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER).map_err(|error| error.to_string())
}

pub fn key_configured() -> bool {
    entry()
        .and_then(|entry| entry.get_password().map_err(|error| error.to_string()))
        .map(|key| !key.trim().is_empty())
        .unwrap_or(false)
}

pub fn save_key(key: &str) -> Result<(), String> {
    let key = key.trim();
    if key.is_empty() {
        return Err("The API key is empty.".into());
    }
    entry()?
        .set_password(key)
        .map_err(|error| error.to_string())
}

pub fn clear_key() -> Result<(), String> {
    entry()?
        .delete_credential()
        .map_err(|error| error.to_string())
}

#[derive(Debug, Deserialize)]
struct GeneratedProfile {
    #[serde(default)]
    name: String,
    fur: String,
    edge: String,
    iris: String,
    whisker: String,
    #[serde(default)]
    point: Option<String>,
    #[serde(default)]
    tabby: bool,
    #[serde(default)]
    confidence: Option<f64>,
}

pub fn generate_cat(settings: &Settings, image_data_url: &str, name: &str) -> Result<CustomCat, String> {
    if !image_data_url.starts_with("data:image/") {
        return Err("The selected file is not an image.".into());
    }
    if image_data_url.len() > 8 * 1024 * 1024 {
        return Err("The photo is too large. Choose an image under 8 MB.".into());
    }
    let api_key = entry()?
        .get_password()
        .map_err(|_| "No LLM API key configured. Add one in AI Cat Studio.".to_string())?;
    if api_key.trim().is_empty() {
        return Err("No LLM API key configured. Add one in AI Cat Studio.".into());
    }

    let system = "You are a precise cat art director. Analyze the cat photo and return ONLY a JSON object, no markdown, no prose. \
The schema is: {\"name\":string,\"fur\":\"#rrggbb\",\"edge\":\"#rrggbb\",\"iris\":\"#rrggbb\",\"whisker\":\"#rrggbb\",\"point\":\"#rrggbb\"|\"none\",\"tabby\":boolean,\"confidence\":number}. \
fur is the main coat color, edge a darker outline color, iris the eye color, whisker a visible whisker color, point is a darker extremity/face color for pointed cats or \"none\", tabby means visible tabby stripes. \
Choose colors that read clearly as a small flat vector cat, not a photographic palette.";

    let user_text = format!(
        "Create a Catz profile for the cat in this photo. Requested display name: {}.",
        if name.trim().is_empty() { "a new cat" } else { name.trim() }
    );

    let base = settings.ai_base_url.trim().trim_end_matches('/');
    let endpoint = if base.ends_with("/chat/completions") {
        base.to_string()
    } else {
        format!("{base}/chat/completions")
    };
    let body = json!({
        "model": settings.ai_model,
        "temperature": 0.2,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": [
                {"type": "text", "text": user_text},
                {"type": "image_url", "image_url": {"url": image_data_url}}
            ]}
        ]
    });

    let client = Client::builder()
        .timeout(Duration::from_secs(90))
        .build()
        .map_err(|error| error.to_string())?;
    let response = client
        .post(endpoint)
        .header("Authorization", format!("Bearer {}", api_key.trim()))
        .header("Content-Type", "application/json")
        .json(&body)
        .send()
        .map_err(|error| format!("LLM request failed: {error}"))?;
    let status = response.status();
    let text = response
        .text()
        .map_err(|error| format!("Could not read the LLM response: {error}"))?;
    if !status.is_success() {
        let short = text.chars().take(500).collect::<String>();
        return Err(format!("LLM returned HTTP {status}: {short}"));
    }

    let value: Value = serde_json::from_str(&text)
        .map_err(|error| format!("LLM response was not JSON: {error}"))?;
    let content = value
        .pointer("/choices/0/message/content")
        .ok_or_else(|| "LLM response did not contain message content.".to_string())?;
    let content = content
        .as_str()
        .map(ToOwned::to_owned)
        .or_else(|| {
            content.as_array().map(|parts| {
                parts
                    .iter()
                    .filter_map(|part| part.get("text").and_then(Value::as_str))
                    .collect::<String>()
            })
        })
        .ok_or_else(|| "LLM response content was not text.".to_string())?;

    let json_text = extract_json(&content)
        .ok_or_else(|| "The LLM did not return a cat profile.".to_string())?;
    let profile: GeneratedProfile = serde_json::from_str(json_text)
        .map_err(|error| format!("The cat profile was invalid: {error}"))?;
    let id = format!("custom-{}", now_id());
    let display_name = if name.trim().is_empty() {
        if profile.name.trim().is_empty() {
            "My cat".to_string()
        } else {
            profile.name.trim().chars().take(40).collect()
        }
    } else {
        name.trim().chars().take(40).collect()
    };

    Ok(CustomCat {
        id,
        name: display_name,
        fur: clean_hex(&profile.fur, "#19171b"),
        edge: clean_hex(&profile.edge, "#333036"),
        iris: clean_hex(&profile.iris, "#e5f672"),
        whisker: clean_hex(&profile.whisker, "#b4aead"),
        point: profile
            .point
            .as_deref()
            .filter(|value| *value != "none")
            .map(|value| clean_hex(value, "#3d2c22")),
        tabby: profile.tabby,
        source: "ai".into(),
        confidence: profile.confidence.map(|value| value.clamp(0.0, 1.0)),
    })
}

fn extract_json(content: &str) -> Option<&str> {
    let start = content.find('{')?;
    let end = content.rfind('}')?;
    (end > start).then_some(&content[start..=end])
}

fn clean_hex(value: &str, fallback: &str) -> String {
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

use reqwest::blocking::{Client, RequestBuilder};
use reqwest::header::HeaderValue;
use reqwest::Url;
use serde::Serialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fmt::Write as _;
use std::io::Read;
use std::time::Duration;

use crate::settings::{Settings, DEFAULT_AI_BASE_URL};

const ANTHROPIC_VERSION: &str = "2023-06-01";
const MAX_MODEL_LIST_BYTES: u64 = 12 * 1024 * 1024;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Provider {
    pub id: &'static str,
    pub label: &'static str,
    pub base_url: &'static str,
    pub requires_key: bool,
}

impl Provider {
    const fn new(id: &'static str, label: &'static str, base_url: &'static str, requires_key: bool) -> Self {
        Self { id, label, base_url, requires_key }
    }
}

const CUSTOM_PROVIDER: Provider = Provider::new("custom", "Custom OpenAI-compatible", "", false);

pub static PROVIDERS: &[Provider] = &[
    Provider::new("openai", "OpenAI", DEFAULT_AI_BASE_URL, true),
    Provider::new("anthropic", "Anthropic", "https://api.anthropic.com/v1", true),
    Provider::new("gemini", "Google Gemini", "https://generativelanguage.googleapis.com/v1beta/openai", true),
    Provider::new("deepseek", "DeepSeek", "https://api.deepseek.com", true),
    Provider::new("openrouter", "OpenRouter", "https://openrouter.ai/api/v1", true),
    Provider::new("kimi", "Kimi (Moonshot)", "https://api.moonshot.ai/v1", true),
    Provider::new("xai", "xAI (Grok)", "https://api.x.ai/v1", true),
    Provider::new("mistral", "Mistral", "https://api.mistral.ai/v1", true),
    Provider::new("ollama", "Ollama (local)", "http://127.0.0.1:11434/v1", false),
    CUSTOM_PROVIDER,
];

pub(crate) struct Connection {
    pub(crate) provider: &'static Provider,
    pub(crate) base: Url,
}

impl Connection {
    pub(crate) fn resolve(
        settings: &Settings,
        provider: Option<&str>,
        base_url: Option<&str>,
    ) -> Result<Self, String> {
        let provider = provider.unwrap_or(&settings.ai_provider).trim();
        let base = base_url.unwrap_or(&settings.ai_base_url);
        let provider = if provider.is_empty() {
            provider_for_base(&canonical_base(base)?)
        } else {
            PROVIDERS.iter().find(|preset| preset.id == provider)
                .ok_or("Select a supported AI provider.")?
        };
        let base = if provider.id == "custom" { base } else { provider.base_url };
        Ok(Self { provider, base: canonical_base(base)? })
    }

    pub(crate) fn key_account(&self) -> String {
        let mut account = format!("llm-api-key:{}", self.provider.id);
        if self.provider.id == "custom" {
            account.push(':');
            for byte in Sha256::digest(self.base.as_str()) {
                let _ = write!(account, "{byte:02x}");
            }
        }
        account
    }

    pub(crate) fn endpoint(&self, route: &str) -> Url {
        let mut url = self.base.clone();
        let path = self.base.path().trim_end_matches('/');
        url.set_path(&format!("{path}/{route}"));
        url
    }

    pub(crate) fn authorize(&self, request: RequestBuilder, key: Option<&str>) -> Result<RequestBuilder, String> {
        let request = match (self.provider.id, key) {
            ("anthropic", Some(key)) => {
                let mut key = HeaderValue::from_str(key).map_err(|_| "The API key contains invalid characters.")?;
                key.set_sensitive(true);
                request.header("anthropic-version", ANTHROPIC_VERSION).header("x-api-key", key)
            }
            (_, Some(key)) => request.bearer_auth(key),
            (_, None) => request,
        };
        Ok(request)
    }
}

pub(crate) fn canonical_base(base: &str) -> Result<Url, String> {
    let invalid_url = "Enter a valid HTTP or HTTPS base URL without credentials.";
    let mut url = Url::parse(base.trim()).map_err(|_| invalid_url.to_string())?;
    if !matches!(url.scheme(), "http" | "https")
        || url.host().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err(invalid_url.into());
    }
    let path = url.path().trim_end_matches('/');
    let path = path.strip_suffix("/chat/completions").unwrap_or(path).trim_end_matches('/');
    let path = path.to_owned();
    url.set_path(&path);
    url.set_fragment(None);
    Ok(url)
}

fn provider_for_base(base: &Url) -> &'static Provider {
    let url = base.as_str().trim_end_matches('/');
    let url = match url {
        "https://api.deepseek.com/v1" => "https://api.deepseek.com",
        "http://localhost:11434/v1" => "http://127.0.0.1:11434/v1",
        _ => url,
    };
    PROVIDERS.iter().find(|provider| provider.base_url == url)
        .unwrap_or(&CUSTOM_PROVIDER)
}

pub(crate) fn client(timeout: u64) -> Result<Client, String> {
    Client::builder()
        .timeout(Duration::from_secs(timeout))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "Could not initialize the provider connection.".into())
}

pub(crate) fn send_json(request: RequestBuilder, operation: &str, max_bytes: u64) -> Result<Value, String> {
    let response = request.send().map_err(|_| format!("Could not reach the provider for {operation}."))?;
    let status = response.status();
    if !status.is_success() {
        return Err(format!("The provider returned HTTP {status} for {operation}."));
    }
    let mut bytes = Vec::new();
    response.take(max_bytes + 1).read_to_end(&mut bytes)
        .map_err(|_| format!("Could not read the provider's {operation} response."))?;
    if bytes.len() as u64 > max_bytes {
        return Err(format!("The provider's {operation} response is too large."));
    }
    serde_json::from_slice(&bytes)
        .map_err(|_| format!("The provider's {operation} response was not valid JSON."))
}

pub(crate) fn list_models(connection: &Connection, key: Option<&str>) -> Result<Vec<String>, String> {
    let client = client(25)?;
    let provider = connection.provider.id;
    if provider == "ollama" {
        return list_ollama_models(connection, &client, key);
    }
    let route = match provider {
        "openrouter" => "models/user",
        "xai" => "language-models",
        _ => "models",
    };
    let mut url = connection.endpoint(route);
    if provider == "anthropic" {
        url.query_pairs_mut().append_pair("limit", "1000");
    } else if provider == "openrouter" {
        url.query_pairs_mut().append_pair("output_modalities", "text");
    }
    let request = client.get(url);
    let value = send_json(connection.authorize(request, key)?, "model discovery", MAX_MODEL_LIST_BYTES)?;
    listed_vision_models(provider, &value)
}

fn listed_vision_models(provider: &str, value: &Value) -> Result<Vec<String>, String> {
    let list_field = if provider == "xai" { "models" } else { "data" };
    let items = value.get(list_field).and_then(Value::as_array)
        .ok_or("The provider response did not contain a model list.")?;
    let models = items.iter().filter_map(|item| {
        let id = item.get("id")?.as_str()?.trim();
        let id = if provider == "gemini" { id.strip_prefix("models/").unwrap_or(id) } else { id };
        (!id.is_empty() && accepts_photos(provider, id, item)).then(|| id.to_owned())
    });
    Ok(sorted_unique(models))
}

fn sorted_unique(models: impl Iterator<Item = String>) -> Vec<String> {
    let mut models: Vec<_> = models.collect();
    models.sort_unstable();
    models.dedup();
    models
}

fn list_ollama_models(connection: &Connection, client: &Client, key: Option<&str>) -> Result<Vec<String>, String> {
    let mut tags = connection.base.clone();
    tags.set_path("/api/tags");
    let mut show = connection.base.clone();
    show.set_path("/api/show");
    let request = connection.authorize(client.get(tags), key)?;
    let value = send_json(request, "model discovery", MAX_MODEL_LIST_BYTES)?;
    let items = value.get("models").and_then(Value::as_array)
        .ok_or("The provider response did not contain a model list.")?;
    let models = items.iter().filter_map(|item| {
        let name = item.get("name").or_else(|| item.get("model"))?.as_str()?.trim();
        if name.is_empty() {
            return None;
        }
        // Ollama's show endpoint reads installed model metadata without loading a model for inference.
        let request = connection.authorize(client.post(show.clone()), key).ok()?.json(&json!({"model": name}));
        let metadata = send_json(request, "model details", MAX_MODEL_LIST_BYTES).ok()?;
        let capabilities = metadata.get("capabilities")?;
        (has_modality(capabilities, "vision")? && has_modality(capabilities, "completion")?)
            .then(|| name.to_owned())
    });
    Ok(sorted_unique(models))
}

fn has_modality(value: &Value, modality: &str) -> Option<bool> {
    Some(value.as_array()?.iter().any(|name| name.as_str() == Some(modality)))
}

fn accepts_photos(provider: &str, id: &str, item: &Value) -> bool {
    let outputs_text = ["/architecture/output_modalities", "/output_modalities"]
        .into_iter()
        .find_map(|path| has_modality(item.pointer(path)?, "text"));
    if outputs_text == Some(false)
        || item.pointer("/capabilities/completion_chat").and_then(Value::as_bool) == Some(false)
    {
        return false;
    }

    // Prefer the endpoint's declared capabilities since aliases can change over time.
    let image_input = [
        "/capabilities/image_input/supported", "/capabilities/vision", "/capabilities/image_input",
        "/supports_vision", "/vision",
    ].into_iter().find_map(|path| item.pointer(path)?.as_bool())
        .or_else(|| {
            ["/architecture/input_modalities", "/input_modalities", "/modalities/input"]
                .into_iter()
                .find_map(|path| has_modality(item.pointer(path)?, "image"))
        });

    image_input.unwrap_or_else(|| documented_vision_model(provider, id))
}

fn documented_vision_model(provider: &str, id: &str) -> bool {
    // These providers' catalogs can omit capabilities. Accept documented chat model IDs and dated
    // snapshots, keeping unknown IDs available through manual entry.
    let families: &[&str] = match provider {
        "openai" => &[
            "gpt-6.2-astra", "gpt-6.2-sol", "gpt-6.1-terra", "gpt-6.1-sol", "gpt-6-astra", "gpt-6-sol",
            "gpt-6-luna", "gpt-5.6-sol", "gpt-5.6-terra", "gpt-5.6-luna", "gpt-5.5", "gpt-5.4",
            "gpt-5.4-mini", "gpt-5.4-nano", "gpt-5.2", "gpt-5.1", "gpt-5", "gpt-5-mini", "gpt-5-nano",
            "gpt-4.1", "gpt-4.1-mini", "gpt-4.1-nano", "gpt-4o", "gpt-4o-mini", "gpt-4-turbo",
            "gpt-4-vision-preview", "o1", "o3", "o4-mini",
        ],
        "gemini" => &[
            "gemini-4-hydrogen", "gemini-4-neon", "gemini-4-carbon", "gemini-4-argon", "gemini-3.8-flash",
            "gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-pro-preview", "gemini-3.1-flash-lite-preview", "gemini-3.1-flash-lite",
            "gemini-3-pro-preview", "gemini-3-flash-preview", "gemini-2.5-pro", "gemini-2.5-flash",
            "gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-2.0-flash-lite", "gemini-1.5-pro",
            "gemini-1.5-flash", "gemini-1.5-flash-8b", "gemini-flash-latest", "gemini-flash-lite-latest",
            "gemini-pro-latest",
        ],
        "deepseek" => &["deepseek-flash", "deepseek-v4-flash", "deepseek-v4-flash-vision-exp"],
        "kimi" => &[
            "kimi-k3.1-pro", "kimi-k3.1-pro-highspeed", "kimi-k3", "kimi-k2.6", "kimi-k2.5",
            "moonshot-v1-8k-vision-preview", "moonshot-v1-32k-vision-preview", "moonshot-v1-128k-vision-preview",
        ],
        "anthropic" => {
            // Claude 3 and the subsequent Claude Opus, Sonnet and Haiku families accept images.
            return ["claude-3-", "claude-3.", "claude-opus-", "claude-sonnet-", "claude-haiku-"]
                .iter().copied().any(|prefix| id.starts_with(prefix));
        }
        _ => return false,
    };
    families.iter().copied().any(|family| id == family || id.strip_prefix(family)
        .is_some_and(|suffix| is_snapshot(provider, suffix)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn custom_routes_preserve_path_and_query_and_scope_keys_by_endpoint() {
        let settings = Settings::default();
        let custom = |base: &str| Connection::resolve(&settings, Some("custom"), Some(base)).unwrap();
        let base = custom("https://provider.test/v1/");
        let equivalent = custom(" HTTPS://PROVIDER.TEST:443/v1/chat/completions/#unused ");
        assert_eq!(base.key_account(), equivalent.key_account());
        assert_eq!(equivalent.endpoint("models").as_str(), "https://provider.test/v1/models");
        for changed in ["https://other.test/v1", "http://provider.test/v1", "https://provider.test:8080/v1", "https://provider.test/v2", "https://provider.test/v1?route=image"] {
            assert_ne!(base.key_account(), custom(changed).key_account());
        }
        assert_eq!(custom("https://provider.test/team%2Fspace/v1/chat/completions/?api-version=1")
            .endpoint("chat/completions").as_str(),
            "https://provider.test/team%2Fspace/v1/chat/completions?api-version=1");
        assert!(canonical_base("https://user:secret@provider.test/v1").is_err());
    }

    #[test]
    fn named_providers_have_fixed_destinations_and_legacy_urls_keep_their_route() {
        let legacy = Settings::default().merged_with(&json!({
            "aiBaseUrl": "https://old.test/v1/", "aiModel": "existing-model",
        })).unwrap();
        let legacy_connection = Connection::resolve(&legacy, None, None).unwrap();
        assert_eq!(legacy_connection.provider.id, "custom");
        assert_eq!(legacy.ai_base_url, "https://old.test/v1/");
        assert_eq!(legacy.ai_model, "existing-model");

        let preset = Connection::resolve(&legacy, Some("openai"), Some("https://old.test/v1")).unwrap();
        let separate = Connection::resolve(&legacy, Some("custom"), Some(DEFAULT_AI_BASE_URL)).unwrap();
        let other = Connection::resolve(&legacy, Some("deepseek"), None).unwrap();
        assert_eq!(preset.endpoint("models").as_str(), "https://api.openai.com/v1/models");
        assert_ne!(preset.key_account(), separate.key_account());
        assert_ne!(preset.key_account(), other.key_account());

        let legacy_alias = Connection::resolve(&Settings::default(), None, Some("https://api.deepseek.com/v1")).unwrap();
        assert_eq!(legacy_alias.provider.id, "deepseek");
        assert_eq!(legacy_alias.endpoint("models").as_str(), "https://api.deepseek.com/models");
    }

    #[test]
    fn provider_model_lists_only_include_available_image_to_text_models() {
        let openai = json!({"data": [
            {"id": "gpt-4o-2024-08-06"}, {"id": "gpt-4o-mini"}, {"id": "gpt-4o-realtime-preview"},
            {"id": "gpt-3.5-turbo"}, {"id": "o3-mini"}, {"id": "gpt-5"},
            {"id": "gpt-5-mini", "input_modalities": ["text"]},
        ]});
        assert_eq!(listed_vision_models("openai", &openai).unwrap(), ["gpt-4o-2024-08-06", "gpt-4o-mini", "gpt-5"]);

        let gemini = json!({"data": [
            {"id": "models/gemini-2.0-flash-001"}, {"id": "gemini-2.5-flash-preview-09-2025"},
            {"id": "gemini-2.5-flash-preview-tts"}, {"id": "gemini-2.5-flash-image"},
        ]});
        assert_eq!(listed_vision_models("gemini", &gemini).unwrap(), ["gemini-2.0-flash-001", "gemini-2.5-flash-preview-09-2025"]);

        let deepseek = json!({"data":[{"id":"deepseek-flash"},{"id":"deepseek-v4-pro"},{"id":"deepseek-chat"}]});
        assert_eq!(listed_vision_models("deepseek", &deepseek).unwrap(), ["deepseek-flash"]);

        let openrouter = json!({"data":[
            {"id":"service/vision", "architecture":{"input_modalities":["text","image"],"output_modalities":["text"]}},
            {"id":"service/text", "architecture":{"input_modalities":["text"],"output_modalities":["text"]}},
            {"id":"service/image-only", "architecture":{"input_modalities":["text","image"],"output_modalities":["image"]}},
            {"id":"service/unknown"},
        ]});
        assert_eq!(listed_vision_models("openrouter", &openrouter).unwrap(), ["service/vision"]);

        let xai = json!({"models":[
            {"id":"grok-vision","input_modalities":["image","text"],"output_modalities":["text"]},
            {"id":"grok-text","input_modalities":["text"],"output_modalities":["text"]},
        ]});
        assert_eq!(listed_vision_models("xai", &xai).unwrap(), ["grok-vision"]);

        let mistral = json!({"data":[
            {"id":"pixtral-latest","capabilities":{"vision":true,"completion_chat":true}},
            {"id":"embed","capabilities":{"vision":true,"completion_chat":false}},
            {"id":"codestral","capabilities":{"vision":false,"completion_chat":true}},
        ]});
        assert_eq!(listed_vision_models("mistral", &mistral).unwrap(), ["pixtral-latest"]);
    }
}

fn is_snapshot(provider: &str, suffix: &str) -> bool {
    let Some(suffix) = suffix.strip_prefix('-') else { return false };
    if provider == "gemini" {
        // Gemini versioned variants commonly use suffixes such as -001 or -preview-09-2025.
        return (suffix.len() == 3 && suffix.bytes().all(|byte| byte.is_ascii_digit()))
            || suffix.strip_prefix("preview-").is_some_and(|date| {
                date.len() == 7 && date.bytes().enumerate()
                    .all(|(index, byte)| if index == 2 { byte == b'-' } else { byte.is_ascii_digit() })
            });
    }
    suffix.len() == 10 && suffix.bytes().enumerate()
        .all(|(index, byte)| if matches!(index, 4 | 7) { byte == b'-' } else { byte.is_ascii_digit() })
}

use reqwest::blocking::Client;
use reqwest::Url;
use serde_json::{json, Value};
use std::io::Read;
use std::time::Duration;

use crate::settings::{now_id, parse_face_markings, valid_color, CustomCat, Settings};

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

const PORTRAIT_PROMPT: &str = r##"Analyze the individual cat in this photo for a small flat-color desktop portrait. Return only one JSON object. Do not use breed to infer markings. Inspect the body coat, each ear, the eye color, tail and leg points, paw tips or socks, and the chest bib. Examine the mask outline around each eye, cheek and forehead, the width and path of any blaze, the muzzle and chin color, and left-right differences. Do not default a colorpoint cat to a Siamese face when it has a white blaze, muzzle or bib. Keep those light areas.

Return these fields:
- name: display name
- fur, edge, iris, whisker: hex colors as #rrggbb for body fur, outline, eyes and whiskers
- point, ears, faceMask, muzzle, chest, paws: #rrggbb or null for the distinct tail/leg points, ear fur, face mask, muzzle/chin, chest bib and paw tips
- blaze, tabby: booleans for a light forehead-to-muzzle stripe and visible tabby stripes
- faceMarkings: optional list of up to 8 objects {"kind":"mask"|"patch"|"blaze"|"muzzle","color":"#rrggbb","points":[[x,y],...]}, from 3 to 24 vertices in order per polygon
- confidence: 0 to 1

For faceMarkings, imagine the cat looking straight at you. x=0 is the cheek on the viewer's left, x=1 is the cheek on the viewer's right. y=0 is the forehead between the ears, y=1 is the chin. Eye centers are near (0.28,0.45) and (0.72,0.45), the nose near (0.50,0.65). Outline only visible features, without ears or chest. Trace the mask and blaze shape instead of using a standard template. Use separate patches to preserve asymmetry. Omit uncertain polygons and keep the color and blaze fields for features you can identify."##;

fn request_key(entered: Option<&str>) -> Result<String, String> {
    let key = match entered.map(str::trim).filter(|key| !key.is_empty()) {
        Some(key) => key.to_owned(),
        None => entry()?.get_password().unwrap_or_default(),
    };
    if key.trim().is_empty() {
        return Err("Enter an API key or save one in the OS keychain.".into());
    }
    Ok(key)
}

fn endpoint(base: &str, route: &str) -> Result<Url, String> {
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
    let base_path = path.strip_suffix("/chat/completions").unwrap_or(path).trim_end_matches('/');
    url.set_path(&format!("{base_path}/{route}"));
    url.set_fragment(None);
    Ok(url)
}

fn client(timeout: u64) -> Result<Client, String> {
    Client::builder()
        .timeout(Duration::from_secs(timeout))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "Could not initialize the provider connection.".into())
}

pub fn list_models(
    settings: &Settings,
    base_url: Option<&str>,
    entered_key: Option<&str>,
) -> Result<Vec<String>, String> {
    let base = base_url.filter(|url| !url.trim().is_empty()).unwrap_or(&settings.ai_base_url);
    let url = endpoint(base, "models")?;
    let key = request_key(entered_key)?;
    let response = client(25)?
        .get(url)
        .bearer_auth(key.trim())
        .send()
        .map_err(|error| format!("Could not load models: {}", error.without_url()))?;
    let status = response.status();
    if !status.is_success() {
        return Err(format!("The model list endpoint returned HTTP {status}."));
    }
    let value: Value = response.json().map_err(|_| "The model list response was not valid JSON.")?;
    let items = value.get("data").and_then(Value::as_array)
        .ok_or("The provider's model list is missing its data array.")?;
    let mut models: Vec<String> = items
        .iter()
        .filter_map(|item| item.get("id")?.as_str())
        .map(str::trim)
        .filter(|id| !id.is_empty())
        .map(ToOwned::to_owned)
        .collect();
    models.sort();
    models.dedup();
    Ok(models)
}

pub fn generate_cat(
    settings: &Settings,
    image_data_url: &str,
    name: &str,
    entered_key: Option<&str>,
) -> Result<CustomCat, String> {
    if !image_data_url.starts_with("data:image/") {
        return Err("The selected file is not an image.".into());
    }
    if image_data_url.len() > 8 * 1024 * 1024 {
        return Err("The photo is too large. Choose an image under 8 MB.".into());
    }
    let model = settings.ai_model.trim();
    if model.is_empty() {
        return Err("Select or enter a model first.".into());
    }
    let url = endpoint(&settings.ai_base_url, "chat/completions")?;
    let key = request_key(entered_key)?;
    let user_text = format!(
        "Create a Catz profile for the cat in this photo. Requested display name: {}.",
        if name.trim().is_empty() { "a new cat" } else { name.trim() }
    );

    let body = json!({
        "model": model,
        "temperature": 0.2,
        "messages": [
            {"role": "system", "content": PORTRAIT_PROMPT},
            {"role": "user", "content": [
                {"type": "text", "text": user_text},
                {"type": "image_url", "image_url": {"url": image_data_url}}
            ]}
        ]
    });

    let response = client(90)?
        .post(url)
        .bearer_auth(key.trim())
        .json(&body)
        .send()
        .map_err(|error| format!("LLM request failed: {}", error.without_url()))?;
    let status = response.status();
    if !status.is_success() {
        return Err(format!("LLM returned HTTP {status}."));
    }
    const MAX_RESPONSE_BYTES: u64 = 256 * 1024;
    let mut bytes = Vec::new();
    response
        .take(MAX_RESPONSE_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "Could not read the LLM response.")?;
    if bytes.len() as u64 > MAX_RESPONSE_BYTES {
        return Err("The LLM response is too large.".into());
    }
    let value: Value = serde_json::from_slice(&bytes)
        .map_err(|_| "The LLM response was not valid JSON.")?;
    let content = value
        .pointer("/choices/0/message/content")
        .ok_or("The LLM response did not contain message content.")?;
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
        .ok_or("The LLM response content was not text.")?;

    parse_profile(&content, name)
}

fn parse_profile(content: &str, name: &str) -> Result<CustomCat, String> {
    let json_text = extract_json(content).ok_or("The LLM did not return a cat profile.")?;
    let profile: serde_json::Map<String, Value> = serde_json::from_str(json_text)
        .map_err(|_| "The cat profile was not a valid JSON object.")?;
    let text = |key| profile.get(key).and_then(Value::as_str);
    let color = |key| text(key).and_then(valid_color);
    let flag = |key| profile.get(key).and_then(Value::as_bool).unwrap_or(false);
    let default = CustomCat::default();
    let mut cat = CustomCat {
        id: format!("custom-{}", now_id()),
        name: if name.trim().is_empty() {
            text("name").filter(|name| !name.trim().is_empty()).unwrap_or("My cat")
        } else {
            name
        }.into(),
        fur: color("fur").unwrap_or(default.fur),
        edge: color("edge").unwrap_or(default.edge),
        iris: color("iris").unwrap_or(default.iris),
        whisker: color("whisker").unwrap_or(default.whisker),
        point: color("point"),
        tabby: flag("tabby"),
        ears: color("ears"),
        face_mask: color("faceMask").or_else(|| color("face_mask")),
        muzzle: color("muzzle"),
        blaze: flag("blaze"),
        chest: color("chest"),
        paws: color("paws"),
        face_markings: Some(
            profile
                .get("faceMarkings")
                .or_else(|| profile.get("face_markings"))
                .map(parse_face_markings)
                .unwrap_or_default(),
        ),
        source: "ai".into(),
        confidence: profile.get("confidence").and_then(Value::as_f64),
    };
    cat.sanitize();
    Ok(cat)
}

fn extract_json(content: &str) -> Option<&str> {
    let start = content.find('{')?;
    let end = content.rfind('}')?;
    (end > start).then_some(&content[start..=end])
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader, Write};
    use std::net::TcpListener;
    use std::thread;

    #[test]
    fn model_listing_normalizes_completion_url_and_uses_entered_key() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}/v1/chat/completions/", listener.local_addr().unwrap());
        let server = thread::spawn(move || {
            let (mut socket, _) = listener.accept().unwrap();
            socket.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
            let mut lines = BufReader::new(&socket).lines();
            let request = lines.next().unwrap().unwrap();
            let authorized = lines
                .map(Result::unwrap)
                .take_while(|line| !line.is_empty())
                .any(|line| line.eq_ignore_ascii_case("authorization: Bearer mock-key"));
            let body = r#"{"data":[{"id":"vision-b"},{"id":"vision-a"},{"id":"vision-c"},{"id":"vision-b"},{"id":" "}]}"#;
            write!(socket, "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).unwrap();
            (request, authorized)
        });

        let models = list_models(&Settings::default(), Some(&base), Some(" mock-key ")).unwrap();
        let (request, authorized) = server.join().unwrap();
        assert_eq!(request, "GET /v1/models HTTP/1.1");
        assert!(authorized);
        assert_eq!(models, ["vision-a", "vision-b", "vision-c"]);
    }

    #[test]
    fn endpoint_retains_prefix_and_query() {
        for base in ["https://provider.test/v1/", "https://provider.test/v1/chat/completions/"] {
            assert_eq!(endpoint(base, "models").unwrap().as_str(), "https://provider.test/v1/models");
        }
        assert_eq!(
            endpoint("https://provider.test/gateway/v1/chat/completions/?api-version=1", "chat/completions").unwrap().as_str(),
            "https://provider.test/gateway/v1/chat/completions?api-version=1"
        );
        assert!(endpoint("https://user:secret@provider.test/v1", "models").is_err());
    }

    #[test]
    fn generates_using_the_selected_model_and_round_trips_the_portrait() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}/v1/chat/completions/", listener.local_addr().unwrap());
        let server = thread::spawn(move || {
            let (mut socket, _) = listener.accept().unwrap();
            socket.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
            let mut reader = BufReader::new(&socket);
            let mut request = String::new();
            reader.read_line(&mut request).unwrap();
            assert_eq!(request.trim_end(), "POST /v1/chat/completions HTTP/1.1");
            let headers: Vec<String> = (&mut reader).lines().map(Result::unwrap)
                .take_while(|line| !line.is_empty()).collect();
            let length = headers.iter().find_map(|header| {
                let (name, value) = header.split_once(':')?;
                name.eq_ignore_ascii_case("content-length").then(|| value.trim().parse::<usize>().unwrap())
            }).unwrap();
            let mut body = vec![0; length];
            reader.read_exact(&mut body).unwrap();
            let body: Value = serde_json::from_slice(&body).unwrap();
            assert_eq!(body["model"], "cat-vision-b");
            assert!(headers.iter().any(|line| line.eq_ignore_ascii_case("authorization: Bearer mock-key")));
            assert_eq!(body["messages"][1]["content"][1]["image_url"]["url"], "data:image/jpeg;base64,fixture");
            let content = json!({
                "fur": "#eadfd5", "point": "#776e75", "faceMask": "#786e76",
                "ears": "#6d636c", "iris": "#67c9ef", "blaze": true, "muzzle": "#fffcf8",
                "chest": "#fffcf8", "faceMarkings": [{"kind":"patch","color":"#a65a42","points":[[0.05,0.3],[0.19,0.4],[0.06,0.62]]}]
            });
            let response = json!({"choices":[{"message":{"content":content.to_string()}}]}).to_string();
            write!(socket, "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{response}", response.len()).unwrap();
        });
        let initial = Settings::default();
        let mut settings = initial.merged_with(&json!({
            "aiBaseUrl": base, "aiModel": "cat-vision-b", "aiKey": "mock-key"
        })).unwrap();
        let cat = generate_cat(&settings, "data:image/jpeg;base64,fixture", "Ragdoll", Some("mock-key")).unwrap();
        server.join().unwrap();
        assert_eq!(cat.face_mask.as_deref(), Some("#786e76"));
        assert_eq!(cat.chest.as_deref(), Some("#fffcf8"));
        assert_eq!(cat.face_markings.as_ref().unwrap().len(), 1);
        settings.breed = cat.id.clone();
        settings.custom_cats.push(cat);
        let path = std::env::current_exe()
            .unwrap()
            .with_file_name(format!("catz-test-{}.json", now_id()));
        crate::settings::save(&path, &settings, None).unwrap();
        let loaded = crate::settings::load(&path).settings;
        let bytes = std::fs::read_to_string(&path).unwrap();
        std::fs::remove_file(path).unwrap();
        assert!(!bytes.contains("mock-key"));
        assert_eq!(loaded, settings);
    }

    #[test]
    fn profile_accepts_legacy_keys_and_ignores_invalid_geometry() {
        let profile = json!({
            "face_mask": " #756D72 ",
            "iris": "#66c8f5",
            "muzzle": "#fffdfa",
            "ears": "invalid",
            "blaze": true,
            "face_markings": [
                {"kind":"patch", "color":"#AC6152", "points":[[-0.2,0.3],[0.2,0.3],[0.1,1.4]]},
                {"kind":"mask", "color":"red", "points":[[0,0],[1,0],[0,1]]},
                {"kind":"blaze", "color":"#fffdfa", "points":vec![[0,0]; 25]},
                {"kind":"muzzle", "color":"#fffdfa", "points":[[0,0],[0.5,0.5],[1,1]]}
            ]
        });
        let cat = parse_profile(&profile.to_string(), &"猫".repeat(50)).unwrap();
        assert_eq!(cat.name.chars().count(), 40);
        assert_eq!(cat.fur, CustomCat::default().fur);
        assert_eq!(cat.face_mask.as_deref(), Some("#756d72"));
        assert_eq!(cat.iris, "#66c8f5");
        assert!(cat.ears.is_none());
        assert!(cat.blaze);
        let markings = cat.face_markings.as_ref().unwrap();
        assert_eq!(markings.len(), 1);
        assert_eq!(markings[0].points, [[0.0, 0.3], [0.2, 0.3], [0.1, 1.0]]);
        assert_eq!(markings[0].color, "#ac6152");

        let saved = serde_json::to_value(&cat).unwrap();
        assert_eq!(saved["faceMarkings"][0]["kind"], "patch");
        assert_eq!(serde_json::from_value::<CustomCat>(saved).unwrap(), cat);
        let old: CustomCat = serde_json::from_value(json!({"id": "custom-old","fur": "#eeeeee"})).unwrap();
        assert_eq!(old.fur, "#eeeeee");
        assert!(old.face_markings.is_none());
        assert_eq!(parse_profile(r##"{"point":"#776e75"}"##, "").unwrap().face_markings, Some(vec![]));
    }
}

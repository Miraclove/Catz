use serde_json::{json, Value};

use crate::ai_providers::{self, canonical_base, client, send_json, Connection};
use crate::settings::{
    now_id, parse_back_markings, parse_face_markings, valid_color, CustomCat, Settings,
    DEFAULT_AI_BASE_URL,
};

const KEYRING_SERVICE: &str = "com.miraclove.catz";
const LEGACY_KEY_ACCOUNT: &str = "llm-api-key";
const KEYCHAIN_ERROR: &str = "Could not access the API key in the OS keychain.";
const MAX_PROFILE_RESPONSE_BYTES: u64 = 256 * 1024;

fn entry(account: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new(KEYRING_SERVICE, account).map_err(|_| KEYCHAIN_ERROR.into())
}

fn stored_password(entry: &keyring::Entry) -> Result<Option<String>, String> {
    match entry.get_password() {
        Ok(key) => Ok((!key.trim().is_empty()).then_some(key)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err(KEYCHAIN_ERROR.into()),
    }
}

pub fn key_configured(connection: &Connection) -> bool {
    entry(&connection.key_account())
        .and_then(|entry| stored_password(&entry))
        .is_ok_and(|key| key.is_some())
}

pub fn save_key(connection: &Connection, key: &str) -> Result<(), String> {
    let key = key.trim();
    if key.is_empty() {
        return Err("The API key is empty.".into());
    }
    entry(&connection.key_account())?
        .set_password(key)
        .map_err(|_| KEYCHAIN_ERROR.into())
}

fn forget(entry: &keyring::Entry) -> Result<(), String> {
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err(KEYCHAIN_ERROR.into()),
    }
}

pub fn clear_key(connection: &Connection, settings: &Settings) -> Result<(), String> {
    if connection.provider.id == "openai" && legacy_openai_route(settings) {
        let legacy = entry(LEGACY_KEY_ACCOUNT)?;
        if stored_password(&legacy)?.is_some_and(|key| known_legacy_openai_key(&key)) {
            forget(&legacy)?;
        }
    }
    forget(&entry(&connection.key_account())?)
}

fn legacy_openai_route(settings: &Settings) -> bool {
    settings.ai_provider.is_empty()
        && canonical_base(&settings.ai_base_url).is_ok_and(|base| base.as_str() == DEFAULT_AI_BASE_URL)
}

fn known_legacy_openai_key(key: &str) -> bool {
    // Older keys shared one account, even after the URL changed. A generic "sk-" prefix
    // provides no evidence that the saved credential is an OpenAI key.
    key.starts_with("sk-proj-") || key.starts_with("sk-svcacct-")
}

pub fn migrate_legacy_openai_key(settings: &Settings) {
    if !legacy_openai_route(settings) {
        return;
    }
    let Ok(connection) = Connection::resolve(settings, None, None) else { return };
    let Ok(scoped) = entry(&connection.key_account()) else { return };
    if !matches!(stored_password(&scoped), Ok(None)) {
        return;
    }
    let Ok(legacy) = entry(LEGACY_KEY_ACCOUNT) else { return };
    let Ok(Some(key)) = stored_password(&legacy) else { return };
    if known_legacy_openai_key(&key) && scoped.set_password(&key).is_ok() {
        let _ = forget(&legacy);
    }
}

const PORTRAIT_PROMPT: &str = r##"Analyze the individual cat in the supplied photos for a small flat-color desktop portrait. Return one JSON object with no prose or Markdown. Base the profile on the visible coat of this individual, not breed expectations. Inspect the body coat, each ear, eye color, tail and leg points, paw tips or socks, and the chest bib. Examine the mask outline around each eye, cheek and forehead, the width and path of any blaze, the muzzle and chin color, and left-right differences. Preserve any visible light blaze, muzzle or bib on a colorpoint cat.

Return these fields:
- name: display name
- fur, edge, iris, whisker: hex colors as #rrggbb for body fur, outline, eyes and whiskers
- point, legs, ears, faceMask, muzzle, chest, paws: #rrggbb or null for the tail point, leg fur, ear fur, face mask, muzzle/chin, chest bib and paw tips. Use a separate legs color if legs differ from the tail point, including the body fur color if the legs have no distinct point.
- blaze, tabby: booleans for a light forehead-to-muzzle stripe and visible tabby stripes
- faceMarkings: optional list of up to 8 objects {"kind":"mask"|"patch"|"blaze"|"muzzle","color":"#rrggbb","points":[[x,y],...]}, from 3 to 24 vertices in order per polygon
- backMarkings: optional list of up to 8 objects {"color":"#rrggbb","points":[[u,v],...]}, from 3 to 24 vertices in order per polygon
- confidence: 0 to 1

For faceMarkings, imagine the cat looking straight at you. x=0 is the cheek on the viewer's left, x=1 is the cheek on the viewer's right. y=0 is the forehead between the ears, y=1 is the chin. Eye centers are near (0.28,0.45) and (0.72,0.45), the nose near (0.50,0.65). Trace the visible mask and blaze around the face, excluding ears and chest. Use separate patches to preserve asymmetry. Omit uncertain polygons and keep the color and blaze fields for features you can identify.

For backMarkings, imagine looking at the back from behind the cat. u=0 is the viewer's left and u=1 is the viewer's right. v=0 is the shoulder line and v=1 is the base of the tail. Trace only distinct markings on the visible back from shoulders to tail base. Exclude the head, chest, legs and tail. Use fur as the base color and leave it out of the polygon list. Preserve the side of asymmetrical markings and leave obscured areas unmarked. If a supplied photo does not clearly show a back marking, omit it. Return no backMarkings or an empty list when the back is not visible."##;

fn request_key(connection: &Connection, entered: Option<&str>) -> Result<Option<String>, String> {
    if let Some(key) = entered.map(str::trim).filter(|key| !key.is_empty()) {
        return Ok(Some(key.to_owned()));
    }
    let key = entry(&connection.key_account()).and_then(|entry| stored_password(&entry));
    let key = if connection.provider.requires_key { key? } else { key.unwrap_or(None) };
    if key.is_none() && connection.provider.requires_key {
        return Err("Enter an API key or save one in the OS keychain.".into());
    }
    Ok(key)
}

pub fn list_models(connection: &Connection, entered_key: Option<&str>) -> Result<Vec<String>, String> {
    let key = request_key(connection, entered_key)?;
    ai_providers::list_models(connection, key.as_deref())
}

struct Photo<'a> {
    url: &'a str,
    media_type: &'a str,
    data: &'a str,
}

impl<'a> Photo<'a> {
    fn parse(url: &'a str) -> Result<Self, String> {
        if url.len() > 8 * 1024 * 1024 {
            return Err("The photo is too large. Choose an image under 8 MB.".into());
        }
        let (header, data) = url.split_once(',').ok_or("The selected file is not a base64 image.")?;
        let media_type = header.strip_prefix("data:").and_then(|header| header.strip_suffix(";base64"))
            .filter(|media_type| media_type.starts_with("image/"))
            .ok_or("The selected file is not a base64 image.")?;
        if data.is_empty() {
            return Err("The selected image is empty.".into());
        }
        Ok(Self { url, media_type, data })
    }

    fn content_part(&self, anthropic: bool) -> Value {
        if anthropic {
            json!({"type": "image", "source": {
                "type": "base64", "media_type": self.media_type, "data": self.data
            }})
        } else {
            json!({"type": "image_url", "image_url": {"url": self.url}})
        }
    }
}

pub fn generate_cat(
    connection: &Connection,
    image_data_url: &str,
    back_image_data_url: Option<&str>,
    name: &str,
    model: &str,
    entered_key: Option<&str>,
) -> Result<CustomCat, String> {
    let photo = Photo::parse(image_data_url)?;
    let back_photo = back_image_data_url.map(Photo::parse).transpose()?;
    let model = model.trim();
    if model.is_empty() {
        return Err("Select or enter a model first.".into());
    }
    let key = request_key(connection, entered_key)?;
    let anthropic = connection.provider.id == "anthropic";
    let photo_context = if back_photo.is_some() {
        "The first image is the main portrait reference. The second image shows the same cat's back. Use both images to verify visible features and the second image for rear markings."
    } else {
        "The supplied image is the main portrait reference. Use it for back markings only if the back is clearly visible."
    };
    let display_name: String = name.trim().chars().take(40).collect();
    let display_name = if display_name.is_empty() { "a new cat" } else { &display_name };
    let user_text = format!(
        "Create a Catz profile. {photo_context} Requested display name: {display_name}."
    );

    let mut parts = vec![json!({"type": "text", "text": user_text}), photo.content_part(anthropic)];
    if let Some(photo) = back_photo {
        parts.push(photo.content_part(anthropic));
    }
    let user_message = json!({"role": "user", "content": parts});
    let (route, body) = if anthropic {
        ("messages", json!({
            "model": model, "max_tokens": 8192, "system": PORTRAIT_PROMPT,
            "messages": [user_message],
        }))
    } else {
        let role = if connection.provider.id == "openai"
            && ["gpt-5", "gpt-6", "o1", "o3", "o4"].into_iter().any(|prefix| model.starts_with(prefix))
        {
            "developer"
        } else {
            "system"
        };
        ("chat/completions", json!({
            "model": model,
            "messages": [{"role": role, "content": PORTRAIT_PROMPT}, user_message],
        }))
    };
    let request = client(90)?.post(connection.endpoint(route)).json(&body);
    let value = send_json(connection.authorize(request, key.as_deref())?, "cat generation", MAX_PROFILE_RESPONSE_BYTES)?;
    let content = if anthropic { value.get("content") } else { value.pointer("/choices/0/message/content") };
    let content = content.and_then(profile_text).ok_or("The provider response did not contain profile text.")?;
    parse_profile(&content, name)
}

fn profile_text(content: &Value) -> Option<String> {
    if let Some(text) = content.as_str() {
        return Some(text.to_owned());
    }
    let text = content.as_array()?.iter()
        .filter_map(|part| part.get("text").and_then(Value::as_str))
        .collect::<String>();
    (!text.is_empty()).then_some(text)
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
        legs: color("legs"),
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
        back_markings: profile
            .get("backMarkings")
            .or_else(|| profile.get("back_markings"))
            .map(parse_back_markings)
            .filter(|markings| !markings.is_empty()),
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
    use std::io::{BufRead, BufReader, Read, Write};
    use std::net::TcpListener;
    use std::thread;
    use std::time::Duration;

    fn mock_provider(
        responses: Vec<Value>,
    ) -> (String, thread::JoinHandle<Vec<(String, Vec<String>, Value)>>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}/v1", listener.local_addr().unwrap());
        let server = thread::spawn(move || {
            responses.into_iter().map(|response| {
                let (mut socket, _) = listener.accept().unwrap();
                socket.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
                let mut reader = BufReader::new(&socket);
                let mut request = String::new();
                reader.read_line(&mut request).unwrap();
                let headers: Vec<String> = (&mut reader).lines().map(Result::unwrap)
                    .take_while(|line| !line.is_empty()).collect();
                let length = headers.iter().find_map(|header| {
                    let (name, value) = header.split_once(':')?;
                    name.eq_ignore_ascii_case("content-length").then(|| value.trim().parse::<usize>().unwrap())
                }).unwrap_or_default();
                let mut bytes = vec![0; length];
                reader.read_exact(&mut bytes).unwrap();
                let body = if bytes.is_empty() { Value::Null } else { serde_json::from_slice(&bytes).unwrap() };
                let response = response.to_string();
                write!(socket, "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{response}", response.len()).unwrap();
                (request.trim_end().to_owned(), headers, body)
            }).collect()
        });
        (base, server)
    }

    fn has_header(headers: &[String], expected: &str) -> bool {
        headers.iter().any(|header| header.eq_ignore_ascii_case(expected))
    }

    #[test]
    fn model_listing_normalizes_completion_url_and_uses_entered_key() {
        let (base, server) = mock_provider(vec![json!({"data": [
            {"id":"vision-b", "supports_vision": true}, {"id":"vision-a", "input_modalities": ["image"]},
            {"id":"vision-c", "modalities": {"input": ["text", "image"]}}, {"id":"vision-b", "supports_vision": true},
            {"id":"text"}, {"id":"unknown"}, {"id":" "},
            {"id":"unverified-vision"},
            {"id":"declared", "capabilities": {"vision": true}},
            {"id":"vision-disabled", "input_modalities": ["text"]}
        ]})]);
        let base = format!("{base}/chat/completions/");
        let connection = Connection::resolve(&Settings::default(), None, Some(&base)).unwrap();
        let models = list_models(&connection, Some(" mock-key ")).unwrap();
        let [(request, headers, _)] = server.join().unwrap().try_into().unwrap();
        assert_eq!(request, "GET /v1/models HTTP/1.1");
        assert!(has_header(&headers, "authorization: Bearer mock-key"));
        assert_eq!(models, ["declared", "vision-a", "vision-b", "vision-c"]);
    }

    #[test]
    fn legacy_openai_migration_requires_the_original_route_and_a_recognizable_key() {
        assert!(legacy_openai_route(&Settings::default()));
        let previous_gateway = Settings::default().merged_with(&json!({
            "aiBaseUrl": "https://example.test/v1", "aiModel": "existing-id"
        })).unwrap();
        assert!(!legacy_openai_route(&previous_gateway));
        let explicit_openai = previous_gateway.merged_with(&json!({
            "aiProvider": "openai", "aiBaseUrl": DEFAULT_AI_BASE_URL
        })).unwrap();
        assert!(!legacy_openai_route(&explicit_openai));
        assert!(known_legacy_openai_key("sk-proj-fixture"));
        assert!(known_legacy_openai_key("sk-svcacct-fixture"));
        assert!(!known_legacy_openai_key("sk-ambiguous"));
    }

    #[test]
    fn generates_using_the_selected_model_and_round_trips_the_portrait() {
        let content = json!({
            "fur": "#eadfd5", "point": "#776e75", "legs": "#987654", "faceMask": "#786e76",
            "ears": "#6d636c", "iris": "#67c9ef", "blaze": true, "muzzle": "#fffcf8", "paws": "#edecec",
            "chest": "#fffcf8", "faceMarkings": [{"kind":"patch","color":"#a65a42","points":[[0.05,0.3],[0.19,0.4],[0.06,0.62]]}],
            "backMarkings": [{"color":"#ad7b7a","points":[[0.24,0.25],[0.65,0.42],[0.37,0.87]]}]
        });
        let (base, server) = mock_provider(vec![json!({"choices":[{"message":{"content":content.to_string()}}]})]);
        let mut settings = Settings::default().merged_with(&json!({
            "aiProvider": "custom", "aiBaseUrl": base, "aiModel": "old-model", "aiKey": "mock-key"
        })).unwrap();
        let connection = Connection::resolve(&settings, Some("custom"), None).unwrap();
        let cat = generate_cat(&connection, "data:image/jpeg;base64,fixture", Some("data:image/png;base64,backfixture"),
            "Ragdoll", "cat-vision-b", Some("mock-key")).unwrap();
        let [(request, headers, body)] = server.join().unwrap().try_into().unwrap();
        assert_eq!(request, "POST /v1/chat/completions HTTP/1.1");
        assert!(has_header(&headers, "authorization: Bearer mock-key"));
        assert_eq!(body["model"], "cat-vision-b");
        assert_eq!(body["messages"][1]["content"][1]["image_url"]["url"], "data:image/jpeg;base64,fixture");
        assert_eq!(body["messages"][1]["content"][2]["image_url"]["url"], "data:image/png;base64,backfixture");
        assert!(body["messages"][1]["content"][0]["text"].as_str().unwrap().contains("second image"));
        assert!(body["messages"][0]["content"].as_str().unwrap().contains("base of the tail"));
        assert_eq!(cat.face_mask.as_deref(), Some("#786e76"));
        assert_eq!(cat.chest.as_deref(), Some("#fffcf8"));
        assert_eq!(cat.paws.as_deref(), Some("#edecec"));
        assert_eq!(cat.legs.as_deref(), Some("#987654"));
        assert_eq!(cat.face_markings.as_ref().unwrap().len(), 1);
        assert_eq!(cat.back_markings.as_ref().unwrap()[0].color, "#ad7b7a");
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
    fn anthropic_lists_and_generates_with_native_routes_and_headers() {
        let (base, server) = mock_provider(vec![
            json!({"data": [
                {"id":"claude-sonnet-4-6", "capabilities":{"image_input":{"supported":true}}},
                {"id":"text-model", "capabilities":{"image_input":{"supported":false}}}
            ]}),
            json!({"content": [{"type":"thinking","thinking":"hidden"}, {"type":"text","text": "{\"fur\":\"#bbbbbb\"}"}]}),
        ]);
        let connection = Connection {
            provider: ai_providers::PROVIDERS.iter().find(|provider| provider.id == "anthropic").unwrap(),
            base: canonical_base(&base).unwrap(),
        };
        let models = list_models(&connection, Some("fixture-key")).unwrap();
        assert_eq!(models, ["claude-sonnet-4-6"]);
        let cat = generate_cat(&connection, "data:image/png;base64,front", None,
            "", &models[0], Some("fixture-key")).unwrap();
        assert_eq!(cat.fur, "#bbbbbb");
        assert!(cat.back_markings.is_none());
        let [(get, get_headers, _), (post, post_headers, body)] = server.join().unwrap().try_into().unwrap();
        assert_eq!(get, "GET /v1/models?limit=1000 HTTP/1.1");
        assert_eq!(post, "POST /v1/messages HTTP/1.1");
        for headers in [&get_headers, &post_headers] {
            assert!(has_header(headers, "x-api-key: fixture-key"));
            assert!(has_header(headers, "anthropic-version: 2023-06-01"));
            assert!(!headers.iter().any(|header| header.starts_with("authorization:")));
        }
        assert_eq!(body["max_tokens"], 8192);
        assert_eq!(body["messages"][0]["content"][1], json!({
            "type":"image", "source":{"type":"base64", "media_type":"image/png","data":"front"}
        }));
        assert_eq!(body["messages"][0]["content"].as_array().unwrap().len(), 2);
    }

    #[test]
    fn profile_accepts_legacy_keys_and_ignores_invalid_geometry() {
        let profile = json!({
            "face_mask": " #756D72 ",
            "iris": "#66c8f5",
            "muzzle": "#fffdfa",
            "ears": "invalid",
            "legs": " #7D6D72 ",
            "blaze": true,
            "face_markings": [
                {"kind":"patch", "color":"#AC6152", "points":[[-0.2,0.3],[0.2,0.3],[0.1,1.4]]},
                {"kind":"mask", "color":"red", "points":[[0,0],[1,0],[0,1]]},
                {"kind":"blaze", "color":"#fffdfa", "points":vec![[0,0]; 25]},
                {"kind":"muzzle", "color":"#fffdfa", "points":[[0,0],[0.5,0.5],[1,1]]}
            ],
            "back_markings": [
                {"color":"#A123AB", "points":[[-1,0],[0.6,0.2],[0.1,1.2]]},
                {"color":"blue", "points":[[0,0],[1,0],[0,1]]},
                {"color":"#111111", "points":[[0,0],[1,1,0],[1,0]]},
                {"color":"#111111", "points":[[0,0],[0.5,0.5],[1,1]]},
                {"color":"#111111", "points": vec![[0,0]; 25]}
            ],
        });
        let cat = parse_profile(&profile.to_string(), &"猫".repeat(50)).unwrap();
        assert_eq!(cat.name.chars().count(), 40);
        assert_eq!(cat.fur, CustomCat::default().fur);
        assert_eq!(cat.face_mask.as_deref(), Some("#756d72"));
        assert_eq!(cat.iris, "#66c8f5");
        assert_eq!(cat.legs.as_deref(), Some("#7d6d72"));
        assert!(cat.ears.is_none());
        assert!(cat.blaze);
        let markings = cat.face_markings.as_ref().unwrap();
        assert_eq!(markings.len(), 1);
        assert_eq!(markings[0].points, [[0.0, 0.3], [0.2, 0.3], [0.1, 1.0]]);
        assert_eq!(markings[0].color, "#ac6152");
        let markings = cat.back_markings.as_ref().unwrap();
        assert_eq!(markings.len(), 1);
        assert_eq!(markings[0].points, [[0.0, 0.0], [0.6, 0.2], [0.1, 1.0]]);
        assert_eq!(markings[0].color, "#a123ab");

        let saved = serde_json::to_value(&cat).unwrap();
        assert_eq!(saved["faceMarkings"][0]["kind"], "patch");
        assert_eq!(serde_json::from_value::<CustomCat>(saved).unwrap(), cat);
        let old: CustomCat = serde_json::from_value(json!({"id": "custom-old","fur": "#eeeeee"})).unwrap();
        assert_eq!(old.fur, "#eeeeee");
        assert!(old.face_markings.is_none());
        assert!(old.back_markings.is_none());
        assert!(old.legs.is_none());
        assert_eq!(parse_profile(r##"{"point":"#776e75"}"##, "").unwrap().face_markings, Some(vec![]));
    }
}

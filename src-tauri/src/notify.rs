use std::io::Read;
use std::path::PathBuf;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuntimeInfo {
    pub port: u16,
    pub token: String,
    pub pid: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NotifyInfo {
    pub port: u16,
    pub runtime_file: String,
}

pub fn runtime_path() -> PathBuf {
    dirs::data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("com.miraclove.catz")
        .join("runtime.json")
}

pub fn read_runtime() -> Result<RuntimeInfo, String> {
    let path = runtime_path();
    let text = std::fs::read_to_string(&path)
        .map_err(|error| format!("Catz is not running ({}): {error}", path.display()))?;
    serde_json::from_str(&text).map_err(|error| format!("Invalid Catz runtime file: {error}"))
}

pub fn start(app: AppHandle) -> Result<NotifyInfo, String> {
    let server = tiny_http::Server::http("127.0.0.1:0")
        .map_err(|error| format!("Could not start local Catz API: {error}"))?;
    #[allow(unreachable_patterns)]
    let port = match server.server_addr() {
        tiny_http::ListenAddr::IP(address) => address.port(),
        _ => return Err("Local Catz API did not get a TCP port.".into()),
    };
    let token: String = format!("{:016x}{:016x}", rand::random::<u64>(), rand::random::<u64>());
    let runtime = RuntimeInfo {
        port,
        token: token.clone(),
        pid: std::process::id(),
    };

    let path = runtime_path();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let text = serde_json::to_vec_pretty(&runtime).map_err(|error| error.to_string())?;
    std::fs::write(&path, text).map_err(|error| error.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
    }

    let info = NotifyInfo {
        port,
        runtime_file: path.display().to_string(),
    };
    let server_token = token.clone();
    std::thread::Builder::new()
        .name("catz-local-api".into())
        .spawn(move || {
            for mut request in server.incoming_requests() {
                let authorized = request.headers().iter().any(|header| {
                    header.field.equiv("x-catz-token") && header.value.as_str() == server_token
                });
                let url = request.url().to_string();
                let method = request.method().clone();
                let mut body = String::new();
                let _ = request.as_reader().take(2 * 1024 * 1024).read_to_string(&mut body);

                if method == tiny_http::Method::Get && url == "/health" {
                    respond(request, 200, json!({"ok": true, "app": "Catz"}));
                    continue;
                }
                if !authorized {
                    respond(request, 401, json!({"ok": false, "error": "missing or invalid token"}));
                    continue;
                }

                match (method, url.as_str()) {
                    (tiny_http::Method::Post, "/notify") => {
                        let payload: Value = serde_json::from_str(&body).unwrap_or_else(|_| json!({}));
                        let source = payload
                            .get("source")
                            .and_then(Value::as_str)
                            .unwrap_or("Agent")
                            .chars()
                            .take(40)
                            .collect::<String>();
                        let message = payload
                            .get("message")
                            .and_then(Value::as_str)
                            .unwrap_or("Task finished")
                            .chars()
                            .take(280)
                            .collect::<String>();
                        let status = payload
                            .get("status")
                            .and_then(Value::as_str)
                            .unwrap_or("done")
                            .chars()
                            .take(20)
                            .collect::<String>();
                        let task_id = payload
                            .get("taskId")
                            .and_then(Value::as_str)
                            .unwrap_or("")
                            .chars()
                            .take(80)
                            .collect::<String>();
                        let codex = source.eq_ignore_ascii_case("Codex");
                        let session_id = payload.get("sessionId").and_then(Value::as_str)
                            .filter(|id| codex && crate::codex_session::valid_id(id));
                        let event = json!({
                            "source": source,
                            "message": message,
                            "status": status,
                            "taskId": task_id,
                            "sessionId": session_id,
                            "sessionTitle": session_id.and_then(crate::codex_session::title),
                            "viewport": if codex {
                                app.get_webview_window("main").as_ref().and_then(crate::desktop::pet_viewport)
                            } else {
                                None
                            },
                            "at": crate::input::now_ms(),
                        });
                        let _ = app.emit_to("main", "pet-notification", event.clone());
                        respond(request, 200, json!({"ok": true, "notification": event}));
                    }
                    (tiny_http::Method::Post, "/react") => {
                        let payload: Value = serde_json::from_str(&body).unwrap_or_else(|_| json!({}));
                        let reaction = payload
                            .get("reaction")
                            .and_then(Value::as_str)
                            .unwrap_or("happy")
                            .chars()
                            .take(30)
                            .collect::<String>();
                        let event = json!({"reaction": reaction, "at": crate::input::now_ms()});
                        let _ = app.emit_to("main", "pet-reaction", event.clone());
                        respond(request, 200, json!({"ok": true, "reaction": event}));
                    }
                    (tiny_http::Method::Get, "/status") => {
                        let runtime = app.try_state::<crate::runtime::Runtime>();
                        let status = runtime
                            .map(|runtime| json!(runtime.status()))
                            .unwrap_or_else(|| json!({"connected": false}));
                        respond(
                            request,
                            200,
                            json!({"ok": true, "app": "Catz", "status": status}),
                        );
                    }
                    _ => respond(request, 404, json!({"ok": false, "error": "not found"})),
                }
            }
        })
        .map_err(|error| error.to_string())?;

    Ok(info)
}

fn respond(request: tiny_http::Request, status: u16, body: Value) {
    let text = body.to_string();
    let response = tiny_http::Response::from_string(text)
        .with_status_code(status)
        .with_header(
            tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..])
                .expect("static header"),
        )
        .with_header(
            tiny_http::Header::from_bytes(&b"Cache-Control"[..], &b"no-store"[..])
                .expect("static header"),
        );
    let _ = request.respond(response);
}

pub fn notify_sync(source: &str, message: &str, status: &str, task_id: &str, session_id: Option<&str>) -> Result<(), String> {
    let runtime = read_runtime()?;
    let url = format!("http://127.0.0.1:{}/notify", runtime.port);
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(5))
        .build()
        .map_err(|error| error.to_string())?;
    let response = client
        .post(url)
        .header("X-Catz-Token", runtime.token)
        .json(&json!({"source": source, "message": message, "status": status, "taskId": task_id, "sessionId": session_id}))
        .send()
        .map_err(|error| format!("Catz is not reachable: {error}"))?;
    response
        .error_for_status()
        .map(|_| ())
        .map_err(|error| error.to_string())
}

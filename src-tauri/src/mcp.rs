use std::io::{BufRead, BufReader, Write};
use std::process::{Command, Stdio};
use std::time::Duration;

use serde_json::{json, Value};

use crate::notify;
use crate::settings::McpServerConfig;

pub fn call_watch_tool(server: &McpServerConfig) -> Result<String, String> {
    let tool = server
        .watch_tool
        .as_deref()
        .ok_or_else(|| "No watch tool configured.".to_string())?;
    let mut command = Command::new(&server.command);
    command
        .args(&server.args)
        .envs(&server.env)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    let mut child = command
        .spawn()
        .map_err(|error| format!("Could not start MCP server: {error}"))?;
    let mut stdin = child
        .stdin
        .take()
        .ok_or_else(|| "MCP server stdin is unavailable.".to_string())?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "MCP server stdout is unavailable.".to_string())?;
    let mut reader = BufReader::new(stdout);

    let initialize = json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": {"name": "catz", "version": env!("CARGO_PKG_VERSION")}
        }
    });
    writeln!(stdin, "{initialize}").map_err(|error| error.to_string())?;
    stdin.flush().map_err(|error| error.to_string())?;
    let mut initialized = false;
    for _ in 0..20 {
        let mut line = String::new();
        if reader.read_line(&mut line).map_err(|error| error.to_string())? == 0 {
            break;
        }
        if let Ok(value) = serde_json::from_str::<Value>(line.trim()) {
            if value.get("id") == Some(&json!(1)) {
                initialized = value.get("error").is_none();
                break;
            }
        }
    }
    if !initialized {
        let _ = child.kill();
        return Err("MCP server did not answer initialize.".into());
    }
    let _ = writeln!(
        stdin,
        "{}",
        json!({"jsonrpc": "2.0", "method": "notifications/initialized"})
    );
    let _ = stdin.flush();
    let call = json!({
        "jsonrpc": "2.0",
        "id": 2,
        "method": "tools/call",
        "params": {"name": tool, "arguments": server.watch_args}
    });
    writeln!(stdin, "{call}").map_err(|error| error.to_string())?;
    stdin.flush().map_err(|error| error.to_string())?;
    let mut result = None;
    for _ in 0..60 {
        let mut line = String::new();
        if reader.read_line(&mut line).map_err(|error| error.to_string())? == 0 {
            break;
        }
        if let Ok(value) = serde_json::from_str::<Value>(line.trim()) {
            if value.get("id") == Some(&json!(2)) {
                result = Some(value);
                break;
            }
        }
    }
    let _ = child.kill();
    let _ = child.wait();
    let result = result.ok_or_else(|| "MCP tool did not return a result.".to_string())?;
    if let Some(error) = result.get("error") {
        return Err(format!("MCP tool failed: {error}"));
    }
    let compact = result
        .get("result")
        .cloned()
        .unwrap_or_else(|| json!({"text": "changed"}));
    Ok(serde_json::to_string(&compact).unwrap_or_else(|_| "changed".into()))
}

pub fn test_server(
    command: &str,
    args: &[String],
    env: &std::collections::HashMap<String, String>,
) -> Result<Value, String> {
    if command.trim().is_empty() {
        return Err("MCP command is empty.".into());
    }
    let mut child = Command::new(command);
    child
        .args(args)
        .envs(env)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        child.creation_flags(0x08000000);
    }
    let mut child = child
        .spawn()
        .map_err(|error| format!("Could not start MCP server: {error}"))?;
    let mut stdin = child
        .stdin
        .take()
        .ok_or_else(|| "MCP server stdin is unavailable.".to_string())?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "MCP server stdout is unavailable.".to_string())?;
    let mut reader = BufReader::new(stdout);

    let initialize = json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": {"name": "catz", "version": env!("CARGO_PKG_VERSION")}
        }
    });
    writeln!(stdin, "{initialize}").map_err(|error| error.to_string())?;
    stdin.flush().map_err(|error| error.to_string())?;

    let mut initialized = None;
    for _ in 0..20 {
        let mut line = String::new();
        if reader.read_line(&mut line).map_err(|error| error.to_string())? == 0 {
            break;
        }
        if let Ok(value) = serde_json::from_str::<Value>(line.trim()) {
            if value.get("id") == Some(&json!(1)) {
                if let Some(error) = value.get("error") {
                    let _ = child.kill();
                    return Err(format!("MCP initialize failed: {error}"));
                }
                initialized = value.get("result").cloned();
                break;
            }
        }
    }
    if initialized.is_none() {
        let _ = child.kill();
        return Err("MCP server did not answer initialize.".into());
    }

    let initialized_notice = json!({"jsonrpc": "2.0", "method": "notifications/initialized"});
    let _ = writeln!(stdin, "{initialized_notice}");
    let _ = stdin.flush();
    let list = json!({"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}});
    let _ = writeln!(stdin, "{list}");
    let _ = stdin.flush();

    let mut tools = Vec::new();
    for _ in 0..40 {
        let mut line = String::new();
        if reader.read_line(&mut line).map_err(|error| error.to_string())? == 0 {
            break;
        }
        if let Ok(value) = serde_json::from_str::<Value>(line.trim()) {
            if value.get("id") == Some(&json!(2)) {
                if let Some(items) = value.pointer("/result/tools").and_then(Value::as_array) {
                    tools = items
                        .iter()
                        .filter_map(|tool| {
                            Some(json!({
                                "name": tool.get("name")?.as_str()?,
                                "description": tool.get("description").and_then(Value::as_str).unwrap_or(""),
                            }))
                        })
                        .collect();
                }
                break;
            }
        }
    }

    let _ = child.kill();
    let _ = child.wait();
    Ok(json!({
        "ok": true,
        "serverInfo": initialized
            .as_ref()
            .and_then(|value| value.get("serverInfo"))
            .cloned()
            .unwrap_or_else(|| json!({})),
        "tools": tools,
    }))
}

pub fn run_notify(args: &[String]) {
    let message = if args.is_empty() {
        "Task finished".to_string()
    } else {
        args.join(" ")
    };
    match notify::notify_sync("Catz CLI", &message, "done", "", None) {
        Ok(()) => std::process::exit(0),
        Err(error) => {
            eprintln!("catz: {error}");
            std::process::exit(1);
        }
    }
}

pub fn run_stdio() {
    let stdin = std::io::stdin();
    let stdout = std::io::stdout();
    let mut writer = stdout.lock();
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let request: Value = match serde_json::from_str(line) {
            Ok(value) => value,
            Err(_) => continue,
        };
        let id = request.get("id").cloned();
        let method = request.get("method").and_then(Value::as_str).unwrap_or("");
        if id.is_none() && method.starts_with("notifications/") {
            continue;
        }
        let Some(id) = id else { continue };
        let response = match method {
            "initialize" => json!({
                "jsonrpc": "2.0",
                "id": id,
                "result": {
                    "protocolVersion": "2024-11-05",
                    "capabilities": {
                        "tools": {},
                        "resources": {}
                    },
                    "serverInfo": {"name": "catz", "version": env!("CARGO_PKG_VERSION")},
                    "instructions": "Catz shows desktop notifications. Call catz_notify when the user requests a notification or needs your attention. Completion notifications can be delivered automatically by the client. Call catz_react to make the cat react."
                }
            }),
            "ping" => json!({"jsonrpc": "2.0", "id": id, "result": {}}),
            "tools/list" => json!({
                "jsonrpc": "2.0",
                "id": id,
                "result": {"tools": tools()}
            }),
            "tools/call" => {
                let params = request.get("params").cloned().unwrap_or_else(|| json!({}));
                let name = params.get("name").and_then(Value::as_str).unwrap_or("");
                let arguments = params.get("arguments").cloned().unwrap_or_else(|| json!({}));
                match call_tool(name, &arguments) {
                    Ok(text) => json!({
                        "jsonrpc": "2.0",
                        "id": id,
                        "result": {"content": [{"type": "text", "text": text}], "isError": false}
                    }),
                    Err(error) => json!({
                        "jsonrpc": "2.0",
                        "id": id,
                        "result": {"content": [{"type": "text", "text": error}], "isError": true}
                    }),
                }
            }
            "resources/list" => json!({
                "jsonrpc": "2.0",
                "id": id,
                "result": {"resources": [
                    {"uri": "catz://status", "name": "Catz status", "description": "Current Catz runtime status", "mimeType": "application/json"}
                ]}
            }),
            "resources/read" => {
                let uri = request
                    .pointer("/params/uri")
                    .and_then(Value::as_str)
                    .unwrap_or("");
                if uri == "catz://status" {
                    match get_status() {
                        Ok(status) => json!({
                            "jsonrpc": "2.0",
                            "id": id,
                            "result": {"contents": [{"uri": uri, "mimeType": "application/json", "text": status.to_string()}]}
                        }),
                        Err(error) => json!({
                            "jsonrpc": "2.0",
                            "id": id,
                            "error": {"code": -32603, "message": error}
                        }),
                    }
                } else {
                    json!({
                        "jsonrpc": "2.0",
                        "id": id,
                        "error": {"code": -32602, "message": "Unknown resource"}
                    })
                }
            }
            _ => json!({
                "jsonrpc": "2.0",
                "id": id,
                "error": {"code": -32601, "message": "Method not found"}
            }),
        };
        let _ = writeln!(writer, "{response}");
        let _ = writer.flush();
    }
}

fn tools() -> Value {
    json!([
        {
            "name": "catz_notify",
            "description": "Show a notification on the Catz desktop pet for a task update or when the user requests one.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "source": {"type": "string", "description": "Agent or tool name, e.g. Claude Code or Codex."},
                    "message": {"type": "string", "description": "Short task result or status message."},
                    "status": {"type": "string", "enum": ["done", "failed", "attention", "running"], "description": "Task state."},
                    "taskId": {"type": "string", "description": "Optional task identifier."},
                    "sessionId": {"type": "string", "description": "Optional Codex session ID for showing the local chat title."},
                    "hook": {"type": "boolean", "description": "Return a JSON acknowledgment for a Codex lifecycle hook."}
                },
                "required": ["message"]
            }
        },
        {
            "name": "catz_react",
            "description": "Make the Catz cat perform a short reaction.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "reaction": {"type": "string", "enum": ["happy", "alert", "working", "celebrate"]}
                },
                "required": ["reaction"]
            }
        },
        {
            "name": "catz_status",
            "description": "Read the current Catz status, including listening state and privacy/pause state.",
            "inputSchema": {"type": "object", "properties": {}}
        }
    ])
}

fn call_tool(name: &str, arguments: &Value) -> Result<String, String> {
    match name {
        "catz_notify" => {
            let message = arguments
                .get("message")
                .and_then(Value::as_str)
                .unwrap_or("Task finished");
            let source = arguments
                .get("source")
                .and_then(Value::as_str)
                .unwrap_or("MCP agent");
            let status = arguments
                .get("status")
                .and_then(Value::as_str)
                .unwrap_or("done");
            let task_id = arguments
                .get("taskId")
                .and_then(Value::as_str)
                .unwrap_or("");
            notify::notify_sync(source, message, status, task_id, arguments["sessionId"].as_str())?;
            if arguments["hook"].as_bool() == Some(true) {
                Ok("{}".into())
            } else {
                Ok(format!("Catz notification sent: {message}"))
            }
        }
        "catz_react" => {
            let reaction = arguments
                .get("reaction")
                .and_then(Value::as_str)
                .unwrap_or("happy");
            post_local("/react", json!({"reaction": reaction}))?;
            Ok(format!("Catz reacted: {reaction}"))
        }
        "catz_status" => Ok(get_status()?.to_string()),
        _ => Err(format!("Unknown tool: {name}")),
    }
}

fn get_status() -> Result<Value, String> {
    let runtime = notify::read_runtime()?;
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(5))
        .build()
        .map_err(|error| error.to_string())?;
    client
        .get(format!("http://127.0.0.1:{}/status", runtime.port))
        .header("X-Catz-Token", runtime.token)
        .send()
        .map_err(|error| format!("Catz is not reachable: {error}"))?
        .json::<Value>()
        .map_err(|error| error.to_string())
}

fn post_local(path: &str, payload: Value) -> Result<(), String> {
    let runtime = notify::read_runtime()?;
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(5))
        .build()
        .map_err(|error| error.to_string())?;
    client
        .post(format!("http://127.0.0.1:{}{path}", runtime.port))
        .header("X-Catz-Token", runtime.token)
        .json(&payload)
        .send()
        .map_err(|error| format!("Catz is not reachable: {error}"))?
        .error_for_status()
        .map(|_| ())
        .map_err(|error| error.to_string())
}


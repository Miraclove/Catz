# Connecting AI agents to Catz

Catz has two sides of the MCP story:

1. **Catz as an MCP server** — Claude Desktop, Claude Code, Codex, Antigravity, or any MCP client can call `catz_notify`.
2. **Catz as an MCP client** — Catz can connect to another agent's stdio MCP server, discover its tools, and watch one tool for changes.

The simplest reliable notification path is the **command hook** (`catz --notify "..."`). It does not depend on the agent remembering to call a tool.

## Find the Catz executable

Open **Settings → Connect** and choose the client you use. Quit and reopen Claude Desktop after adding Catz. For Codex or Claude Code, open a new session after setup. To set up a connection manually, copy the setup prompt and paste it into the agent.

For other applications, expand **Custom** and copy the configuration. It contains the path to the running Catz executable and its `--mcp` argument.

Typical paths:

```text
Windows: C:\Users\<you>\AppData\Local\Catz\catz.exe
macOS:   /Applications/Catz.app/Contents/MacOS/catz
```

## Claude Code

### MCP server

Add this to the project `.mcp.json` or the user-level Claude MCP configuration:

```json
{
  "mcpServers": {
    "catz": {
      "command": "C:\\Users\\<you>\\AppData\\Local\\Catz\\catz.exe",
      "args": ["--mcp"]
    }
  }
}
```

### Stop hook (recommended for completion notices)

In Claude Code settings, add a `Stop` hook:

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "\"C:\\Users\\<you>\\AppData\\Local\\Catz\\catz.exe\" --notify \"Claude Code finished\""
          }
        ]
      }
    ]
  }
}
```

The hook runs when Claude finishes a turn. Catz shows a notification card and keeps the result in the pet window for a few seconds.

## Codex

In Catz, open **Settings → Connect** and select **Connect** next to Codex. Catz sends a test notification and configures the completion hook. To enable automatic notifications, review and approve the Catz hook in **Codex Settings → Hooks** or use `/hooks` in the CLI.

The completion bubble shows the matching chat title when Codex has indexed it locally. To add titles to a previously configured Catz hook, select **Connect** again and review the updated hook.

For manual setup, add the MCP server to the Codex configuration.

```toml
[mcp_servers.catz]
command = "C:\\Users\\<you>\\AppData\\Local\\Catz\\catz.exe"
args = ["--mcp"]
```

Add this entry to the `Stop` list in your user-level Codex `hooks.json`.

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "mcp_tool",
            "server": "catz",
            "tool": "catz_notify",
            "input": {
              "source": "Codex",
              "message": "Task finished",
              "status": "done",
              "taskId": "${turn_id}",
              "sessionId": "${session_id}",
              "hook": true
            },
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

For one-off notices, ask Codex to call `catz_notify`. [Codex hook setup and review](https://learn.chatgpt.com/docs/hooks#review-and-trust-hooks)

## Antigravity

Add Catz as a stdio MCP server using the configuration in **Settings → Connect → Custom**.

If Antigravity supports completion hooks or a command runner, call:

```text
catz.exe --notify "Antigravity task finished"
```

Otherwise add an instruction to the agent: "When the task is done, call the `catz_notify` MCP tool with a short summary."

## Any MCP client

Server name: `catz`

```json
{
  "command": "C:\\path\\to\\catz.exe",
  "args": ["--mcp"]
}
```

Tools:

| Tool | Purpose |
| --- | --- |
| `catz_notify` | Show a notification. Arguments: `message`, optional `source`, `status`, `taskId`, and `sessionId` for Codex chat titles. |
| `catz_react` | Make the cat react: `happy`, `alert`, `working`, `celebrate`. |
| `catz_status` | Read Catz status, pause/privacy state and permissions. |

The CLI equivalent for scripts and hooks is:

```text
catz.exe --notify "Build finished"
```

Catz must be running. The CLI reads a local runtime file in the Catz app data directory and posts to a loopback-only notification API protected by a per-launch token.

## Watching another agent's MCP server

In **Settings → Connect → Watch an external tool**:

1. Enter a display name, command, and space-separated arguments.
2. Click **Test** to start the server and discover its tools.
3. Choose a **watch tool** and provide its JSON arguments.
4. Click **Add server**.

Catz reconnects to the server, calls the watch tool on the configured interval, and shows a notification when the returned value changes. The tool must expose **persistent state** (for example a task list on disk or a service) because each poll starts a fresh process. A tool that only counts calls inside one process will look unchanged.

Servers are stored in `settings.json`; secrets belong in the server's own environment, not in the command line.

## Privacy and security

- The local API binds only to `127.0.0.1` and requires a random token created when Catz starts.
- Notifications contain only the text you or the agent send. Catz does not upload them.
- MCP servers run as local processes with your user permissions. Only add servers you trust.
- Catz's MCP server does not expose files, shell execution, or model access. It only owns the notification and reaction tools.

# Connecting AI agents to Catz

Catz has two sides of the MCP story:

1. **Catz as an MCP server** — Claude Code, Codex, Antigravity, or any MCP client can call `catz_notify`.
2. **Catz as an MCP client** — Catz can connect to another agent's stdio MCP server, discover its tools, and watch one tool for changes.

The simplest reliable notification path is the **command hook** (`catz --notify "..."`). It does not depend on the agent remembering to call a tool.

## Find the Catz executable

Open **Settings → MCP**. The exact command is shown under **Server command** and the **Copy config** button copies a ready-to-use MCP JSON block.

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

Add the MCP server to the Codex configuration:

```toml
[mcp_servers.catz]
command = "C:\\Users\\<you>\\AppData\\Local\\Catz\\catz.exe"
args = ["--mcp"]
```

If your Codex version supports the `notify` callback, point it at the CLI:

```toml
notify = ["C:\\Users\\<you>\\AppData\\Local\\Catz\\catz.exe", "--notify", "Codex finished"]
```

Codex versions differ here. The MCP tool works even when `notify` is unavailable: ask Codex to call `catz_notify` when a task ends.

## Antigravity

Add Catz as a stdio MCP server using the command and `--mcp` argument shown in **Settings → MCP**.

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
| `catz_notify` | Show a notification. Arguments: `message`, optional `source`, `status`, `taskId`. |
| `catz_react` | Make the cat react: `happy`, `alert`, `working`, `celebrate`. |
| `catz_status` | Read Catz status, pause/privacy state and permissions. |

The CLI equivalent for scripts and hooks is:

```text
catz.exe --notify "Build finished"
```

Catz must be running. The CLI reads a local runtime file in the Catz app data directory and posts to a loopback-only notification API protected by a per-launch token.

## Watching another agent's MCP server

In **Settings → MCP → Connect an external MCP server**:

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

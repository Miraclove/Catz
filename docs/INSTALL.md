# Install Catz

## Windows

Installer:

```text
artifacts/windows/Catz_0.2.0_x64-setup.exe
```

SHA-256:

```text
BBBD3403D5D738B80588F6579747ABA790351AB34B5F9C6648727C9450B82103
```

The installer is unsigned, so Windows SmartScreen may show "Windows protected your PC". Choose **More info → Run anyway**. The app is installed per-user under `%LOCALAPPDATA%\Catz`; no administrator rights are needed. WebView2 is installed by the bootstrapper if the machine does not already have it.

The installer places `Catz.exe`, `WebView2Loader.dll`, the uninstaller and the required start-menu entry. User settings are stored at:

```text
%APPDATA%\com.miraclove.catz\settings.json
```

Uninstall through **Settings → Apps → Catz** or the uninstaller in the install directory.

## macOS

Tauri macOS bundles must be produced on macOS. The included GitHub Actions workflow builds an unsigned Universal `.dmg` and a zipped `.app`:

```text
.github/workflows/build.yml
```

The workflow uploads:

```text
catz-macos-universal/Catz_0.2.0_universal.dmg
catz-macos-universal/Catz-universal.app.zip
```

Local copies of those artifacts are in `artifacts/macos/`. SHA-256:

```text
5E7304A55CBEE1E63127F6709F82EDF04F13A2B3A6271439A1262DB40149B5C7  Catz_0.2.0_universal.dmg
518B9DC0150B257CFFD41B8BB2B0688661D94C3D0E4EB9195DCF32108D4EE64C  Catz-universal.app.zip
```

Release: <https://github.com/Miraclove/Catz/releases/tag/v0.2.0>

If building on a Mac:

```bash
npm install
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm run tauri build -- --target universal-apple-darwin
```

The resulting `.dmg` is in `src-tauri/target/universal-apple-darwin/release/bundle/dmg/`.

Because the build is unsigned, first launch requires **Control-click → Open**, or **System Settings → Privacy & Security → Open Anyway**. Then open **System Settings → Privacy & Security → Input Monitoring**, enable Catz, and restart the app.

## First run

- Windows: no permission prompt is needed.
- macOS: Input Monitoring is required for global keyboard and mouse events.
- The pet window is transparent and always on top. Move the pointer over the cat, keyboard or mouse for interaction; elsewhere the window is click-through.
- Use the tray/menu-bar icon for Show/Hide, Settings, Pause and Quit.
- Settings are applied immediately.

## AI Cat Studio

1. Open **Settings → AI Cat Studio**.
2. Choose one cat photo.
3. Enter an OpenAI-compatible base URL and a vision-capable model.
4. Save an API key (OS keychain) or use **Use local palette** to stay offline.
5. Review the generated profile, then **Add cat & preview**.

The model must accept image input. DeepSeek-style base URLs and keys work when the configured model supports images; otherwise use a vision-capable OpenAI-compatible provider. See [AGENTS.md](AGENTS.md) for MCP and agent hooks, and [PLUGINS.md](PLUGINS.md) for the plugin format.

## MCP and agent notifications

Catz exposes a stdio MCP server and a `--notify` CLI. The exact command is shown in **Settings → MCP**. Point Claude Code, Codex, Antigravity or another MCP client at:

```text
Catz.exe --mcp
```

For a completion hook:

```text
Catz.exe --notify "Task finished"
```

Catz must be running. See [AGENTS.md](AGENTS.md) for configuration snippets and the external MCP watcher.

## Notes

- The product UI is English-only for this build.
- No auto-update, telemetry or accounts are implemented.
- Input content is never recorded. The app stores preferences and the window position.
- AI Cat Studio calls only the LLM base URL you configure, and only when you press **Generate cat**. The API key is stored in the OS keychain.
- MCP notifications are loopback-only. External MCP servers are local processes you configure.
- Plugins are local folders under `%APPDATA%\com.miraclove.catz\plugins` (Windows) or `~/Library/Application Support/com.miraclove.catz/plugins` (macOS). Only enable plugins you trust.

# Catz roadmap

Catz is a desktop cat that reacts to real input. 0.1.0 established the pet, handover, settings, tray and packaging. 0.2.0 makes it a small companion platform: a plugin host, AI Cat Studio and MCP notifications.

## Guiding principles

1. **The cat is the product.** Extensions must make the pet feel more alive, not turn the window into a dashboard.
2. **Small core, explicit extension points.** The core owns input, animation, windowing, settings and permissions. Everything else is a plugin.
3. **Capabilities, not ambient trust.** A plugin declares what it needs. Photos and API keys are especially sensitive.
4. **Local first.** The pet works offline. AI is opt-in and provider-agnostic; a local palette fallback is always available.
5. **One UI language.** Host and plugin UI share the same theme tokens, layout patterns and English-first copy.
6. **Compatible by construction.** Plugins target an API version and can be disabled without corrupting data or the pet.

## 0.1.0 — Foundation (shipped)

- Transparent always-on-top pet window, click-through outside hit regions.
- Global keyboard/mouse input, key bubbles, three breeds, 10.58 s handover.
- Tray, settings window, persistence, single instance, multi-monitor positioning.
- Windows NSIS and macOS Universal builds.
- English-only UI.

## 0.2.x — Plugin host, AI Cat Studio and MCP (shipped)

### Plugin host

- Local plugin folders under the Catz app data directory.
- `catz-plugin.json` manifest plus a single ES module `activate(ctx)` entry.
- Effect-scoped lifecycle: `ctx.on`, `ctx.effect`, cleanup on disable.
- Events: `pet:frame`, `settings:changed`, `notification`, `app:ready`.
- Contributions: palette-based breeds, notification UI, scoped localStorage.
- Settings → Plugins: install the Paw Counter example, open the folder, enable/disable.

See [PLUGINS.md](PLUGINS.md).

### AI Cat Studio

- Upload one cat photo. No account or Catz-hosted service is involved.
- Configure any OpenAI-compatible vision endpoint: base URL, model, API key.
- The key is stored in the OS keychain through Rust; it never enters `settings.json`.
- The model returns a strict declarative palette profile; Catz validates it and reuses the existing cat skeleton and animation.
- Offline local palette extraction from the same photo.
- Preview the candidate, name it, then add it to the breed roster and handover.
- Photos stay in memory for generation; they are not uploaded unless the configured LLM endpoint is called.

### MCP

- Catz is a stdio MCP server: `catz --mcp`.
- Tools: `catz_notify`, `catz_react`, `catz_status`.
- A loopback-only notification API with a per-launch token.
- CLI hook: `catz --notify "Task finished"`.
- Catz is also an MCP client for stdio servers: test a command, discover tools, configure a watch tool, and notify when its result changes.
- Settings → MCP generates copy-ready Claude Code, Codex and generic MCP configuration.

See [AGENTS.md](AGENTS.md).

## 0.3.0 — Multilingual, MIT and product site (shipped)

- MIT license across the source, package metadata and release.
- Eight-language settings UI: English, 简体中文, 日本語, 한국어, Español, Français, Deutsch, Português (Brasil).
- Native language picker with immediate switching; language persisted in `settings.json`.
- Localized tray and pet context menus.
- Full product homepage at <https://miraclove.github.io/Catz/> with features, downloads, docs and live CI/release badges.
- `CI` workflow for syntax, translation and repository checks.
- Combined release workflow: Windows and macOS build in parallel, then one publish job uploads both installers and `SHA256SUMS.txt`.
- Repository history cleaned: descriptive audio filenames and MIT license applied through every commit.

## 0.3.1 — Face-specific AI and model picker (shipped)

- AI profiles include face, ear, chest and paw colors and optional contours for individual markings.
- Face markings follow the head through typing and handover, and the bib follows the body.
- **Load models** queries the configured OpenAI-compatible `/models` endpoint and fills the model picker.
- The Settings title area is draggable and General groups related controls.
- Detailed release notes and changelog for every release.

## 0.4.0 — Ecosystem

- Signed plugin marketplace and version ranges.
- Worker/iframe sandbox with an RPC bridge and a network broker.
- Plugin settings sections, tray commands and custom accessory layers.
- More AI providers and a guided prompt tester.
- Multiple cat rosters, per-app rules and scheduling.
- Optional encrypted sync of cat profiles; photos remain opt-in only.

## 0.5.0 — Deeper MCP

- Persistent MCP client sessions and server-sent notifications (not only polling).
- Streamable HTTP MCP transport.
- Read-only resources for agent task lists.
- Built-in integrations for agents that expose completion hooks.

## Non-goals

- No arbitrary native code plugins.
- No background network access without a declared permission.
- No AI-generated code written into the renderer.
- No photo upload by default.
- No automatic plugin updates.

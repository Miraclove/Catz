# Changelog

All notable changes to Catz. The release page uses the matching file under `docs/releases/`.

## 0.6.0 — 2026-12-10

### Added

- Linux x64 desktop support on X11 and Settings on native Wayland.
- Automatic international keyboard layouts and a saved manual override under Input Sync.
- An optional Christmas workshop with two presents and personalized PNG cards.

## 0.5.2 — 2026-12-01

### Fixed

- On macOS, switching between Chinese and English with Caps Lock no longer leaves the cat holding a key.
- Modifier keys release independently, and Catz recovers when macOS misses a key release.

### Changed

- macOS Settings guides you through Input Monitoring, refreshes permission status when you return, and shows when Catz needs to be reopened.

## 0.5.1 — 2026-11-29

### Fixed

- macOS input monitoring uses physical key codes and skips keyboard-layout lookups that could cause intermittent crashes with Chinese input methods.

## 0.5.0 — 2026-11-29

### Added

- **Connect** sets up Codex, Claude Desktop and Claude Code, with copyable setup prompts and a custom connection.
- Launch at sign-in and a built-in Ragdoll.
- Cat-themed menus on the pet and in the Windows system tray, with the active cat's portrait and colors.
- A walk-on entrance, a tail-flick farewell, and screen-edge play with repeated paw reaches.

### Changed

- Codex completion bubbles use the chat title when it is available locally and follow the cat's head as it moves.

### Fixed

- Settings can sit behind other windows while the pet stays on top.
- Windows restores the system tray icon when its registration goes stale.

## 0.4.2 — 2026-11-29

### Added

- **Update and restart** for installed Windows copies. Catz saves settings before handing off to the installer.

### Fixed

- The update installer upgrades Catz in its existing directory and restarts it, including when opened by the update button in v0.4.0 or v0.4.1.
- The installer waits for the previous process and locked files before overwriting the installed files.

## 0.4.1 — 2026-11-28

### Changed

- Renamed the custom cat page in Settings to **Add Your Cat** across all eight interface languages.
- Refreshed the repository README with a preview from the Catz renderer and clearer download and setup links.

### Fixed

- Replaced the outdated settings screenshot on the product site and kept existing setup guide links working after the rename.

## 0.4.0 — 2026-11-28

### Added

- GitHub software updates with one reminder per new version, a manual check and SHA-256 verification before opening the installer.
- Named vision providers, provider-specific credentials and a custom OpenAI-compatible connection.
- Front, side and back previews with editable coat colors, face markings and back patterns for new and saved cats.

### Changed

- The active cat's portrait follows it into the system tray and Windows taskbar. The packaged app uses the default black-cat portrait.
- The release workflow publishes after all installers and checksums are uploaded.

### Fixed

- Front paws stay opaque while reaching for the keyboard and mouse.
- Canvas input bubbles, notices and accessibility labels update when switching languages.
- Changing the Windows ICO rebuilds the executable's file icon.

## 0.3.1 — 2026-11-28

### Added

- Face-specific AI profiles with optional contours and separate eye, face, ear, chest and paw colors.
- **Load models** and a selectable model list backed by the configured OpenAI-compatible `/models` endpoint.
- Detailed release notes, changelog and per-release documentation.

### Changed

- The vision prompt describes the individual cat and the placement of each visible marking.
- General settings group related controls through layout and retain essential help.
- AI result swatches include face, muzzle, chest and paw colors.

### Fixed

- Face markings and chest bibs follow the cat through typing and side-view handover.
- Model selection persists for subsequent generations.
- The Settings window moves when dragged by its title area.

## 0.3.0 — 2026-11-28

### Added

- MIT license across the project.
- English, 简体中文, 日本語, 한국어, Español, Français, Deutsch and Português (Brasil).
- Language picker with immediate switching and persisted preference.
- Localized tray and context menus.
- Product homepage under `site/`, published to the `gh-pages` branch.
- `CI` workflow for syntax, translations and repository checks.
- Single release job that uploads Windows, macOS, app zip and checksums together.

### Changed

- Repository history rewritten to use descriptive audio filenames and MIT from the first commit.
- Binary installers removed from source history; releases are the distribution channel.

## 0.2.0 — 2026-11-28

### Added

- AI Cat Studio with one-photo generation, OS-keychain API key and offline palette fallback.
- MCP stdio server (`catz_notify`, `catz_react`, `catz_status`) and `--notify` CLI hook.
- MCP client with tool discovery and watch polling.
- Plugin host, manifest, lifecycle, notifications, palette breeds and storage.
- Paw Counter example plugin and in-app plugin manager.

## 0.1.0 — 2026-11-28

### Added

- Tauri 2 transparent always-on-top desktop cat.
- Global keyboard and mouse input, key bubbles and click-through regions.
- Three cat breeds and the 10.58 s handover animation.
- Tray, settings window, persistence and single instance.
- Windows NSIS and macOS Universal builds.

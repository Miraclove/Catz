# Changelog

All notable changes to Catz. The release page uses the matching file under `docs/releases/`.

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

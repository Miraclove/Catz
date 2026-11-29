# Catz

Catz is a desktop pet: a tiny cat that sits at a keyboard, watches your pointer, reacts to real key presses and performs a full handover when you switch breeds.

The product UI ships in English, 简体中文, 日本語, 한국어, Español, Français, Deutsch and Português (Brasil); English is the default.

0.4.0 adds GitHub updates and a three-view editor for custom cats. See [the changelog](CHANGELOG.md), [the roadmap](docs/ROADMAP.md), [plugins](docs/PLUGINS.md) and [agent notifications](docs/AGENTS.md).

**Homepage:** <https://miraclove.github.io/Catz/>

![Catz browser preview](docs/preview.png)

## Status

- Browser preview: complete, zero-dependency static server.
- Tauri 2 desktop shell: transparent always-on-top pet window, global input, hit-region passthrough, tray, settings window, persistence and single instance.
- Windows and macOS: installers built by GitHub Actions; Windows uses the NSIS bundle, macOS a Universal DMG.
- Installers: [Catz 0.4.0 release](https://github.com/Miraclove/Catz/releases/tag/v0.4.0).
- License: MIT.
- Versioning: [docs/VERSIONING.md](docs/VERSIONING.md) — patches for fixes, minor bumps only for coherent new capabilities.
- No code signing yet. Windows SmartScreen and macOS Gatekeeper will warn on first launch.

[![CI](https://github.com/Miraclove/Catz/actions/workflows/ci.yml/badge.svg)](https://github.com/Miraclove/Catz/actions/workflows/ci.yml)
[![Installers](https://github.com/Miraclove/Catz/actions/workflows/build.yml/badge.svg)](https://github.com/Miraclove/Catz/actions/workflows/build.yml)
[![Pages](https://github.com/Miraclove/Catz/actions/workflows/pages.yml/badge.svg)](https://github.com/Miraclove/Catz/actions/workflows/pages.yml)

## What's new in 0.4.0

- **Software updates** — new-version reminders, GitHub release notes and verified installer downloads from Settings.
- **AI Cat Studio** — choose a vision provider, preview your cat from the front, side and back, and fine-tune colors and markings before saving. [Setup and editor guide](docs/INSTALL.md#ai-cat-studio)
- **Cat-head icons** — the tray and Windows window icons follow the active cat. The executable and installer use the default black-cat portrait.
- **Live language switching** — mouse and scroll bubbles, preview controls and outstanding notifications follow the selected language.

## What's new in 0.3.1

- **Face markings from the photo** follow the head during typing and handover. Face contours, ears, chest and paw colors describe the individual cat.
- **Model discovery** loads the configured provider's `/models` list. Selecting a model saves it for future generations.
- **Settings** has a draggable title area, with appearance, handover and desktop controls grouped by purpose.
- **Release notes and checksums** accompany the Windows and macOS downloads.

## What's new in 0.3.0

- **MIT license** across the project.
- **Multilingual UI** — eight languages, a native language picker, translated settings, AI Cat Studio, MCP, plugins, notification status and tray/context menus.
- **Homepage** — try the pointer-following Black Cat and find installers, features and documentation at <https://miraclove.github.io/Catz/>.
- **CI/CD** — `CI` verifies syntax, translations and repository hygiene; `Build installers` builds both platforms and publishes one release with Windows, macOS, app zip and `SHA256SUMS.txt`; `Pages` deploys the homepage.


## What's new in 0.2.0

- **AI Cat Studio** — generate a cat from a photo and a vision model, or use the local palette offline. API keys are stored in the OS keychain.
- **MCP** — Catz is a local stdio MCP server with `catz_notify`, `catz_react` and `catz_status`; `catz --notify "..."` works as a hook command. Catz can also connect to another agent's stdio MCP server, inspect its tools and watch one tool for changes.
- **Plugins** — a local plugin host with a manifest, effect-scoped lifecycle, `pet:frame` events, notifications, palette breeds and scoped storage. A Paw Counter example installs from Settings.
- **Notification cards** — task results appear above the cat, with source, status and dismiss controls.

![AI Cat Studio](docs/settings.png)

## Run the browser preview

Requires Node.js 20 or newer. The preview itself has no runtime dependencies.

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. The preview only reacts to keyboard and mouse input on that page, which is enough to inspect the art, poses and handover animation.

Preview shortcuts:

- `?demo=typing`, `?demo=hold`, `?demo=mouse`, `?demo=petting`
- `?settings=1` opens the settings panel immediately.

## Build the desktop app

### Windows

Prerequisites:

- Rustup with the `x86_64-pc-windows-gnu` target
- Portable LLVM-MinGW (the script finds the WinGet package automatically, or set `LLVM_MINGW` to its `bin` directory)
- Node.js

```powershell
npm install
powershell -ExecutionPolicy Bypass -File scripts/build-windows.ps1
```

The NSIS installer is written to:

```text
src-tauri/target/x86_64-pc-windows-gnu/release/bundle/nsis/
```

### macOS

Tauri macOS bundles must be built on macOS. The repository includes a GitHub Actions workflow that builds an unsigned Universal `.dmg` on a macOS runner and uploads it as an artifact and release asset. Alternatively, on a Mac:

```bash
npm install
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm run tauri build -- --target universal-apple-darwin
```

The app bundle and `.dmg` are written to `src-tauri/target/universal-apple-darwin/release/bundle/`.

The macOS build is unsigned/ad-hoc signed. On first launch, use **Control-click → Open** or allow the app under **System Settings → Privacy & Security**. Input monitoring still has to be enabled explicitly.

## Using the desktop app

- The cat window is transparent, always on top and has no taskbar entry.
- Move the pointer over the cat, keyboard or mouse: only those hit regions accept input. Everywhere else the window is click-through.
- Left-drag the cat to move the window. The position is persisted.
- Right-click the cat to open the context menu.
- The tray menu contains Show/Hide, Settings, Pause/Resume, Privacy mode and Quit.
- Settings opens a separate always-on-top window. Changes apply immediately and are stored in `settings.json` under the app data directory.
- On macOS, enable **Input Monitoring** for Catz and restart the app. Windows needs no permission.
- In privacy mode, key names and positions are hidden and all input sounds are muted. On Windows the pet window is also excluded from screen capture.

## Architecture

```text
src/                     Canvas art, poses, handover timeline, sound engine, settings UI
  pet-stage.js           Main pet window entry (Tauri + browser preview)
  settings-panel.js      Shared settings UI and Tauri/browser bridge
  settings-main.js       Settings window entry
  studio.js              AI Cat Studio, MCP and Plugins settings pages
  plugin-host.js         Plugin loader, lifecycle and event bus
  styles.css             Preview, pet window and settings window styling
src-tauri/               Rust/Tauri backend
  src/main.rs            Builder, single instance, menu/window events, CLI modes
  src/desktop.rs         Main + settings windows, tray, context menu, positioning
  src/runtime.rs         Settings, input frames, hit testing, MCP watchers
  src/input.rs           Global input bridge and key-code mapping
  src/platform.rs        Cursor, macOS permission and Windows capture-exclusion FFI
  src/settings.rs        Versioned settings store with atomic writes
  src/ai.rs              OpenAI-compatible vision request and keychain
  src/mcp.rs             MCP stdio server and stdio client
  src/notify.rs          Loopback notification API
  src/plugins.rs         Plugin discovery and example installer
  vendor/                Minimal local patches for rdev and embed-resource
plugins/                 Example plugins
assets/                  Master app icon and sound recordings
docs/                    Install, roadmap, plugin and agent docs
scripts/                 Dev server, frontend build and Windows build scripts
```

The frontend is plain ES modules and is copied into `dist/` by `scripts/build-frontend.mjs`. There is no bundler step.

### Input pipeline

1. `rdev` installs a low-level keyboard/mouse hook.
2. Raw events are converted to W3C-style codes and sent through a channel.
3. `Runtime` keeps a 33 ms frame loop with held keys, held buttons, recent pulses and scene-space cursor coordinates.
4. Frames are emitted to the pet window as `pet-input` events.
5. The frontend solves the pose, draws the cat and reports hit regions back with `set_hit_regions`.
6. The backend toggles `ignore_cursor_events` based on the current cursor position and those regions.

## Implementation notes

- The Canvas is fixed at the original 564 × 480 scene in the desktop shell. WebView2 can report an 800 × 600 viewport for a smaller transparent window, so the stage is deliberately not sized with `100vw`/`100vh`.
- `rdev` 0.5.3's Windows listener returned after a single message. The vendored copy loops the message pump and passes a null hook handle to `CallNextHookEx`.
- `embed-resource` is vendored for the GNU toolchain and uses `llvm-rc` instead of `windres`.
- The settings window is pre-created hidden so opening it is instant and does not deadlock a synchronous Tauri command. A short grace period ignores the ghost click that Windows can send when a window appears under the pointer.

## Known limitations

- Builds are unsigned. Windows SmartScreen and macOS Gatekeeper will warn.
- There is no updater, autostart setting, localization system or Intel-specific macOS build (the CI build is Universal).
- Global input on macOS requires Input Monitoring and an app restart after granting it.
- The browser preview cannot read global input; it intentionally only sees events on its own page.
- The settings window is sized for an 800 × 600 WebView viewport to match the WebView2 behavior on the transparent-window build.

## License

MIT. The Catz artwork, icons and sound recordings are part of this product.

<h1 align="center">Catz</h1>

<p align="center">
  <strong>A desktop cat that types with you.</strong><br>
  Catz follows your pointer and reacts to your keyboard and mouse on Windows, macOS, and Linux (X11).
</p>

<p align="center">
  <a href="https://apps.microsoft.com/detail/9P3W9MB4WQFP?mode=direct">
    <img src="https://get.microsoft.com/images/en-us%20dark.svg" alt="Get Catz from Microsoft Store" width="200">
  </a>
</p>

<p align="center">
  <a href="https://github.com/Miraclove/Catz/releases/download/v0.5.3/Catz_0.5.3_universal.dmg"><strong>Download for macOS (v0.5.3)</strong></a> ·
  <a href="https://github.com/Miraclove/Catz/releases/latest">GitHub releases</a> ·
  <a href="https://miraclove.github.io/Catz/">Try in your browser</a> ·
  <a href="docs/INSTALL.md">Installation guide</a>
</p>

<p align="center">
  <a href="https://github.com/Miraclove/Catz/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Miraclove/Catz?label=release"></a>
  <a href="https://github.com/Miraclove/Catz/actions/workflows/ci.yml"><img alt="CI status" src="https://github.com/Miraclove/Catz/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-49644f"></a>
</p>

[![Catz's black cat sitting at its keyboard and mouse](docs/catz-preview.webp)](https://miraclove.github.io/Catz/)

## Install

For **Windows 10 or 11 (x64)**, we recommend [installing Catz from the Microsoft Store](https://apps.microsoft.com/detail/9P3W9MB4WQFP). The Store manages installation and updates for this edition.

For **macOS 10.15 or later** on Intel or Apple silicon, download the [signed and notarized Catz v0.5.3 DMG](https://github.com/Miraclove/Catz/releases/download/v0.5.3/Catz_0.5.3_universal.dmg).

The [v0.5.3 release assets](https://github.com/Miraclove/Catz/releases/tag/v0.5.3) include a manual Windows installer, a macOS ZIP, and `SHA256SUMS.txt`. The [installation guide](docs/INSTALL.md) covers checksums, first launch, and the **Input Monitoring** permission on macOS.

For **Linux x64**, use the `.deb` or AppImage when available in the release assets. The desktop pet needs an **X11** session with a compositor for transparency. [Linux installation guide](docs/INSTALL.md#linux)

Drag the cat to move it. Right-click it or use the tray or menu bar to open **Settings**, pause input, or hide the pet.

### Updates

Starting with v0.4.0, GitHub editions of Catz check for new stable releases and show a desktop reminder when one is available. To check manually, open **Settings → General → Software Update**. Catz verifies the downloaded package with SHA-256. Windows installations from GitHub can update in place and restart automatically. [Software Update guide](docs/INSTALL.md#software-updates)

## Features

- **A cat that reacts while you work.** Choose a built-in cat, including Ragdoll, or bring your own. The cat follows your pointer, reacts to typing and clicks, and peeks out from screen edges.
- **Add Your Cat.** Start from a portrait and an optional back photo. Use the offline palette or connect a vision provider, then refine colors and markings from the front, side, and back. [Setup guide](docs/INSTALL.md#add-your-cat)
- **See when a task finishes.** Set up Codex or Claude from **Connect**, or use the `--notify` command for scripts and other tools. Codex completion bubbles can show the chat title. [Agent setup](docs/AGENTS.md)
- **Make the desktop pet your own.** On Windows and macOS, the pet's menu uses your cat's portrait and colors. The tray portrait follows your active cat. Enable **Launch at sign-in** to have Catz ready when you log on.
- **Extend it with plugins.** Local plugins can react to pet events, send notifications, and add palette-based breeds. The Paw Counter example is available in Settings. [Plugin guide](docs/PLUGINS.md)

Catz is available in English, 简体中文, 日本語, 한국어, Español, Français, Deutsch, and Português (Brasil). Switch languages in Settings.

## Privacy

The desktop pet works offline. Catz processes keyboard and mouse input on your device and stores preferences and cat profiles locally. **Privacy Mode** hides key labels and mutes input sounds.

**Use local palette** processes photos on your device. When you choose **Generate cat**, Catz sends the selected photos to the vision provider you configured. If you save an API key, it is stored in your OS keychain.

## Develop

Catz uses Tauri 2 and Rust for native windows and input. Its Canvas renderer and settings UI use plain JavaScript modules.

With Node.js 20+ installed, start a browser preview from a checkout:

```sh
npm ci
npm run dev
```

Open <http://127.0.0.1:5173>. The preview reacts to input inside its browser tab. Use the desktop build to test global input, click-through, and native menus.

<details>
<summary>Build the desktop app</summary>

### Windows

Install Rust with the `x86_64-pc-windows-gnu` target and portable LLVM-MinGW. Set `LLVM_MINGW` to its `bin` directory if the build script cannot find it.

```powershell
npm ci
npm run build:windows
```

The installer is written to `src-tauri/target/x86_64-pc-windows-gnu/release/bundle/nsis/`.

### macOS

On a Mac with Rust and the Xcode command-line tools installed:

```sh
npm ci
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm run tauri build -- --target universal-apple-darwin
```

The app bundle and disk image are written to `src-tauri/target/universal-apple-darwin/release/bundle/`.

### Linux

On Debian or Ubuntu with stable Rust and Node.js installed:

```sh
sudo apt install build-essential curl file pkg-config libwebkit2gtk-4.1-dev \
  libayatana-appindicator3-dev libdbus-1-dev libssl-dev libx11-dev libxi-dev \
  libxtst-dev librsvg2-dev patchelf
npm ci
npm run build:linux
```

The packages are written to `src-tauri/target/release/bundle/deb/` and `src-tauri/target/release/bundle/appimage/`.

</details>

### Mac App Store

Build the Store package on a Mac with both Rust targets installed. Keep the Mac App Distribution and Mac Installer Distribution identities in your local Keychain. Use a matching distribution provisioning profile for the Catz bundle ID.

```bash
npm run build:mac-app-store -- /path/to/distribution.provisionprofile "Mac app signing identity" "Mac installer signing identity"
```

The command builds a universal, sandboxed `.pkg` for App Store Connect. Make the [privacy policy](https://miraclove.github.io/Catz/privacy.html) available before submitting. In the Store edition, App Store handles updates, and plugins and one-click agent setup are unavailable.

## Contribute

Report bugs and propose improvements in [GitHub Issues](https://github.com/Miraclove/Catz/issues). For a bug report, include your OS, Catz version, and steps to reproduce it. Before opening a pull request, run `npm run build:frontend` and `node scripts/ci-check.mjs`.

See the [changelog](CHANGELOG.md) for release history and the [versioning guide](docs/VERSIONING.md) for release conventions.

## Acknowledgments

Thanks to the [KuroCat](https://github.com/qianyiai/KuroCat) maintainers for sharing their open-source work on desktop typing cats.

## License

Catz is released under the [MIT License](LICENSE).

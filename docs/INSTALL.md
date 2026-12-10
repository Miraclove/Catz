# Install Catz

## Windows

Install from the [Microsoft Store](https://apps.microsoft.com/detail/9P3W9MB4WQFP) or download the x64 installer from the [latest GitHub release](https://github.com/Miraclove/Catz/releases/latest).

Starting with v0.5.3, GitHub's Windows installer is signed by **Weizhi Peng** using Azure Artifact Signing. You can compare its SHA-256 from PowerShell's `Get-FileHash` with the Windows entry in the release's `SHA256SUMS.txt`.

Catz is installed per-user under `%LOCALAPPDATA%\Catz`. WebView2 is installed by the bootstrapper if the machine does not already have it.

The installer places `Catz.exe`, `WebView2Loader.dll`, the uninstaller and the required start-menu entry. User settings are stored at:

```text
%APPDATA%\com.miraclove.catz\settings.json
```

Uninstall through **Settings → Apps → Catz** or the uninstaller in the install directory.

### Microsoft Store build

Reserve the app name in Partner Center and open **Product management → Product identity**. The **Build Microsoft Store MSIX** workflow builds the Store package for release tags. For a manual build, enter the reserved display name and the manifest values `Name`, `Publisher` and `PublisherDisplayName`. Download the `catz-store-msix` artifact and upload its `.msix` to the app’s submission. Microsoft Store signs the package after certification. Add the [privacy policy](https://miraclove.github.io/Catz/privacy.html) as the submission’s privacy policy URL.

The Store package targets x64 Windows 10 version 2004 and later. Microsoft Store handles updates, and the launch-at-sign-in switch uses the Windows startup task. The package version uses `(Catz major + 1).minor.patch.0` for Store versioning.

For certification, describe the full-trust desktop behavior. Catz draws a desktop overlay and listens to keyboard and mouse activity on the device to animate the cat. Test by starting Catz, moving the pointer, typing in another app and opening Catz Settings from the tray. No account is needed to test the desktop pet.

## macOS

GitHub releases include a Universal DMG and a zipped app for Intel and Apple silicon. The release workflow verifies Developer ID signatures and Apple notarization for new releases. GitHub Actions also builds ad hoc signed installers for development checks.

Download the Universal DMG or `Catz-universal.app.zip` from the [latest GitHub release](https://github.com/Miraclove/Catz/releases/latest). Compare the downloaded file's `shasum -a 256` output with the matching entry in the release's `SHA256SUMS.txt`.

If building on a Mac:

```bash
npm install
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm run tauri build -- --target universal-apple-darwin
```

The resulting `.dmg` is in `src-tauri/target/universal-apple-darwin/release/bundle/dmg/`.

Move **Catz.app** to **Applications** before opening it. Starting with v0.5.3, GitHub Mac installers carry a Developer ID signature and an Apple notarization ticket.

### Set up Input Monitoring

1. Select **Set up Input Monitoring** next to the cat or in **Catz Settings → Privacy & Permissions**.
2. If macOS shows a permission prompt, choose **Open System Settings**. Turn on Catz in **Input Monitoring**.
3. Choose **Quit & Reopen** if macOS asks. You can check the connection under **Catz Settings → Input Sync**.

On macOS 12 or earlier, the settings pane is **System Preferences → Security & Privacy → Privacy → Input Monitoring**. You can turn off access from the same pane at any time.

#### Moving from GitHub v0.5.2 or earlier

macOS requires a new Input Monitoring grant the first time you upgrade to the Developer ID signed GitHub edition. If Catz is already listed and input still fails after you reopen the app, remove the old Catz entry from Input Monitoring. Open Catz from **Applications** and use **Set up Input Monitoring** to register the new copy. Turn on Catz and choose **Quit & Reopen** if macOS asks.

After this one-time setup, GitHub updates use the same signing identity so macOS can keep your authorization.

## Linux

Use the x64 `.deb` or AppImage from a release that includes Linux builds. Compare the output of `sha256sum` for the downloaded file with its entry in `SHA256SUMS.txt`. [GitHub releases](https://github.com/Miraclove/Catz/releases)

- On Debian or Ubuntu, install the `.deb` with `sudo apt install ./Catz_X.Y.Z_amd64.deb`, then open Catz from the application launcher.
- For the AppImage, make it executable with `chmod +x Catz_X.Y.Z_amd64.AppImage` and open it. If FUSE is unavailable, run it with `--appimage-extract-and-run`. Catz includes that option in the launch-at-sign-in entry and agent commands it creates in this mode.

Use a composited X11 session for the transparent desktop cat, pointer tracking, and keyboard and mouse reactions. Desktop notifications and **Connect**, including tool watchers, are available when the desktop cat is running. On Wayland, Catz opens Settings and you can preview cats in **Add Your Cat**. To check for updates on Wayland, use **Settings → General → Software Update**.

The tray icon appears in panels with AppIndicator support. You can also right-click the cat to open Settings. If the cat is hidden, launch Catz again to show it and open Settings.

Linux stores preferences in `${XDG_DATA_HOME:-$HOME/.local/share}/com.miraclove.catz/settings.json`. Saving a vision provider key requires a desktop keyring that supports Secret Service.

## Software updates

Catz checks GitHub for a newer stable release shortly after the desktop pet starts and every 12 hours while it runs. It shows one desktop reminder for each new version. Open **Settings → General → Software Update** or choose **Software Update** from the tray menu to check manually.

In the Microsoft Store edition, **Software Update** opens the Catz listing. Microsoft Store and Mac App Store installations receive updates through their respective stores.

Catz verifies GitHub downloads against the release's SHA-256 checksum.

- On an installed Windows copy, choose **Update and restart**. Catz saves your settings, updates the existing installation and restarts automatically. Windows v0.4.0 and v0.4.1 show **Download and open installer**. That button also starts an in-place upgrade when the new installer supports it.
- On macOS, choose **Download and open installer**. Quit Catz, replace the copy in **Applications** from the disk image, then open it from **Applications**.
- On Linux, choose **View on GitHub**, then install the newer `.deb` or replace the AppImage at the same path. The launch-at-sign-in entry and saved agent commands use that path.

**View on GitHub** opens the release notes and downloads.

## Language

Open **Settings → General → Language** and choose English, 简体中文, 日本語, 한국어, Español, Français, Deutsch or Português (Brasil). The change applies immediately to the settings window, pet UI, tray and context menus and is remembered in `settings.json`.

## First run

- Windows: no permission prompt is needed.
- macOS: [Set up Input Monitoring](#set-up-input-monitoring) for keyboard and mouse reactions in other apps.
- Linux: global input connects automatically in an X11 session.
- The pet window is transparent and always on top. Move the pointer over the cat, keyboard or mouse for interaction; elsewhere the window is click-through.
- Use the tray/menu-bar icon for Show/Hide, Settings, Pause and Quit.
- To start Catz automatically at sign-in, turn on **Launch at sign-in** in **Settings → General**.
- Settings are applied immediately.

<a name="ai-cat-studio"></a>

## Add Your Cat

1. Open **Settings → Add Your Cat**.
2. Select a **Provider**. For **Custom OpenAI-compatible**, enter its base URL.
3. Paste its API key. Vision models load automatically for that connection. Use **Save key** to keep the key in your OS keychain, or **Enter model ID** to specify a model manually. Ollama can run without a key.
4. Choose a clear portrait and, if available, a separate back photo. Click **Generate cat** or use **Use local palette** to work offline.
5. Check **Front**, **Side** and **Back**. Use **Fine-tune** to change colors for individual parts or add, move, resize and remove face or back markings. Select **Add cat** to use the draft, or pick a cat under **Saved cats** to edit its existing profile.

The picker uses the provider's model metadata and known image-capable models. If an endpoint omits a model's capabilities, enter the ID of a model that accepts images and returns text. Keys are stored per provider. Custom keys are also scoped to the configured endpoint. An older key may need to be entered again once.

The generation prompt asks for the individual cat's visible colors and markings, including separate ear, leg, sock and tail colors. The first photo establishes the portrait. A second photo, when supplied, establishes the back. The model returns JSON with hex colors and bounded polygons. A rear polygon uses coordinates from left to right as seen from behind, then from shoulders to tail base. If the photos leave the back hidden, the model leaves those markings empty so you can add them in the editor. [Generation prompt and parser](../src-tauri/src/ai.rs)

## MCP and agent notifications

Catz exposes a stdio MCP server and a `--notify` CLI. Use **Settings → Connect** for Codex, Claude Desktop or Claude Code. Use **Custom** to copy a configuration for another application. A manual connection starts Catz with this command.

```text
Catz.exe --mcp
```

For a completion hook:

```text
Catz.exe --notify "Task finished"
```

Catz must be running. See [AGENTS.md](AGENTS.md) for configuration snippets and the external MCP watcher.

## Notes

- Catz has no telemetry or accounts.
- Input content is never recorded. The app stores preferences and the window position.
- Model discovery checks the selected provider without sending photos. **Generate cat** sends the selected photos to that provider. **Save key** stores the credential in the OS keychain.
- MCP notifications are loopback-only. External MCP servers are local processes you configure.
- Plugins are local folders under `%APPDATA%\com.miraclove.catz\plugins` (Windows) or `~/Library/Application Support/com.miraclove.catz/plugins` (macOS). Only enable plugins you trust.

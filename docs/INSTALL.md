# Install Catz

## Windows

Installer:

```text
https://github.com/Miraclove/Catz/releases/download/v0.5.1/Catz_0.5.1_x64-setup.exe
```

Compare `Get-FileHash .\Catz_0.5.1_x64-setup.exe -Algorithm SHA256` with the Windows entry in the [v0.5.1 checksums](https://github.com/Miraclove/Catz/releases/download/v0.5.1/SHA256SUMS.txt).

The installer is unsigned, so Windows SmartScreen may show "Windows protected your PC". Choose **More info → Run anyway**. The app is installed per-user under `%LOCALAPPDATA%\Catz`; no administrator rights are needed. WebView2 is installed by the bootstrapper if the machine does not already have it.

The installer places `Catz.exe`, `WebView2Loader.dll`, the uninstaller and the required start-menu entry. User settings are stored at:

```text
%APPDATA%\com.miraclove.catz\settings.json
```

Uninstall through **Settings → Apps → Catz** or the uninstaller in the install directory.

### Microsoft Store build

Reserve the app name in Partner Center and open **Product management → Product identity**. Run **Build Microsoft Store MSIX** in GitHub Actions with the reserved display name and the three manifest values `Name`, `Publisher` and `PublisherDisplayName`. Download the `catz-store-msix` artifact and upload its `.msix` to the app’s submission. Microsoft Store signs the package after certification. Add the [privacy policy](PRIVACY.md) as the submission’s privacy policy URL.

The Store package targets x64 Windows 10 version 2004 and later. Microsoft Store handles updates, and the launch-at-sign-in switch uses the Windows startup task. The package version uses `(Catz major + 1).minor.patch.0` for Store versioning.

For certification, describe the full-trust desktop behavior. Catz draws a desktop overlay and listens to keyboard and mouse activity on the device to animate the cat. Test by starting Catz, moving the pointer, typing in another app and opening Catz Settings from the tray. No account is needed to test the desktop pet.

## macOS

Tauri macOS bundles must be produced on macOS. The included GitHub Actions workflow builds an unsigned Universal `.dmg` and a zipped `.app`:

```text
.github/workflows/build.yml
```

The workflow uploads:

```text
catz-macos-universal/Catz_0.5.1_universal.dmg
catz-macos-universal/Catz-universal.app.zip
```

Download:

```text
https://github.com/Miraclove/Catz/releases/download/v0.5.1/Catz_0.5.1_universal.dmg
https://github.com/Miraclove/Catz/releases/download/v0.5.1/Catz-universal.app.zip
```

Compare `shasum -a 256 Catz_0.5.1_universal.dmg` with the DMG entry in the [v0.5.1 checksums](https://github.com/Miraclove/Catz/releases/download/v0.5.1/SHA256SUMS.txt).

See the [Catz 0.5.1 release](https://github.com/Miraclove/Catz/releases/tag/v0.5.1).

The GitHub release contains the Windows NSIS installer, the Universal DMG, the app zip and the combined `SHA256SUMS.txt`.

If building on a Mac:

```bash
npm install
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm run tauri build -- --target universal-apple-darwin
```

The resulting `.dmg` is in `src-tauri/target/universal-apple-darwin/release/bundle/dmg/`.

Move **Catz.app** to **Applications** before opening it. Because the build is unsigned, first launch requires **Control-click → Open**, or **System Settings → Privacy & Security → Open Anyway**.

### Set up Input Monitoring

1. Open **Catz Settings → Privacy & Permissions** and select **Request Access**. Follow the macOS prompt, or use **Open System Settings** in Catz to go to **Input Monitoring**.
2. Turn on Catz. If it’s missing from the list, click **+** and select **Catz.app** from **Applications**.
3. Choose **Quit & Reopen** if macOS asks. Otherwise, quit and reopen Catz from **Applications**. Check **Catz Settings → Input Sync** for the connection status.

On macOS 12 or earlier, the settings pane is **System Preferences → Security & Privacy → Privacy → Input Monitoring**. You can turn off access from the same pane at any time.

## Software updates

The Windows and macOS GitHub builds check GitHub for a newer stable release shortly after startup and every 12 hours. Store builds open Microsoft Store or App Store from **Settings → General → Software Update**. The store handles checking for and installing the update.

The build embeds the update channel. The GitHub workflow uses `CATZ_DISTRIBUTION_CHANNEL=github`, the MSIX builder uses `microsoft-store` and the Mac App Store channel is `mac-app-store`. A Mac App Store submission also requires an App Sandbox build and App Store distribution signing. Developer ID signing and notarization are for the macOS GitHub build.

Catz verifies GitHub downloads against the release's SHA-256 checksum.

- On an installed Windows copy, choose **Update and restart**. Catz saves your settings, updates the existing installation and restarts automatically. Windows v0.4.0 and v0.4.1 show **Download and open installer**. That button also starts an in-place upgrade when the new installer supports it.
- On macOS, choose **Download and open installer**, then replace Catz in Applications from the disk image.

**View on GitHub** opens the release notes and downloads.

## Language

Open **Settings → General → Language** and choose English, 简体中文, 日本語, 한국어, Español, Français, Deutsch or Português (Brasil). The change applies immediately to the settings window, pet UI, tray and context menus and is remembered in `settings.json`.

## First run

- Windows: no permission prompt is needed.
- macOS: [Set up Input Monitoring](#set-up-input-monitoring) for keyboard and mouse reactions in other apps.
- The pet window is transparent and always on top. Move the pointer over the cat, keyboard or mouse for interaction; elsewhere the window is click-through.
- Use the tray/menu-bar icon for Show/Hide, Settings, Pause and Quit.
- To start Catz automatically on Windows or macOS, turn on **Launch at sign-in** in **Settings → General**.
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

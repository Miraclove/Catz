# Install Catz

## Windows

Installer:

```text
artifacts/windows/Catz_0.1.0_x64-setup.exe
```

SHA-256:

```text
B823F50B0860C2F893D45DAF08D5AC57F31CCAAE38CCB8795E49888DC5F4EBD4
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
catz-macos-universal/Catz_0.1.0_universal.dmg
catz-macos-universal/Catz-universal.app.zip
```

Local copies of those artifacts are in `artifacts/macos/`. SHA-256:

```text
5E7304A55CBEE1E63127F6709F82EDF04F13A2B3A6271439A1262DB40149B5C7  Catz_0.1.0_universal.dmg
518B9DC0150B257CFFD41B8BB2B0688661D94C3D0E4EB9195DCF32108D4EE64C  Catz-universal.app.zip
```

Release: <https://github.com/Miraclove/Catz/releases/tag/v0.1.0>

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

## Notes

- The product UI is English-only for this build.
- No auto-update, telemetry, accounts or network requests are implemented.
- Input content is never recorded. The app stores only preferences and the window position.

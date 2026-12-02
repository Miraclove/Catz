# Catz Swift Preview

A development build for macOS 13 and later. AppKit hosts the transparent desktop window and menu bar item. The app evaluates Catz's shared drawing and animation code in JavaScriptCore and draws the paths with Core Graphics. SwiftUI hosts the menu and settings. The preview runs in App Sandbox.

## Build and compare on a Mac

From the repository root with Node.js 20 or newer and Xcode or the Xcode command-line tools installed:

```sh
npm ci --prefix macos/support --ignore-scripts --no-audit --no-fund
macos/script/build_and_run.sh --build-only
CATZ_DESKTOP_RENDERER="$PWD/macos/dist/Catz Swift Preview.app/Contents/Resources/DesktopRenderer.js" swift test --package-path macos
macos/script/render-parity.sh
```

The last command compares the two renderers offscreen at 1× and 2×. It saves both PNGs for each fixture under `.tmp/macos-parity/frames` and reports every pixel difference. The browser Canvas reference is part of this developer command only.

For interactive testing, run `macos/script/build_and_run.sh run` and click the Catz portrait in the menu bar or right-click the pet. **Settings → Input Sync** links to the macOS **Input Monitoring** permission. The preview uses its own app identity and preferences. The native menu and settings, presence animations, agent notifications, photo generation and plugins still require comparison with the released app.

The Swift build packages the existing black-cat icon and click audio from the repository. If a label changes, regenerate the native catalog from the shared translations:

```sh
node macos/support/export-labels.mjs
```

## GitHub builds

| Platform | Source | Workflow and output |
| --- | --- | --- |
| macOS Swift preview | `macos/` | [macOS Swift preview](../.github/workflows/macos-native.yml) tests Swift and checks the Apple silicon and Intel build. |
| macOS releases | `src-tauri/`, `src/` | [Build installers](../.github/workflows/build.yml) produces the current Universal `.dmg` and app archive for release tags. |
| Windows releases | `src-tauri/`, `src/` | [Build installers](../.github/workflows/build.yml) builds the x64 installer. Tag builds use the `windows-signing` environment for Azure Artifact Signing. |
| Browser preview and website | `site/`, `src/` | [Pages](../.github/workflows/pages.yml) packages and deploys the site from `main`. |

Swift CI uses repository read access and an ad hoc signature to apply the preview sandbox. Apple distribution signing stays in the local Keychain.

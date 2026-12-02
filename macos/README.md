# Catz Swift Preview

A native desktop pet for macOS 13 and later. AppKit hosts the transparent desktop window and the menu bar item. Core Graphics draws the cat, keyboard, mouse and theme portrait, and SwiftUI powers the rounded menu and settings. The preview runs in App Sandbox.

## Run on a Mac

From the repository root with Xcode or the Xcode command-line tools installed:

```sh
macos/script/build_and_run.sh
swift test --package-path macos
```

Click the Catz portrait in the macOS menu bar or right-click the pet to open its menu. In **Settings → Input Sync**, enable **Input Monitoring** in System Settings for keyboard and mouse feedback across apps. The cat follows the pointer on launch.

Choose a built-in cat under **General**, or name a cat and edit its colors under **Add Your Cat**. The menu, status icon and settings portrait follow the active cat. The preview saves its preferences under its own app identity. Photo generation, agent connections and JavaScript plugins are still part of the released desktop app.

The Swift build packages the existing black-cat icon and click audio from the repository. If a label changes, regenerate the native catalog from the shared translations:

```sh
node macos/support/export-labels.mjs
```

## GitHub builds

| Platform | Source | Workflow and output |
| --- | --- | --- |
| macOS Swift preview | `macos/` | [macOS Swift preview](../.github/workflows/macos-native.yml) tests Swift and uploads an Apple silicon and Intel `.app` archive as an Actions artifact. |
| macOS releases | `src-tauri/`, `src/` | [Build installers](../.github/workflows/build.yml) produces the current Universal `.dmg` and app archive for release tags. |
| Windows releases | `src-tauri/`, `src/` | [Build installers](../.github/workflows/build.yml) builds the x64 installer. Tag builds use the `windows-signing` environment for Azure Artifact Signing. |
| Browser preview and website | `site/`, `src/` | [Pages](../.github/workflows/pages.yml) packages and deploys the site from `main`. |

Swift CI uses an ad hoc signature to apply the preview sandbox. Apple distribution signing stays in the local Keychain. The workflow uses repository read access and publishes its archive to Actions artifacts.

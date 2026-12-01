# Versioning

Catz is pre-1.0. Versions are intentionally conservative while the core experience is still being finished.

## Policy

- **Patch (`0.3.x`)** — bug fixes, visual corrections, release engineering, translations and small UX repairs. No new product surface.
- **Minor (`0.x.0`)** — a coherent new capability, such as the custom cat editor, the plugin host or a new platform integration.
- **1.0.0** — the desktop experience, AI flow, plugin API and release process are stable enough for a long-lived compatibility promise.

Do not bump the version for every commit, documentation change or CI change. A version is cut when there is something coherent to verify and publish.

## Current line

- `0.3.0` — MIT, multilingual UI, homepage and combined release pipeline.
- `0.3.1` — patch for photo-specific face markings, side-view projection and the model picker.
- `0.4.0` — GitHub updates, named vision providers and a three-view editor for custom cats.
- `0.4.1` — Add Your Cat naming across settings, the website and the setup guide.
- `0.4.2` — In-place Windows updates and automatic restart, including upgrades from earlier builds.
- `0.5.0` — Connect, launch at sign-in, interactive screen-edge cats and menus themed to the active cat.
- `0.5.1` — macOS compatibility fix for Chinese input methods.
- `0.5.2` — macOS keyboard release and Input Monitoring setup fixes.

## Release checklist

1. `npm run build:frontend`
2. `node scripts/ci-check.mjs`
3. Windows installer build and payload smoke test.
4. Add `docs/releases/vX.Y.Z.md` with Highlights, Added, Changed, Fixed, Downloads, Upgrade notes, Verification and License.
5. Tag `vX.Y.Z` and push the tag. The workflow builds both installers and publishes the release after uploading the assets, `SHA256SUMS.txt` and the matching notes.
6. Check the published release page for the Windows installer, Universal DMG, app zip, checksums and release notes.

Catz's update checker reads the latest stable release from the official GitHub repository. The Windows updater expects `Catz_X.Y.Z_x64-setup.exe`, and the macOS updater expects `Catz_X.Y.Z_universal.dmg`. Keep the installer filenames aligned with the application version and the `vX.Y.Z` tag. The checker uses the release asset's SHA-256 digest or the matching entry in `SHA256SUMS.txt`.

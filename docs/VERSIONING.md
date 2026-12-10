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
- `0.5.3` — signed GitHub downloads, a themed macOS language picker and clearer Input Monitoring setup.
- `0.6.0` — Linux desktop support, international keyboard layouts and the optional Christmas workshop.

## Release checklist

1. `npm run build:frontend`
2. `node scripts/ci-check.mjs`
3. Windows installer build and payload smoke test.
4. Add `docs/releases/vX.Y.Z.md` with Highlights, Added, Changed, Fixed, Downloads, Upgrade notes, Verification and License.
5. Push the protected `vX.Y.Z` tag on `main`. Actions builds the installers, signs the Windows installer and creates the GitHub release draft.
6. Sign and notarize the Mac installers on the local release Mac using the steps below. Upload both files to the draft and rerun **Publish release** in the tag's **Build installers** workflow.
7. Check the published release page for the Windows installer, Universal DMG, app ZIP, Linux `.deb` and AppImage, checksums and release notes.

## Sign the GitHub macOS installers

Keep the **Developer ID Application** private key and the `notarytool` credentials in the local Keychain. The Mac App Store uses its own signing certificates. For the first notarization on a release Mac, create an Apple app-specific password and enter it in the secure prompt from this command.

```bash
xcrun notarytool store-credentials catz-github-notary --apple-id '<Apple Account email>' --team-id 735RQG767A
```

Run the release commands from a current checkout of `main` after the tag has been pushed. The signing script checks the tag against the official repository and builds its exact commit. It verifies the signed DMG and app ZIP after stapling their notarization tickets.

```bash
git fetch origin main --tags
bash scripts/macos-release.sh sign vX.Y.Z catz-github-notary
gh release upload vX.Y.Z artifacts/github-macos/vX.Y.Z/*.dmg artifacts/github-macos/vX.Y.Z/*.zip --repo Miraclove/Catz
```

The publish job checks both Mac installers against Catz's Developer ID team, bundle identifier, version and source commit. It verifies that the Intel and Apple silicon signatures both preserve the [designated requirement](https://developer.apple.com/documentation/technotes/tn3127-inside-code-signing-requirements/) established in v0.5.3, which macOS uses to match existing Input Monitoring grants. Keep this requirement stable when renewing the signing certificate. The job also checks all six release asset digests before publishing the draft.

Catz's update checker reads the latest stable release from the official GitHub repository. The Windows updater expects `Catz_X.Y.Z_x64-setup.exe`, and the macOS updater expects `Catz_X.Y.Z_universal.dmg`. Keep the installer filenames aligned with the application version and the `vX.Y.Z` tag. The checker uses the release asset's SHA-256 digest or the matching entry in `SHA256SUMS.txt`.

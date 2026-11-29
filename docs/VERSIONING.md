# Versioning

Catz is pre-1.0. Versions are intentionally conservative while the core experience is still being finished.

## Policy

- **Patch (`0.3.x`)** — bug fixes, visual corrections, release engineering, translations and small UX repairs. No new product surface.
- **Minor (`0.x.0`)** — a coherent new capability, such as AI Cat Studio, the plugin host or a new platform integration.
- **1.0.0** — the desktop experience, AI flow, plugin API and release process are stable enough for a long-lived compatibility promise.

Do not bump the version for every commit, documentation change or CI change. A version is cut when there is something coherent to verify and publish.

## Current line

- `0.3.0` — MIT, multilingual UI, homepage and combined release pipeline.
- `0.3.1` — patch for photo-specific face markings, side-view projection and the model picker.
- `0.4.0` — reserved for the next coherent feature milestone (plugin ecosystem and sandbox), not for another visual tweak.

## Release checklist

1. `npm run build:frontend`
2. `node scripts/ci-check.mjs`
3. Windows installer build and payload smoke test.
4. Add `docs/releases/vX.Y.Z.md` with Highlights, Added, Changed, Fixed, Downloads, Upgrade notes, Verification and License.
5. Tag `vX.Y.Z` and push the tag. The release workflow builds both installers and publishes one release with `SHA256SUMS.txt` and the matching notes.
6. Check the published release page for the Windows installer, Universal DMG, app zip, checksums and release notes.

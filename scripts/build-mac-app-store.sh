#!/bin/bash
set -euo pipefail

if [[ "$OSTYPE" != darwin* || $# -ne 3 ]]; then
  echo 'Usage on macOS: npm run build:mac-app-store -- PROFILE APP_SIGNING_IDENTITY INSTALLER_SIGNING_IDENTITY' >&2
  exit 2
fi
if [[ "${GITHUB_ACTIONS:-}" == "true" ]]; then
  echo 'Sign Mac App Store packages on the Mac that holds the signing identities in Keychain.' >&2
  exit 2
fi

profile="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
app_identity=$2
installer_identity=$3
repo=$(cd "$(dirname "$0")/.." && pwd)
target_dir=${CARGO_TARGET_DIR:-"$repo/.tmp/mac-app-store-target"}
if [[ "$target_dir" != /* ]]; then
  target_dir="$repo/$target_dir"
fi

work_dir=$(mktemp -d)
trap 'rm -rf "$work_dir"' EXIT
security cms -D -i "$profile" -o "$work_dir/profile.plist"

stage="$work_dir/source"
mkdir -p "$stage/scripts" "$stage/src-tauri"
cp "$repo/package.json" "$repo/package-lock.json" "$repo/index.html" "$repo/settings.html" "$repo/tray-menu.html" "$stage/"
cp "$repo/scripts/build-frontend.mjs" "$stage/scripts/"
rsync -a "$repo/src" "$repo/assets" "$stage/"
rsync -a "$repo/src-tauri/" "$stage/src-tauri/" \
  --exclude target --exclude gen --exclude /vendor/wry --exclude '*.provisionprofile' --exclude '*.p12' --exclude '*.p8'
ln -s "$repo/node_modules" "$stage/node_modules"

# Start from the same locked upstream Wry as the other builds. Patch its
# temporary copy before resolving App Store dependencies.
wry_dir=$(
  cd "$repo"
  cargo metadata --locked --manifest-path src-tauri/Cargo.toml --format-version 1 \
    --filter-platform aarch64-apple-darwin | python3 -c '
import json, pathlib, sys
packages = json.load(sys.stdin)["packages"]
wry = [p for p in packages if p["name"] == "wry" and (p["source"] or "").startswith("registry+")]
if len(wry) != 1 or wry[0]["version"] != "0.58.2":
    sys.exit("Refresh the Mac App Store Wry patch for the locked Wry version.")
print(pathlib.Path(wry[0]["manifest_path"]).parent)
'
)
cp -R "$wry_dir" "$stage/src-tauri/vendor/wry"
(
  cd "$stage/src-tauri/vendor/wry"
  patch -p1 -F 0 -t < "$repo/src-tauri/mac-app-store/wry-0.58.2.patch"
)

python3 - "$stage/src-tauri/tauri.conf.json" "$work_dir" "$profile" "$app_identity" <<'PY'
import datetime
import json
import plistlib
from pathlib import Path
import sys

config_path, work_dir, profile_path = map(Path, sys.argv[1:4])
base = json.loads(config_path.read_text())
profile = plistlib.loads((work_dir / "profile.plist").read_bytes())
team_id, = profile["TeamIdentifier"]
app_id = f"{team_id}.{base['identifier']}"
profile_entitlements = profile["Entitlements"]
if profile_entitlements.get("com.apple.application-identifier") != app_id:
    sys.exit(f"The provisioning profile must be issued for {base['identifier']}.")
if profile_entitlements.get("get-task-allow") or profile.get("ProvisionedDevices"):
    sys.exit("Use a Mac App Store distribution provisioning profile.")
if profile["ExpirationDate"].replace(tzinfo=datetime.timezone.utc) <= datetime.datetime.now(datetime.timezone.utc):
    sys.exit("The provisioning profile has expired.")

entitlements = work_dir / "Entitlements.plist"
entitlements.write_bytes(plistlib.dumps({
    "com.apple.application-identifier": app_id,
    "com.apple.developer.team-identifier": team_id,
    "com.apple.security.app-sandbox": True,
    "com.apple.security.files.user-selected.read-write": True,
    "com.apple.security.network.client": True,
    "com.apple.security.network.server": True,
}))
config = {
    "app": {"macOSPrivateApi": False},
    "bundle": {
        "targets": ["app"],
        "copyright": "Copyright © 2026 Jimmy Peng",
        "macOS": {
            "entitlements": str(entitlements),
            "files": {"embedded.provisionprofile": str(profile_path.resolve())},
            "signingIdentity": sys.argv[4],
        },
    },
}
(work_dir / "appstore.json").write_text(json.dumps(config))
(work_dir / "product-name").write_text(base["productName"])

# Use the public-API Wry variant only in this Mac App Store build.
manifest = config_path.with_name("Cargo.toml")
contents = manifest.read_text()
target = "[target.'cfg(target_os = \"macos\")'.dependencies]\n"
patch = "[patch.crates-io]\n"
if contents.count(target) != 1 or contents.count(patch) != 1:
    sys.exit("Could not locate the shared Cargo sections for the Mac App Store build.")
contents = contents.replace(target, target + 'wry = { version = "=0.58.2", default-features = false, features = ["mac-app-store"] }\n')
contents = contents.replace(patch, patch + 'wry = { path = "vendor/wry" }\n')
contents = contents.replace(', "macos-private-api"', '')
manifest.write_text(contents)
PY

cd "$stage"
export CARGO_TARGET_DIR="$target_dir"
export APPLE_SIGNING_IDENTITY="$app_identity"
unset APPLE_CERTIFICATE APPLE_CERTIFICATE_PASSWORD
unset APPLE_ID APPLE_PASSWORD APPLE_TEAM_ID APPLE_API_KEY APPLE_API_ISSUER APPLE_API_KEY_PATH
cargo update --manifest-path src-tauri/Cargo.toml -p wry
npm run tauri build -- --ci --target universal-apple-darwin --features mac-app-store \
  --bundles app --config "$work_dir/appstore.json" -- --locked

product_name=$(cat "$work_dir/product-name")
bundle_dir="$target_dir/universal-apple-darwin/release/bundle/macos"
app="$bundle_dir/$product_name.app"
codesign --verify --deep --strict "$app"
codesign -d --entitlements :- --xml "$app" > "$work_dir/signed-entitlements.plist" 2>/dev/null
codesign -d --extract-certificates="$work_dir/signing-certificate" "$app" 2>/dev/null
python3 - "$work_dir" "$app/Contents/embedded.provisionprofile" "$profile" <<'PY'
from pathlib import Path
import plistlib
import sys

work_dir, embedded, expected_profile = map(Path, sys.argv[1:])
profile = plistlib.loads((work_dir / "profile.plist").read_bytes())
signed = plistlib.loads((work_dir / "signed-entitlements.plist").read_bytes())
if embedded.read_bytes() != expected_profile.read_bytes():
    sys.exit("The app contains a different provisioning profile.")
if (work_dir / "signing-certificate0").read_bytes() not in profile["DeveloperCertificates"]:
    sys.exit("The app signing certificate is not in the provisioning profile.")
if (not signed.get("com.apple.security.app-sandbox")
    or not signed.get("com.apple.security.files.user-selected.read-write")
    or signed.get("com.apple.application-identifier") != profile["Entitlements"]["com.apple.application-identifier"]
    or signed.get("com.apple.developer.team-identifier") != profile["TeamIdentifier"][0]):
    sys.exit("The signed app does not have the expected sandbox and signing entitlements.")
PY
executable=$(plutil -extract CFBundleExecutable raw "$app/Contents/Info.plist")
binary="$app/Contents/MacOS/$executable"
architectures=" $(lipo -archs "$binary") "
if [[ "$architectures" != *" arm64 "* || "$architectures" != *" x86_64 "* ]]; then
  echo "The Mac App Store build must contain both Apple silicon and Intel binaries." >&2
  exit 1
fi
strings -a "$binary" > "$work_dir/binary-strings"
if grep -E 'drawsBackground|developerExtrasEnabled|(^|[^[:alnum:]_])fullScreenEnabled([^[:alnum:]_]|$)' \
  "$work_dir/binary-strings" >/dev/null; then
  echo 'The Mac App Store build still contains a private WebKit setting.' >&2
  exit 1
fi
version=$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")
package="$bundle_dir/$product_name-$version-MacAppStore.pkg"
if [[ -e "$package" ]]; then
  echo "The signed package already exists at $package" >&2
  exit 1
fi

productbuild --sign "$installer_identity" --component "$app" /Applications "$work_dir/store.pkg"
pkgutil --check-signature "$work_dir/store.pkg"
mv "$work_dir/store.pkg" "$package"
echo "Mac App Store package saved to $package"

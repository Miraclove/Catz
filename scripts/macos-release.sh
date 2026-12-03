#!/bin/bash
set -euo pipefail

# Keep these public identifiers stable for Input Monitoring grants from v0.5.3.
team_id=735RQG767A
bundle_id=com.miraclove.catz
developer_id="anchor apple generic and certificate 1[field.1.2.840.113635.100.6.2.6] exists and certificate leaf[field.1.2.840.113635.100.6.1.13] exists and certificate leaf[subject.OU] = \"$team_id\""
app_requirement="identifier \"$bundle_id\" and $developer_id"
repo_url=https://github.com/Miraclove/Catz.git

fail() {
  printf 'Catz: %s\n' "$*" >&2
  exit 1
}

if [[ "$(uname -s)" != Darwin || $# -lt 3 || $# -gt 4 ]]; then
  fail "Usage on macOS: $0 sign vX.Y.Z NOTARY_PROFILE [OUTPUT_DIR] or $0 verify vX.Y.Z COMMIT ASSET_DIR"
fi

operation=$1
tag=$2
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "Expected a release tag such as v0.5.3."
version="${tag#v}"
dmg_name="Catz_${version}_universal.dmg"
zip_name=Catz-universal.app.zip

work_dir=$(mktemp -d)
mounted=
cleanup() {
  if [[ -n "$mounted" ]]; then
    hdiutil detach "$mounted" >/dev/null || return
  fi
  rm -rf -- "$work_dir"
}
trap cleanup EXIT

verify_app() {
  local app=$1 commit=$2 plist="$1/Contents/Info.plist" signature architectures
  local architecture expected_requirement embedded_requirement
  [[ -d "$app" && ! -L "$app" ]] || fail "Missing Catz.app."
  codesign --verify --strict --deep --all-architectures -R="$app_requirement" "$app"
  signature=$(codesign --display --verbose=4 "$app" 2>&1)
  grep -Eq '^CodeDirectory .*flags=.*runtime' <<<"$signature" || fail "Catz.app must use the hardened runtime."
  grep -q '^Timestamp=' <<<"$signature" || fail "Catz.app is missing a secure timestamp."
  [[ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$plist")" == "$version" ]] ||
    fail "Catz.app does not match $tag."
  [[ "$(/usr/libexec/PlistBuddy -c 'Print :CatzSourceRevision' "$plist")" == "$commit" ]] ||
    fail "Catz.app was not signed for the expected release commit."
  architectures=$(lipo -archs "$app/Contents/MacOS/catz")
  [[ " $architectures " == *" arm64 "* && " $architectures " == *" x86_64 "* ]] ||
    fail "Catz.app must contain arm64 and x86_64."

  # macOS records the embedded designated requirement when granting Input Monitoring.
  expected_requirement=$(csreq -r "=$app_requirement" -t)
  for architecture in arm64 x86_64; do
    embedded_requirement=$(codesign --display --architecture "$architecture" -r- "$app" | sed -n 's/^designated => //p')
    [[ -n "$embedded_requirement" && "$(csreq -r "=$embedded_requirement" -t)" == "$expected_requirement" ]] ||
      fail "Catz.app ($architecture) must preserve the v0.5.3 designated requirement for Input Monitoring."
  done
}

verify_assets() {
  local commit=$1 asset_dir=$2
  local dmg="$asset_dir/$dmg_name" zip="$asset_dir/$zip_name"
  [[ "$commit" =~ ^[0-9a-f]{40}$ ]] || fail "Expected the full release commit SHA."
  [[ -s "$dmg" && -s "$zip" ]] || fail "Both the DMG and the app ZIP are required."

  codesign --verify --strict -R="$developer_id and identifier \"$bundle_id.dmg\"" "$dmg"
  xcrun stapler validate "$dmg"
  mkdir "$work_dir/disk"
  hdiutil attach "$dmg" -readonly -nobrowse -noautoopen -mountpoint "$work_dir/disk" >/dev/null
  mounted="$work_dir/disk"
  verify_app "$mounted/Catz.app" "$commit"
  xcrun stapler validate "$mounted/Catz.app"

  ditto -x -k "$zip" "$work_dir/zip"
  verify_app "$work_dir/zip/Catz.app" "$commit"
  xcrun stapler validate "$work_dir/zip/Catz.app"
  cmp -s "$mounted/Catz.app/Contents/MacOS/catz" "$work_dir/zip/Catz.app/Contents/MacOS/catz" ||
    fail "The DMG and ZIP contain different Catz executables."

  # The distribution check evaluates bundles even when Gatekeeper is disabled locally.
  if [[ -x /usr/bin/syspolicy_check ]]; then
    /usr/bin/syspolicy_check distribution "$mounted/Catz.app"
    /usr/bin/syspolicy_check distribution "$work_dir/zip/Catz.app"
  fi
  printf 'Verified Developer ID, Input Monitoring signing identity, notarization, version and source revision for %s.\n' "$tag"
}

notarize() {
  local artifact=$1 profile=$2 result="$work_dir/notary.json"
  printf 'Waiting for Apple to notarize %s.\n' "$(basename "$artifact")"
  xcrun notarytool submit "$artifact" --keychain-profile "$profile" --wait --output-format json >"$result"
  if [[ "$(plutil -extract status raw -o - "$result")" != Accepted ]]; then
    cat "$result" >&2
    fail "Apple did not accept the artifact for notarization."
  fi
}

sign_assets() {
  local profile=$1 destination=$2 repo commit remote_refs remote_tag main identity app
  [[ "${GITHUB_ACTIONS:-}" != true ]] || fail "Use a local Mac with the Developer ID key in Keychain."
  repo=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
  commit=$(git -C "$repo" rev-parse --verify "refs/tags/$tag^{commit}")
  remote_refs=$(git ls-remote "$repo_url" refs/heads/main "refs/tags/$tag" "refs/tags/$tag^{}")
  remote_tag=$(awk -v ref="refs/tags/$tag" '$2==ref {tag=$1} $2==ref"^{}" {tag=$1} END {print tag}' <<<"$remote_refs")
  main=$(awk '$2=="refs/heads/main" {print $1}' <<<"$remote_refs")
  [[ "$remote_tag" == "$commit" && -n "$main" ]] || fail "The local tag must match Miraclove/Catz on GitHub."
  git -C "$repo" merge-base --is-ancestor "$commit" "$main" ||
    fail "Fetch the latest main from GitHub and use a release tag on that branch."

  identity=$(security find-identity -p codesigning -v |
    awk -F '"' -v suffix="($team_id)" '!found && $2 ~ /^Developer ID Application: / && index($2, suffix) {print $2; found=1}')
  [[ -n "$identity" ]] || fail "Install a valid Developer ID Application identity for the Catz team."
  xcrun notarytool history --keychain-profile "$profile" --output-format json >/dev/null
  [[ ! -e "$destination" && ! -L "$destination" ]] || fail "Choose a new output directory."

  mkdir "$work_dir/source" "$work_dir/assets" "$work_dir/layout"
  git -C "$repo" archive "$commit" | tar -xf - -C "$work_dir/source"
  (
    cd "$work_dir/source"
    [[ "$(node -p 'require("./src-tauri/tauri.conf.json").version')" == "$version" ]] ||
      fail "The release tag and Tauri version differ."

    # The signature covers the source revision embedded in the app bundle.
    plist=src-tauri/Info.plist
    [[ -e "$plist" ]] || plutil -create xml1 "$plist"
    plutil -insert CatzSourceRevision -string "$commit" "$plist"

    unset CARGO_TARGET_DIR APPLE_SIGNING_IDENTITY APPLE_CERTIFICATE APPLE_CERTIFICATE_PASSWORD
    unset APPLE_ID APPLE_PASSWORD APPLE_TEAM_ID APPLE_API_KEY APPLE_API_ISSUER APPLE_API_KEY_PATH
    npm ci --ignore-scripts
    npm run tauri build -- --ci --target universal-apple-darwin --no-bundle -- --locked
    APPLE_SIGNING_IDENTITY="$identity" npm run tauri bundle -- --ci --target universal-apple-darwin --bundles app \
      --config '{"bundle":{"copyright":"Copyright © 2026 Jimmy Peng"}}'
  )

  app="$work_dir/source/src-tauri/target/universal-apple-darwin/release/bundle/macos/Catz.app"
  verify_app "$app" "$commit"
  ditto -c -k --keepParent "$app" "$work_dir/notary-input.zip"
  notarize "$work_dir/notary-input.zip" "$profile"
  xcrun stapler staple "$app"
  ditto -c -k --keepParent "$app" "$work_dir/assets/$zip_name"

  ditto "$app" "$work_dir/layout/Catz.app"
  ln -s /Applications "$work_dir/layout/Applications"
  hdiutil create -quiet -format UDZO -volname Catz -srcfolder "$work_dir/layout" "$work_dir/assets/$dmg_name"
  codesign --sign "$identity" --timestamp --identifier "$bundle_id.dmg" "$work_dir/assets/$dmg_name"
  notarize "$work_dir/assets/$dmg_name" "$profile"
  xcrun stapler staple "$work_dir/assets/$dmg_name"
  verify_assets "$commit" "$work_dir/assets"

  mkdir -p -- "$(dirname "$destination")"
  mkdir -- "$destination"
  mv -- "$work_dir/assets/$zip_name" "$work_dir/assets/$dmg_name" "$destination/"
  printf 'Signed Catz GitHub installers are ready in %s\n' "$destination"
}

case "$operation" in
  sign)
    sign_assets "$3" "${4:-$PWD/artifacts/github-macos/$tag}"
    ;;
  verify)
    [[ $# -eq 4 ]] || fail "Provide both the release commit and the installer directory."
    verify_assets "$3" "$4"
    ;;
  *)
    fail "Expected sign or verify."
    ;;
esac

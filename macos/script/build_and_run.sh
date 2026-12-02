#!/bin/bash
set -euo pipefail

project=$(cd "$(dirname "$0")/.." && pwd)
repo=$(dirname "$project")
mode=${1:---build-only}
universal=false
case "$mode:${2:-}:$#" in
  --build-only:--universal:2) universal=true ;;
  --universal::1) mode=--build-only; universal=true ;;
  --build-only::0|--build-only::1|run::1|--settings::1) ;;
  *) echo "Usage: $0 [--build-only [--universal] | run | --settings]" >&2; exit 2 ;;
esac

dist="$project/dist"
scratch="$repo/.tmp/macos-swift"
app="$dist/Catz Swift Preview.app"
mkdir -p "$dist" "$scratch/modules"
export SWIFTPM_MODULECACHE_OVERRIDE="$scratch/modules"
export CLANG_MODULE_CACHE_PATH="$scratch/modules"
stage=$(mktemp -d "$dist/.stage.XXXXXX")
cleanup() {
  if [[ ! -e "$app" && -d "$stage/Previous.app" ]]; then
    mv "$stage/Previous.app" "$app"
  fi
  rm -rf "$stage"
}
trap cleanup EXIT
contents="$stage/Catz Swift Preview.app/Contents"
mkdir -p "$contents/MacOS" "$contents/Resources"
binary="$contents/MacOS/CatzMac"

build_binary() {
  local configuration=$1 arch=$2 output=$3
  local -a swift_options=(--package-path "$project" --scratch-path "$scratch/$arch" --configuration "$configuration" --arch "$arch")
  swift build "${swift_options[@]}"
  local bin_path
  bin_path=$(swift build "${swift_options[@]}" --show-bin-path)
  /usr/bin/install -m 755 "$bin_path/CatzMac" "$output"
}

if [[ "$universal" == true ]]; then
  build_binary release arm64 "$stage/CatzMac-arm64"
  build_binary release x86_64 "$stage/CatzMac-x86_64"
  /usr/bin/lipo -create "$stage/CatzMac-arm64" "$stage/CatzMac-x86_64" -output "$binary"
  architectures=" $(/usr/bin/lipo -archs "$binary") "
  if [[ "$architectures" != *" arm64 "* || "$architectures" != *" x86_64 "* ]]; then
    echo 'The Universal preview must contain both Apple silicon and Intel binaries.' >&2
    exit 1
  fi
else
  build_binary debug "$(uname -m)" "$binary"
fi

cp "$project/support/Info.plist" "$contents/Info.plist"
cp "$project/support/Labels.json" "$contents/Resources/Labels.json"
cp "$project/support/CanvasAdapter.js" "$contents/Resources/CanvasAdapter.js"
node "$project/support/build-renderer.mjs" "$contents/Resources/DesktopRenderer.js"
node "$project/support/build-menu-glyphs.mjs" "$contents/Resources/MenuGlyphs.json"
cp "$repo/src-tauri/icons/icon.icns" "$contents/Resources/Catz.icns"
cp "$repo/assets/keyboard-mx-clear.wav" "$repo/assets/mouse-crisp.wav" "$contents/Resources/"
/usr/bin/plutil -lint "$contents/Info.plist" "$project/support/Preview.entitlements"
/usr/bin/codesign --force --sign - --entitlements "$project/support/Preview.entitlements" "$stage/Catz Swift Preview.app"
/usr/bin/codesign --verify --strict "$stage/Catz Swift Preview.app"

if [[ -e "$app" ]]; then
  while IFS= read -r pid; do
    if [[ "$(/bin/ps -p "$pid" -o comm= 2>/dev/null || true)" == "$app/Contents/MacOS/CatzMac" ]]; then
      kill -TERM "$pid"
    fi
  done < <(/usr/bin/pgrep -x CatzMac 2>/dev/null || true)
  mv "$app" "$stage/Previous.app"
fi
mv "$stage/Catz Swift Preview.app" "$app"
echo "$app"

case "$mode" in
  run) /usr/bin/open -n "$app" ;;
  --settings) /usr/bin/open -n "$app" --args --settings ;;
esac

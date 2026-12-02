#!/bin/bash
set -euo pipefail

project=$(cd "$(dirname "$0")/.." && pwd)
scratch="${project%/*}/.tmp/macos-parity"
mkdir -p "$scratch/modules"
export CLANG_MODULE_CACHE_PATH="$scratch/modules"

node "$project/support/build-renderer.mjs" "$scratch/renderer.js"
swiftc -parse-as-library -O -o "$scratch/render-parity" \
  "$project/Sources/CatzMac/SharedCanvas.swift" "$project/support/RenderParity.swift"
"$scratch/render-parity" "$project/support/CanvasAdapter.js" "$scratch/renderer.js" \
  "$project/support/parity-fixtures.js" "$scratch/frames" "$@"

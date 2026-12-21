#!/bin/sh
# Run after building the release Wasm. Keep the two fixture exports
# outside dist. Compile test positions with the same flags as the game.
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build
driver=$(mktemp build/shotguns31.XXXXXX)
trap 'rm -f "$driver"' EXIT
sed -e 's@^cd .*@cd .@' \
    -e 's@compile game core/game.cpp@compile game tests/core/shotguns31.cpp@' \
    -e 's@--export=startNaval @--export=testSweep --export=testPremiumStock --export=startNaval @' \
    build-core.sh >"$driver"
CORE_ONLY=1 WASM_OUTPUT=build/shotguns31.wasm ABI_OUTPUT=build/shotguns31-abi.js sh "$driver"
node tests/core/shotguns31.mjs build/shotguns31.wasm "$@"

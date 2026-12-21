#!/bin/sh
# Run after ./build.sh. Use "core" for Wasm and geometry, "web" for
# desktop WKWebView, or "all" (default). Optionally pass the archive
# root as the second argument to check migrations from actual builds.
set -eu
cd "$(dirname "$0")"
suite=${1:-all}
archives=${2:-}
case "$suite" in
    all|core|web) ;;
    *) echo 'Usage: ./test-naval31.sh [all|core|web] [archive-directory]' >&2; exit 2 ;;
esac
for file in dist/game.wasm dist/abi.js dist/index.html; do
    if [ ! -s "$file" ]; then echo 'Run ./build.sh first' >&2; exit 1; fi
done
if [ "$suite" != web ]; then
    # Build internal power tests in their own module, never in the game.
    if [ -z "${ZIG:-}" ]; then
        if command -v zig >/dev/null; then
            ZIG=zig
        elif [ -x /tmp/cocoon-zig/ziglang/zig ]; then
            ZIG=/tmp/cocoon-zig/ziglang/zig
        else
            ZIG=$(python3 -c 'from pathlib import Path; import ziglang; print(Path(ziglang.__file__).with_name("zig"))')
        fi
    fi
    mkdir -p build
    out=$(mktemp -d build/naval-tests.XXXXXX)
    trap 'rm -rf "$out"' EXIT
    for source in core/runtime.cpp tests/core/power31.cpp; do
        "$ZIG" c++ -target wasm32-freestanding -c -std=c++17 -O3 \
            -ffreestanding -ffp-contract=off -fno-exceptions -fno-rtti \
            -Wall -Wextra -Wpedantic -Werror -Icore -o "$out/${source##*/}.o" "$source"
    done
    "$ZIG" wasm-ld "$out/power31.cpp.o" "$out/runtime.cpp.o" --no-entry \
        -z stack-size=524288 --export-memory --strip-all -o "$out/power31.wasm"
    node tests/core/power31.mjs dist "$out/power31.wasm"
    for group in naval grid capacitor autofire multi; do
        node "tests/core/${group}31.mjs"
    done
    if [ -n "$archives" ]; then
        node tests/core/yard31.mjs "$archives/yard31/base/dist/game.wasm"
        node tests/core/encounter31.mjs "$archives/integrate30/dist/game.wasm"
        node tests/core/docking31.mjs "$archives/docking31/base/dist/game.wasm"
        node tests/core/steer31.mjs "$archives/capacitor31/dist"
        node tests/core/thrusters31.mjs "$archives/thrusters31/base/dist"
        node tests/core/shields31.mjs "$archives/thrusters31/dist"
        node tests/core/damage31.mjs "$archives/thrusters31/dist/game.wasm" "$archives/steer31/dist/game.wasm"
    else
        echo 'No archive directory specified. Running without external migration fixtures.'
        for group in yard encounter docking steer thrusters shields damage; do
            node "tests/core/${group}31.mjs"
        done
    fi
    node tests/view/stern31.mjs
    node tests/view/multi31.mjs
fi
if [ "$suite" != core ]; then
    for group in stern helm capacitor rudder autofire multi thrusters yard encounter docking damage; do
        sh "tests/view/${group}31-webkit.sh"
    done
fi

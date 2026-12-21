#!/bin/sh
# Run after ./build.sh. "core" uses Node and Zig, "web" uses desktop
# WKWebView on macOS. Pass the archive root (usually build) to include
# imports from previous releases and intermediate campaign formats.
set -eu
cd "$(dirname "$0")"
suite=${1:-all}
archives=${2:-}
case "$suite" in
    all|core|web) ;;
    *) echo 'Usage: ./test-campaign31.sh [all|core|web] [archive-directory]' >&2; exit 2 ;;
esac
for file in dist/game.wasm dist/abi.js dist/index.html; do
    if [ ! -s "$file" ]; then echo 'Run ./build.sh first' >&2; exit 1; fi
done

# Without an archive, keep the same current-build tests and omit just
# the extra import checks. A supplied archive must have every fixture.
campaign_test() {
    name=$1
    shift
    if [ -z "$archives" ]; then set --; fi
    if [ "$name" = shotguns31 ]; then
        # This driver compiles two test-only exports outside dist.
        sh tests/core/shotguns31.sh "$@"
    else
        node "tests/core/$name.mjs" "$@"
    fi
}

if [ "$suite" != web ]; then
    if [ -z "$archives" ]; then
        echo 'No archive directory specified. Running without external migration fixtures.'
    fi
    node tests/catalog29.mjs
    campaign_test local31 "$archives/local31/base/dist/game.wasm"
    campaign_test factions31 "$archives/before18/dist/game.wasm" \
        "$archives/integrate18a/dist/game.wasm" "$archives/integrate21/dist/game.wasm" \
        "$archives/integrate22/dist/game.wasm" "$archives/integrate28/dist/game.wasm" \
        "$archives/integrate30/dist/game.wasm" "$archives/factions31/baseline/dist/game.wasm"
    campaign_test reputation31 "$archives/reputation31/clean/dist/game.wasm"
    campaign_test demand31 "$archives/demand31/rep/dist/game.wasm"
    campaign_test convoy31 "$archives/convoy31/build/pre-convoy31.wasm"
    campaign_test echo31 "$archives/demand31/dist/game.wasm"
    campaign_test salt31 "$archives/echo31/dist/game.wasm"
    campaign_test names31 "$archives/names31/previous/dist/game.wasm"
    campaign_test shotguns31 "$archives/shotguns31/pristine/dist/game.wasm"
    campaign_test raid31 "$archives/raid31/base/dist/game.wasm"
    campaign_test mine31 "$archives/mine31/build/before.wasm"
    campaign_test wards25 "$archives/integrate24/dist/game.wasm"
    campaign_test storyflow29 "$archives/integrate28/dist/game.wasm" "$archives/before18/dist/game.wasm"
    if [ -n "$archives" ]; then
        node tests/core/pressure18.mjs --wasm-only --before "$archives/before18/dist"
    else
        node tests/core/pressure18.mjs --wasm-only
    fi
fi

if [ "$suite" != core ]; then
    for group in local factions reputation demand convoy echo salt names shotguns raid mine; do
        sh "tests/view/${group}31-webkit.sh"
    done
fi

#!/bin/sh
# Exercise the packaged browser release. Optional arguments are the dist
# directories for 17Б.1 and 18А followed by extra district Wasm modules.
set -eu
cd "$(dirname "$0")"
node tests/core/packs18.mjs
node tests/core/encounters20.mjs
node tests/core/fleet22.mjs
node tests/core/irt23.mjs
node tests/core/storyflow29.mjs
node tests/core/landing30.mjs
node tests/core/move30.mjs
node tests/core/salvage30.mjs
for suite in cities18 towns17 ground-mesh formation18 crew crew17 fauna graph19 \
             trade17 start17 stories17 foes17 pressure18 objectiveai20 \
             colonies21 inhabitants21 boarding22 download22 hull23 \
             levels24 pipes24 props24 tempo24; do
    node "tests/view/$suite.mjs"
done
node tests/view/shuttle25.mjs
node tests/core/wards25.mjs
node tests/view/debt25.mjs
node tests/view/shift26.mjs
node tests/view/salvage26.mjs
node tests/view/vessels27.mjs
node tests/view/fixtures27.mjs
for suite in urban28 transit28 ruins28 outskirts28 tower28 war28 risks28 seams28 venues29 cover30; do
    node "tests/view/$suite.mjs"
done
before=${1:-build/before18/dist}
if [ "$#" -gt 0 ] || [ -f "$before/game.wasm" ]; then
    node tests/view/upgrade18.mjs "$before"
    node tests/core/pressure18.mjs --wasm-only --before "$before"
else
    node tests/core/pressure18.mjs --wasm-only
    echo "17Б.1 archive unavailable. To check migration, run $0 /path/to/17Б.1/dist"
fi
if [ "$#" -gt 0 ]; then shift; fi
district=${1:-build/integrate18a/dist}
if [ "$#" -gt 0 ] || [ -f "$district/game.wasm" ]; then
    node tests/view/upgrade18.mjs "$district"
    if [ "$#" -gt 0 ]; then shift; fi
    set -- "$district/game.wasm" "$@"
else
    echo "18А archive unavailable. To check migration, run $0 /path/to/17Б.1/dist /path/to/18А/dist"
fi
node tests/view/layout19.mjs "$@"
./tests/view/webkit.sh
for scene in cities packs formation graph mist pressure market start stories watch nest flagship \
             colonies inhabitants boarding fleet download hull irt \
             levels pipes props tempo shuttle wards debt shift salvage vessels urban transit tower board; do
    ./build/webkit "--$scene"
done

for suite in ruins28 outskirts28 war28 risks28 seams28 storyflow29 landing30 move30 cover30; do
    "./tests/view/$suite-webkit.sh"
done

# Replay the same encounters and planned orders through both UI drivers.
for suite in roleui18 roleart20 district18 approach18 autoturn17 journey17; do
    node "tests/view/$suite.mjs"
done
for scene in roles roleart district approach autoturn; do
    ./build/webkit "--$scene"
done

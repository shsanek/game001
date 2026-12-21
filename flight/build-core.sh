#!/bin/sh
set -eu
cd "$(dirname "$0")"

if [ -z "${ZIG:-}" ]; then
    if command -v zig >/dev/null; then
        ZIG=zig
    elif [ -x /tmp/cocoon-zig/ziglang/zig ]; then
        ZIG=/tmp/cocoon-zig/ziglang/zig
    else
        ZIG="$(python3 -c 'from pathlib import Path; import ziglang; print(Path(ziglang.__file__).with_name("zig"))')"
    fi
fi

mkdir -p build dist
objects=$(mktemp -d build/core.XXXXXX)
trap 'rm -rf "$objects"' EXIT
compile() {
    "$ZIG" c++ -target wasm32-freestanding -c -std=c++17 -O3 \
        -ffreestanding -ffp-contract=off -fno-exceptions -fno-rtti \
        -Icore -o "$objects/$1.o" "$2"
}

compile game core/game.cpp
compile runtime core/runtime.cpp
compile naval31 core/naval31.cpp
set -- "$objects/game.o" "$objects/runtime.o" "$objects/naval31.o"
if [ -f view/view.cpp ] && [ "${CORE_ONLY:-0}" != 1 ]; then
    compile view view/view.cpp
    set -- "$@" "$objects/view.o" --export=draw --export=actionDuration --export=actionCells --export=mesh --export=opaqueCount --export=groundRay --export=drawPortrait --export=drawFitting --export=drawTitle --export=drawYard --export=groundRay --export=drawPort --export=worldView
fi
"$ZIG" wasm-ld "$@" --no-entry -z stack-size=524288 --export-memory --strip-all \
    --export=startNaval --export=startNavalGroup --export=navalOrder --export=navalStep --export=readNaval --export=readPower \
    --export=start --export=startEncounter --export=startBattle --export=restartBattle --export=itemInfo --export=act --export=readGame --export=pick --export=probe \
    --export=startUrban --export=startFormation --export=restartApproach --export=startCampaign --export=startCrew --export=restartEncounter --export=attributeInfo --export=personItem --export=applicantItem --export=traitInfo --export=fitInfo --export=injuryInfo --export=perkInfo --export=exercise --export=voyageAuto \
    --export=hexAt --export=neighbor --export=hexDistance --export=contact --export=sight \
    --export=previewPath --export=routeInfo --export=reactionRisk --export=previewAttack --export=actionInfo --export=previewSkill --export=previewPerk --export=prepareZone \
    --export=setCameraFloor --export=pickScreen --export=pickObject --export=projectHex \
    --export=savePtr --export=saveSize --export=saveCapacity --export=restore --export=restoreCampaign \
    -o "${WASM_OUTPUT:-dist/game.wasm}"
node core/abi.mjs "${ABI_OUTPUT:-dist/abi.js}"

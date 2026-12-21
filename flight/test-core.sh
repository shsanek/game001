#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p build
node tests/core/legacy.mjs
if [ "$#" -eq 0 ]; then
    CORE_ONLY=1 WASM_OUTPUT=build/test-game.wasm ABI_OUTPUT=build/test-abi.js ./build-core.sh
    set -- build/test-game.wasm
else
    node core/abi.mjs build/test-abi.js
fi
# Exercise the release engine. Replays tied to pre-17 dates and battle seeds
# use an explicitly separate ./test-compat16.sh core build.
native_compile() {
    "${CXX:-c++}" -std=c++17 -Wall -Wextra -Wpedantic -Werror -O2 -ffp-contract=off -Icore "$@"
}
native_compile -c core/game.cpp -o build/test-engine.o
native_compile -c core/naval31.cpp -o build/test-naval.o
native_compile build/test-engine.o build/test-naval.o tests/core/replay.cpp tests/core/field.cpp -o build/core-replay
build/core-replay build/native.snapshot build/field.snapshot
node tests/core/wasm.mjs "$1"
native_compile build/test-engine.o build/test-naval.o tests/core/movement.cpp -o build/movement
build/movement
node tests/core/movement.mjs "$1"
for suite in hit actionbar damage pirates morale gear maps battlelands roster growth perks injuries debrief campaign intercept clock17 risk17 trade17 stories17 crew17 start17 foes17 autoturn17; do
    case "$suite" in
        *17) binary="build/test-$suite" ;;
        *) binary="build/$suite" ;;
    esac
    if [ "$suite" = autoturn17 ]; then
        native_compile build/test-naval.o "tests/core/$suite.cpp" -o "$binary"
    else
        native_compile build/test-engine.o build/test-naval.o "tests/core/$suite.cpp" -o "$binary"
    fi
    "$binary"
    node "tests/core/$suite.mjs" "$1"
done
node tests/core/advances17.mjs "$1"

#!/bin/sh
# Explicit historical integration traces. Their battle seeds, dates and route
# lengths are frozen, including the SHA-256 of voyage16's original commands.
# Neither the fixture compiler nor its packer can overwrite the release.
set -eu
cd "$(dirname "$0")"
case "${1:-}" in
    core|view) suite="$1";;
    *) echo "Use ./test-compat16.sh core or ./test-compat16.sh view" >&2; exit 1;;
esac
root="build/compat16-$suite"
mkdir -p "$root/build" "$root/snapshots"
cp -R build.sh build-core.sh core web view tests data "$root/"
echo "Historical movement, encounters and dates only · $root"
printf '#define ASTERA_16 1\n' >"$root/core/pace.h"
cat core/pace.h >>"$root/core/pace.h"
cd "$root"
./build.sh
if [ "$suite" = core ]; then
    cp dist/abi.js build/test-abi.js
    native_compile() {
        "${CXX:-c++}" -std=c++17 -Wall -Wextra -Wpedantic -Werror -O2 -ffp-contract=off -Icore "$@"
    }
    native_compile -c core/game.cpp -o build/test-engine.o
    native_compile -c core/naval31.cpp -o build/test-naval.o
    for test in galaxy jobs economy goods itemskills hire workshop studies hull ward yard ground fauna save15 origins voyage16; do
        native_compile build/test-engine.o build/test-naval.o "tests/core/$test.cpp" -o "build/$test"
        "build/$test"
        node "tests/core/$test.mjs" dist/game.wasm
    done
else
    if [ "$(uname -s)" = Darwin ]; then
        "${CXX:-c++}" -std=c++17 -O2 -Wall -Wextra -Wpedantic tests/view/render.cpp \
          -o build/render -framework OpenGL -framework CoreGraphics -framework ImageIO -framework CoreFoundation
    fi
    "${CXX:-c++}" -std=c++17 -O2 -Wall -Wextra -Wpedantic -Werror -ffp-contract=off \
      core/game.cpp core/naval31.cpp view/view.cpp tests/view/yard.cpp -o build/yard-view
    build/yard-view >build/yard-view.txt
    for test in itemskills outfit motion-frames stellar wide-frames jobs jobs-frames port-frames kit looks workshop studies hull ward yard yard-frames ground faunaview ground-orbital save15; do
        node "tests/view/$test.mjs"
    done
fi

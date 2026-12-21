#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p build snapshots
if [ "$(uname -s)" = Darwin ]; then
    "${CXX:-c++}" -std=c++17 -O2 -Wall -Wextra -Wpedantic tests/view/render.cpp \
      -o build/render -framework OpenGL -framework CoreGraphics -framework ImageIO -framework CoreFoundation
fi
"${CXX:-c++}" -std=c++17 -O2 -Wall -Wextra -Wpedantic -Werror -ffp-contract=off \
  core/game.cpp core/naval31.cpp tests/view/flight.cpp -o build/flight-replay
build/flight-replay build/orbit.snapshot
# Only the packaged release. Run ./test-compat16.sh view separately for the
# older frame scripts whose encounters use pre-17 dates and seeds.
node tests/view/frame.mjs
node tests/view/tactical.mjs
node tests/view/turns.mjs
node tests/view/actionbar.mjs
node tests/view/fightux.mjs
node tests/view/maps.mjs
node tests/view/gear.mjs
node tests/view/crew.mjs
node tests/view/growth.mjs
node tests/view/perks.mjs
node tests/view/debrief.mjs
node tests/view/campaign.mjs
node tests/view/intercept.mjs
node tests/view/intercept-frames.mjs
node tests/view/world-visibility.mjs
node tests/view/world-frames.mjs
node tests/view/ship-frames.mjs
node tests/view/figures-frames.mjs
node tests/view/stage.mjs
node tests/view/stage-frames.mjs
node tests/view/motion.mjs
node tests/view/stride.mjs
node tests/view/stellar-frames.mjs

node tests/view/wide.mjs
node tests/view/economy.mjs
node tests/view/hire.mjs
node tests/view/exchange.mjs
node tests/view/fauna.mjs
"${CXX:-c++}" -std=c++17 -O2 -Wall -Wextra -Wpedantic -Werror -ffp-contract=off \
  core/game.cpp core/naval31.cpp view/view.cpp tests/view/ground.cpp -o build/ground-view
build/ground-view >build/ground-view.txt
node tests/view/ground-frames.mjs
node tests/view/ground-mesh.mjs
node tests/view/sphere.mjs

node tests/view/origins.mjs
node tests/view/clock17.mjs
node tests/view/risk17.mjs
node tests/view/trade17.mjs
node tests/view/stories17.mjs
node tests/view/crew17.mjs
node tests/view/start17.mjs
node tests/view/foes17.mjs
node tests/view/towns17.mjs
node tests/view/autoturn17.mjs
node tests/view/advances17.mjs
node tests/view/journey17.mjs

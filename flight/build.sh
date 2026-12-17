#!/bin/sh
set -eu
cd "$(dirname "$0")"
./build-core.sh
node web/pack.mjs

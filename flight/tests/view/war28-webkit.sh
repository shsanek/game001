#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build snapshots
# Reuse the common offscreen, nonpersistent WebKit driver and slot checks.
sed -e 's/@"urban28-webkit"/@"war28-webkit"/' tests/view/webkit.m |
    clang -x objective-c -fobjc-arc -Wall -Wextra -Werror \
    -framework WebKit -framework AppKit - -o build/war28-webkit
build/war28-webkit --urban

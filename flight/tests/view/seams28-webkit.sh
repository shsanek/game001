#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build snapshots
sed 's/@"vessels27-webkit"/@"seams28-webkit"/' tests/view/webkit.m | \
    clang -x objective-c -fobjc-arc -Wall -Wextra -Werror -framework WebKit -framework AppKit - -o build/seams28-webkit
build/seams28-webkit --vessels

#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build snapshots
# Use the common nonpersistent WKWebView driver with a private scene
# list. Each new view runs one campaign and the three training areas.
sed -e 's/@"urban28-webkit"/@"ruins28-webkit"/' \
    -e '/NSArray \*trips = /a\
    if ([scenario isEqualToString:@"--urban"]) trips = @[@"front", @"empty", @"yards"];
' tests/view/webkit.m | clang -x objective-c -fobjc-arc -Wall -Wextra -Werror \
    -framework WebKit -framework AppKit - -o build/ruins28-webkit
build/ruins28-webkit --urban

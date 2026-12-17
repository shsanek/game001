#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build snapshots
# Use the common WKWebView reload checks for an itinerary ending in orbit.
clang -fobjc-arc -Wall -Wextra -Werror -framework WebKit -framework AppKit \
    -x objective-c -o build/storyflow29-webkit - <<'OBJC'
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wreturn-type"
#define main webkitMain
#include "tests/view/webkit.m"
#undef main
#pragma clang diagnostic pop
int main(void){
    [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyProhibited];
    @autoreleasepool {run(612,672,@"--wards",@"storyflow29-webkit",@"");}
    @autoreleasepool {run(1440,900,@"--wards",@"storyflow29-webkit",@"");}
}
OBJC
build/storyflow29-webkit

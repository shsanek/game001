#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build snapshots
# Reuse the nonpersistent view, screenshot and reload checks in webkit.m.
# Run each order in a separate session so each starts with an empty slot.
clang -fobjc-arc -Wall -Wextra -Werror -framework WebKit -framework AppKit \
    -x objective-c -o build/outskirts28-webkit - <<'OBJC'
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wreturn-type"
#define main webkitMain
#include "tests/view/webkit.m"
#undef main
#pragma clang diagnostic pop
int main(void){
    [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyProhibited];
    for(NSString *kind in @[@"farm",@"works",@"irt"]){
        @autoreleasepool {run(612,672,@"--outskirts",@"outskirts28-webkit",kind);}
        @autoreleasepool {run(1440,900,@"--outskirts",@"outskirts28-webkit",kind);}
    }
}
OBJC
build/outskirts28-webkit

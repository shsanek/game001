#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build snapshots
clang -fobjc-arc -Wall -Wextra -Werror -framework WebKit -framework AppKit \
    -x objective-c -o build/rudder31-webkit - <<'OBJC'
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wreturn-type"
#define main webkitMain
#include "tests/view/webkit.m"
#undef main
#pragma clang diagnostic pop
int main(void){
    [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyProhibited];
    @autoreleasepool {run(1440,900,@"--encounter",@"rudder31-webkit",nil);}
    @autoreleasepool {run(1280,800,@"--encounter",@"rudder31-webkit",nil);}
}
OBJC
build/rudder31-webkit

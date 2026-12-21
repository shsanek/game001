#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build snapshots
clang -fobjc-arc -Wall -Wextra -Werror -framework WebKit -framework AppKit \
    -x objective-c -o build/factions31-webkit - <<'OBJC'
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wreturn-type"
#define main webkitMain
#include "tests/view/webkit.m"
#undef main
#pragma clang diagnostic pop
int main(void){
    [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyProhibited];
    for(NSString *trip in @[@"ports",@"radio",@"raid"]){
        @autoreleasepool {run(1440,900,@"--factions",@"factions31-webkit",trip);}
        @autoreleasepool {run(1280,800,@"--factions",@"factions31-webkit",trip);}
    }
}
OBJC
build/factions31-webkit

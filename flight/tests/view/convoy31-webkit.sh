#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build snapshots
clang -fobjc-arc -Wall -Wextra -Werror -framework WebKit -framework AppKit \
    -x objective-c -o build/convoy31-webkit - <<'OBJC'
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wreturn-type"
#define main webkitMain
#include "tests/view/webkit.m"
#undef main
#pragma clang diagnostic pop
int main(void){
    [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyProhibited];
    for (NSString *branch in @[@"crash",@"mine",@"filters",@"proof"]) {
        @autoreleasepool {run(1440,900,@"--wards",@"convoy31-webkit",branch);}
        @autoreleasepool {run(1280,800,@"--wards",@"convoy31-webkit",branch);}
    }
}
OBJC
build/convoy31-webkit

#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build snapshots
clang -fobjc-arc -Wall -Wextra -Werror -framework WebKit -framework AppKit \
    -x objective-c -o build/landing30-webkit - <<'OBJC'
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wreturn-type"
#define main webkitMain
#include "tests/view/webkit.m"
#undef main
#pragma clang diagnostic pop
int main(void){
    [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyProhibited];
    for(NSString *trip in @[@"enroute", @"landed"]){
      @autoreleasepool {run(612,672,@"--board",@"board29-webkit",trip);}
      @autoreleasepool {run(1440,900,@"--board",@"board29-webkit",trip);}
    }
    for(NSString *trip in @[@"copy",@"cargo",@"tower"]){
      @autoreleasepool {run(390,844,@"--board",@"board29-webkit",trip);}
    }
}
OBJC
build/landing30-webkit

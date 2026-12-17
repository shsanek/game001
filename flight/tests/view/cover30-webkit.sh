#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build snapshots
clang -fobjc-arc -Wall -Wextra -Werror -framework WebKit -framework AppKit \
    -x objective-c -o build/cover30-webkit - <<'OBJC'
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wreturn-type"
#define main webkitMain
#include "tests/view/webkit.m"
#undef main
#pragma clang diagnostic pop
int main(int argc, const char* argv[]){
    [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyProhibited];
    NSArray *trips=argc==2 && [@(argv[1]) isEqual:@"--before"] ? @[@"before"] : @[@"after",@"duel"];
    for(NSString *trip in trips){
        @autoreleasepool {run(612,672,@"--cover",@"cover30-webkit",trip);}
        @autoreleasepool {run(1440,900,@"--cover",@"cover30-webkit",trip);}
    }
}
OBJC
build/cover30-webkit "$@"

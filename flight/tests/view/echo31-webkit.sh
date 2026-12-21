#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build snapshots
clang -fobjc-arc -Wall -Wextra -Werror -framework WebKit -framework AppKit \
    -x objective-c -o build/echo31-webkit - <<'OBJC'
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wreturn-type"
#define main webkitMain
#include "tests/view/webkit.m"
#undef main
#pragma clang diagnostic pop
int main(int argc, const char **argv){
    [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyProhibited];
    for(NSString *trip in @[@"air",@"tape",@"papers",@"late",@"debt25",@"storyflow29"]){
        if(argc>1 && ![trip isEqualToString:@(argv[1])])continue;
        NSString *suite=[trip isEqualToString:@"storyflow29"]?@"storyflow29-webkit":
            [trip isEqualToString:@"debt25"]?@"debt25-webkit":@"echo31-webkit";
        @autoreleasepool {run(1440,900,@"--board",suite,trip);}
        @autoreleasepool {run(1280,800,@"--board",suite,trip);}
    }
}
OBJC
build/echo31-webkit "$@"

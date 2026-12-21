#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build snapshots
clang -fobjc-arc -Wall -Wextra -Werror -framework WebKit -framework AppKit \
    -x objective-c -o build/salt31-webkit - <<'OBJC'
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wreturn-type"
#define main webkitMain
#include "tests/view/webkit.m"
#undef main
#pragma clang diagnostic pop
int main(int argc, const char **argv){
    [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyProhibited];
    for(NSString *trip in @[@"cold",@"boxes",@"reserve",@"return",@"split",@"supply"]){
        if(argc>1 && ![trip isEqualToString:@(argv[1])])continue;
        NSString *suite=[@[@"return",@"split",@"supply"] containsObject:trip]?@"wards25-webkit":@"salt31-webkit";
        @autoreleasepool {run(1440,900,@"--wards",suite,trip);}
        @autoreleasepool {run(1280,800,@"--wards",suite,trip);}
    }
}
OBJC
build/salt31-webkit "$@"

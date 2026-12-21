#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build snapshots
clang -fobjc-arc -Wall -Wextra -Werror -framework WebKit -framework AppKit \
    -x objective-c -o build/autofire31-webkit - <<'OBJC'
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wreturn-type"
#define main webkitMain
#include "tests/view/webkit.m"
#undef main
#pragma clang diagnostic pop

static void testAuto(int width,int height) {
    WKWebViewConfiguration *cfg=[WKWebViewConfiguration new];
    cfg.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
    WKWebView *web=[[WKWebView alloc] initWithFrame:NSMakeRect(0,0,width,height) configuration:cfg];
    NSURL *url=[NSURL fileURLWithPath:@"dist/index.html"].absoluteURL;
    NSString *script=[NSString stringWithContentsOfFile:@"tests/view/autofire31-webkit.js" encoding:NSUTF8StringEncoding error:NULL];
    check(script!=nil,@"test script");
    [web loadFileURL:url allowingReadAccessToURL:url];
    void (^ready)(void)=^{
        waitUntil(^BOOL{return !web.loading && [web.URL isEqual:url];});
        js(web,script);
    };
    ready();
    WKSnapshotConfiguration *cfgShot=[WKSnapshotConfiguration new];
    cfgShot.snapshotWidth=@(width/js(web,@"devicePixelRatio").doubleValue);
    NSString *(^test)(int,NSString *)=^NSString *(int count,NSString *phase){
        return js(web,[NSString stringWithFormat:@"window.auto31(%d,'%@')",count,phase]);
    };
    NSString *manual=nil;
    for(int count=1;count<=3;++count) {
        NSString *state=test(count,@"begin");
        if(count==1)manual=js(web,@"localStorage.getItem('astera.stellar.manual')");
        [web reload];
        ready();
        NSString *restored=test(count,@"load");
        check([restored isEqualToString:state],@[state,restored]);
        check([js(web,@"localStorage.getItem('astera.stellar.manual')") isEqualToString:manual],@"manual slot changed");
        if(count==3)snapshot(web,cfgShot,@{@"name":@"salvo"},@"autofire31");
        test(count,@"continue");
        printf("%d 1x%d reload OK\n",width,count);
    }
    for(NSString *label in @[@"triple",@"cloak",@"energy"]){
        test([label isEqualToString:@"energy"]?1:3,label);
        snapshot(web,cfgShot,@{@"name":label},@"autofire31");
    }
    test(1,@"done");
}
int main(void){
    [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyProhibited];
    @autoreleasepool {testAuto(1440,900);}
    @autoreleasepool {testAuto(1280,800);}
}
OBJC
build/autofire31-webkit

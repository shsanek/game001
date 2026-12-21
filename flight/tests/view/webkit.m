// macOS only. No NSWindow, browser profile, screen capture or event injection.
// Load one local file in a new, nonpersistent web view at each viewport size.
#import <AppKit/AppKit.h>
#import <WebKit/WebKit.h>

static void check(BOOL condition, id reason) {
    if (!condition) {
        fprintf(stderr, "WebKit: %s\n", [[reason description] UTF8String]);
        exit(1);
    }
}

static void waitUntil(BOOL (^ready)(void)) {
    NSDate *deadline = [NSDate dateWithTimeIntervalSinceNow:20];
    while (!ready()) {
        check(deadline.timeIntervalSinceNow > 0, @"timeout");
        [NSRunLoop.currentRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:.01]];
    }
}

static NSString *js(WKWebView *view, NSString *script) {
    __block NSString *result;
    [view evaluateJavaScript:script completionHandler:^(id value, NSError *error) {
        check(!error, error);
        result = [value description] ?: @"";
    }];
    waitUntil(^BOOL{ return result != nil; });
    return result;
}

static NSDictionary *nextScene(WKWebView *view) {
    __block BOOL done = NO;
    __block NSDictionary *scene;
    [view callAsyncJavaScript:@"return await window.uiTest()" arguments:@{} inFrame:nil
               inContentWorld:WKContentWorld.pageWorld completionHandler:^(id value, NSError *error) {
        check(!error, error);
        if (value != NSNull.null) scene = value;
        done = YES;
    }];
    waitUntil(^BOOL{ return done; });
    return scene;
}

static CGFloat contrast(NSBitmapImageRep *bitmap, NSRect area, NSInteger step) {
    CGFloat lo = 1, hi = 0;
    for (NSInteger y = ceil(NSMinY(area)); y < NSMaxY(area); y += step) {
        for (NSInteger x = ceil(NSMinX(area)); x < NSMaxX(area); x += step) {
            NSColor *color = [[bitmap colorAtX:x y:y] colorUsingColorSpace:NSColorSpace.sRGBColorSpace];
            lo = MIN(lo, color.greenComponent);
            hi = MAX(hi, color.greenComponent);
        }
    }
    return hi - lo;
}

static void snapshot(WKWebView *view, WKSnapshotConfiguration *config, NSDictionary *scene, NSString *prefix) {
    NSString *name = scene[@"name"];
    __block BOOL done = NO;
    [view takeSnapshotWithConfiguration:config completionHandler:^(NSImage *image, NSError *error) {
        check(image != nil, error);
        NSBitmapImageRep *bitmap = [[NSBitmapImageRep alloc] initWithData:image.TIFFRepresentation];
        NSInteger w = bitmap.pixelsWide, h = bitmap.pixelsHigh;
        check(w == view.bounds.size.width && h == view.bounds.size.height, @"unexpected image size");
        check(contrast(bitmap, view.bounds, 24) > .3, @"blank snapshot");
        for (NSArray<NSNumber *> *r in scene[@"portraits"]) {
            NSRect frame = NSMakeRect(r[0].doubleValue, r[1].doubleValue, r[2].doubleValue, r[3].doubleValue);
            NSRect area = NSInsetRect(frame, NSWidth(frame)*.22, NSHeight(frame)*.22);
            check(NSContainsRect(view.bounds, area), @"portrait outside viewport");
            check(contrast(bitmap, area, MAX(1, (NSInteger)(NSWidth(area)/16))) > .07,
                  [NSString stringWithFormat:@"blank portrait in %@ at %@", name, NSStringFromRect(frame)]);
        }
        // Frames prefixed by _ flush pending WebKit layout and focus changes
        // without keeping duplicates of the same view in snapshots/.
        if (![name hasPrefix:@"_"]) {
            NSString *path = [NSString stringWithFormat:@"snapshots/%@-%@-%ld.png", prefix, name, (long)w];
            NSData *png = [bitmap representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
            check([png writeToFile:path atomically:YES], path);
        }
        done = YES;
    }];
    waitUntil(^BOOL{ return done; });
}

static void run(int width, int height, NSString *scenario, NSString *suite, NSString *packTrip) {
    BOOL measure = [scenario isEqualToString:@"--measure"];
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    config.websiteDataStore = WKWebsiteDataStore.nonPersistentDataStore;
    WKWebView *web = [[WKWebView alloc] initWithFrame:NSMakeRect(0,0,width,height) configuration:config];
    NSURL *url = [NSURL fileURLWithPath:@"dist/index.html"].absoluteURL;
    NSString *bench = nil;
    if (measure) {
        NSError *error = nil;
        bench = [NSString stringWithContentsOfFile:@"tests/view/webkit-bench.js"
                                         encoding:NSUTF8StringEncoding error:&error];
        check(bench != nil, error);
    }
    NSTimeInterval start = NSProcessInfo.processInfo.systemUptime;
    [web loadFileURL:url allowingReadAccessToURL:url];
    waitUntil(^BOOL{ return !web.loading && web.URL; });
    check([web.URL isEqual:url], web.URL);
    if (measure) {
        js(web, bench);
        NSString *title = js(web, @"window.uiBench('title')");
        printf("WebKit load to synced title %.1f ms %s\n",
               (NSProcessInfo.processInfo.systemUptime - start) * 1000, title.UTF8String);
    }
    NSError *error = nil;
    if ([suite isEqualToString:@"foes17-webkit"])
        js(web, [NSString stringWithFormat:@"window.expedition='%@'", [scenario substringFromIndex:2]]);
    if (packTrip.length)
        js(web, [NSString stringWithFormat:@"window.packTrip='%@'", packTrip]);
    NSString *prefix = suite ? [suite componentsSeparatedByString:@"-"].firstObject : @"ui";
    NSString *path = [NSString stringWithFormat:@"tests/view/%@.js", suite ?: @"webkit"];
    NSString *script = [NSString stringWithContentsOfFile:path encoding:NSUTF8StringEncoding error:&error];
    check(script != nil, error);
    if ([suite isEqualToString:@"damage31-webkit"]) {
        NSString *flights = [NSString stringWithContentsOfFile:@"tests/view/damage31-flights.json"
                                                   encoding:NSUTF8StringEncoding error:&error];
        check(flights != nil, error);
        js(web, [NSString stringWithFormat:@"const flights31=%@; void 0", flights]);
    }
    if ([script containsString:@"signedJob31("]) {
        NSString *saves = [NSString stringWithContentsOfFile:@"tests/view/demand31-saves.json"
                                                  encoding:NSUTF8StringEncoding error:&error];
        NSString *reader = [NSString stringWithContentsOfFile:@"tests/view/signed31.js"
                                                   encoding:NSUTF8StringEncoding error:&error];
        check(saves && reader, error);
        js(web, [NSString stringWithFormat:@"const jobSaves31=%@;\n%@", saves, reader]);
    }
    if ([script containsString:@"signedHunt31("]) {
        NSString *saves = [NSString stringWithContentsOfFile:@"tests/view/patrol31-saves.json"
                                                  encoding:NSUTF8StringEncoding error:&error];
        NSString *reader = [NSString stringWithContentsOfFile:@"tests/view/patrol31.js"
                                                   encoding:NSUTF8StringEncoding error:&error];
        check(saves && reader, error);
        js(web, [NSString stringWithFormat:@"const patrolSaves31=%@;\n%@", saves, reader]);
    }
    if ([script containsString:@"signedDistrict28("]) {
        NSString *saves = [NSString stringWithContentsOfFile:@"tests/view/urban28-saves.json"
                                                  encoding:NSUTF8StringEncoding error:&error];
        check(saves != nil, error);
        NSString *reader = [NSString stringWithContentsOfFile:@"tests/view/signed28.js"
                                                   encoding:NSUTF8StringEncoding error:&error];
        check(reader != nil, error);
        js(web, [NSString stringWithFormat:@"const saves28=%@;\n%@", saves, reader]);
    }
    if ([script containsString:@"storyPlay29("] || [script containsString:@"dock31("]) {
        NSString *helper = [NSString stringWithContentsOfFile:@"tests/view/story-play29.js"
                                                   encoding:NSUTF8StringEncoding error:&error];
        check(helper != nil, error);
        js(web, [helper stringByAppendingString:@"\nvoid 0"]);
    }
    js(web, script);
    WKSnapshotConfiguration *shot = [WKSnapshotConfiguration new];
    // WKSnapshotConfiguration sizes are in points. Output one pixel per CSS pixel.
    shot.snapshotWidth = @(width / js(web, @"devicePixelRatio").doubleValue);
    printf("WebKit %d×%d", width, height);
    for (;;) @autoreleasepool {
        NSDictionary *scene = nextScene(web);
        if (!scene) break;
        NSString *name = scene[@"name"];
        check([name rangeOfString:@"[^a-z_-]" options:NSRegularExpressionSearch].location == NSNotFound, name);
        printf(" %s", name.UTF8String);
        fflush(stdout);
        snapshot(web, shot, scene, prefix);
        if (measure && ([name isEqualToString:@"globe"] || [name isEqualToString:@"fight"])) {
            NSString *call = [NSString stringWithFormat:@"window.uiBench('%@')",name];
            printf("\n%s\n", js(web, call).UTF8String);
        }
    }
    // Reload inside this same ephemeral WebView. Both storage slots should
    // survive a document reload, and neither should reach the next test.
    NSString *battle = @"[read(F.SELECTED),read(F.ROUND),$('details').innerText].join('|')";
    // Campaign trips can finish outside battle. Compare the active state
    // instead of text left in a hidden tactical panel by a concluded battle.
    if ([scenario isEqualToString:@"--stories"] || [scenario isEqualToString:@"--debt"])
        battle=@"[read(F.SELECTED),read(F.ROUND),read(F.SCENARIO),read(F.DOCKED),read(F.GROUND_PLANET),"
                "read(F.CREDITS),read(F.REWARDS),storyRead(F.STORY_PHASE,F.STORY_CONVOY),storyRead(F.STORY_PHASE,F.STORY_SHAFT),"
                "storyRead(F.STORY_PHASE,F.STORY_DEBT),storyRead(F.DEBT_BALANCE,F.STORY_DEBT)].join('|')";
    if ([scenario isEqualToString:@"--wards"])
        battle=@"[read(F.DOCKED),read(F.ROSTER_COUNT),read(F.REWARDS),storyRead(F.STORY_PHASE,F.STORY_WARDS),storyRead(F.CLINIC_BEDS,F.STORY_WARDS)].join('|')";
    if ([scenario isEqualToString:@"--board"])
        battle=@"[read(F.DOCKED),read(F.ROSTER_COUNT),read(F.CREDITS),read(F.REWARDS),game.readGame(F.JOB,-1,F.JOB_ID)].join('|')";
    if ([scenario isEqualToString:@"--hull"])
        battle=@"[read(F.SELECTED),read(F.ROUND),hullStatus(F.HULL_HP),hullStatus(F.HULL_BILL),read(F.CREDITS)].join('|')";
    // On the wreck a patrol may act first. In that case the selection panel
    // is hidden and can still contain a pilot from the previous exercise.
    if ([scenario isEqualToString:@"--vessels"])
        battle=@"[read(F.SELECTED),read(F.ROUND),read(F.ACTIVE),read(F.FOCUS),read(F.AUTOMATIC),read(F.DECK_MODEL),"
                "$('details').hidden,read(F.AUTOMATIC)?$('round').innerText:$('details').innerText].join('|')";
    NSString *bytes = @"new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).join(',')";
    NSString *expected = js(web, battle);
    NSString *campaign = js(web, bytes);
    NSString *manual = js(web, @"localStorage.getItem('astera.stellar.manual')");
    [web reload];
    waitUntil(^BOOL{ return !web.loading && web.URL; });
    check([web.URL isEqual:url], web.URL);
    check([js(web, @"$('titleScreen').open && !$('titleContinue').disabled && !$('titleSlots').hidden") boolValue],
          @"missing campaign after reload");
    check([js(web, @"$('titleSlots').click(); !$('slotLoad').disabled && !$('slotSave').disabled") boolValue],
          @"unavailable manual slot after reload");
    js(web, @"$('slotBack').click(); $('titleContinue').click(); paint(); void 0");
    check([js(web, battle) isEqualToString:expected], @"lost battle selection after reload");
    check([js(web, bytes) isEqualToString:campaign], @"campaign bytes changed on reload");
    check([js(web, @"localStorage.getItem('astera.stellar.manual')") isEqualToString:manual],
          @"manual slot changed on reload");
    puts(" reload OK");
}

int main(int argc, const char *argv[]) {
    NSString *scenario = argc == 2 ? @(argv[1]) : @"";
    NSDictionary *suites = @{@"--board": @"board29-webkit", @"--tower": @"tower28-webkit", @"--transit": @"transit28-webkit", @"--urban": @"urban28-webkit", @"--vessels": @"vessels27-webkit", @"--shift": @"shift26-webkit", @"--wards": @"wards25-webkit", @"--debt": @"debt25-webkit", @"--salvage": @"salvage26-webkit", @"--shuttle": @"shuttle25-webkit",
                         @"--tempo": @"tempo24-webkit", @"--levels": @"levels24-webkit", @"--irt": @"irt23-webkit", @"--hull": @"hull23-webkit", @"--boarding": @"boarding22-webkit", @"--fleet": @"fleet22-webkit", @"--colonies": @"colonies21-webkit", @"--market": @"market17", @"--stories": @"stories17-webkit",
                         @"--start": @"start17-webkit", @"--autoturn": @"autoturn17-webkit",
                         @"--watch": @"foes17-webkit",
                         @"--nest": @"foes17-webkit", @"--flagship": @"foes17-webkit",
                         @"--roleart": @"roleart20-webkit",
                         @"--download": @"download22-webkit", @"--pipes": @"pipes24-webkit", @"--props": @"props24-webkit",
                         @"--inhabitants": @"inhabitants21-webkit",
                         @"--roles": @"roleui18-webkit", @"--pressure": @"pressure18-webkit",
                         @"--cities": @"cities18-webkit", @"--formation": @"formation18-webkit",
                         @"--packs": @"packs18-webkit",
                         @"--mist": @"mist19-webkit", @"--graph": @"graph19-webkit",
                         @"--district": @"district18-webkit", @"--approach": @"approach18-webkit"};
    check(argc <= 2 && (!scenario.length || [scenario isEqualToString:@"--measure"] || suites[scenario]),
          @"usage: webkit.sh [--board|--tower|--transit|--urban|--vessels|--shift|--wards|--debt|--shuttle|--salvage|--measure|--tempo|--levels|--irt|--hull|--boarding|--fleet|--colonies|--market|--start|--stories|--watch|--nest|--flagship|--autoturn|--roles|--roleart|--pipes|--props|--download|--inhabitants|--pressure|--district|--approach|--cities|--formation|--packs|--mist|--graph]");
    [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyProhibited];
    NSArray *trips = [scenario isEqualToString:@"--packs"] ? @[@"call", @"dome", @"pollen", @"twin"] : @[@""];
    if ([scenario isEqualToString:@"--board"]) trips = @[@"copy", @"cargo", @"tower"];
    if ([scenario isEqualToString:@"--salvage"]) trips = @[@"zero", @"intercept", @"dropped", @"sweep", @"pact", @"core"];
    if ([scenario isEqualToString:@"--shift"]) trips = @[@"master", @"workshop"];
    if ([scenario isEqualToString:@"--shuttle"]) trips = @[@"cargo", @"flight"];
    if ([scenario isEqualToString:@"--wards"]) trips = @[@"return", @"split", @"supply"];
    if ([scenario isEqualToString:@"--download"]) trips = @[@"copy", @"pause"];
    if ([scenario isEqualToString:@"--inhabitants"]) trips = @[@"mine", @"port", @"deck"];
    if ([scenario isEqualToString:@"--irt"]) trips = @[@"defence", @"assault", @"ward"];
    if ([scenario isEqualToString:@"--hull"]) trips = @[@"repair", @"loss"];
    if ([scenario isEqualToString:@"--boarding"]) trips = @[@"pursuit", @"incoming"];
    if ([scenario isEqualToString:@"--fleet"]) trips = @[@"needle", @"mantle"];
    for (NSString *trip in trips) {
        @autoreleasepool {
            run(612, 672, scenario, suites[scenario], trip);
        }
        @autoreleasepool {
            run(1440, 900, scenario, suites[scenario], trip);
        }
    }
}

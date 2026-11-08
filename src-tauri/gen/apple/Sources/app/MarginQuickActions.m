// What can launch Margin on iOS besides its icon — Home-screen quick actions
// (touch and hold the icon: New Document and Search, declared in
// Info.ios.plist) and margin:// links — handed to the page as margin:// links.
//
// With the UIScene lifecycle iOS hands a chosen quick action to the scene
// delegate — at launch in the connection options of
// scene:willConnectToSession:options:, later through
// windowScene:performActionForShortcutItem:completionHandler:. The scene
// delegate is Tauri's (tao's TaoSceneDelegate) and handles neither, so when
// launching finishes — the class is registered by then, and no scene has
// connected — this teaches it both (and, at launch, passes on a margin://
// link from the connection options, which tao drops). Each turns the action into a margin://
// link, which the page checks and carries out like any other
// (src/app/urlLinks.ts). If tao renames the class, quick actions do nothing;
// nothing else is touched.

#import <UIKit/UIKit.h>
#import <objc/runtime.h>

static NSString *const kNewDocument = @"engineer.riteshrana.margin.new";
static NSString *const kSearch = @"engineer.riteshrana.margin.search";

/// The margin:// link for a quick action, or nil for one Margin doesn't know.
static NSURL *MarginLinkForShortcut(UIApplicationShortcutItem *item) {
  if ([item.type isEqualToString:kNewDocument]) return [NSURL URLWithString:@"margin://new?text="];
  if ([item.type isEqualToString:kSearch]) return [NSURL URLWithString:@"margin://search"];
  return nil;
}

static void MarginOpenLink(NSURL *url, NSTimeInterval delay) {
  if (!url) return;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(delay * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
    [[UIApplication sharedApplication] openURL:url options:@{} completionHandler:nil];
  });
}

// windowScene:performActionForShortcutItem:completionHandler: — Margin was already running.
static void MarginPerformShortcut(id self, SEL _cmd, UIWindowScene *scene, UIApplicationShortcutItem *item,
                                  void (^completion)(BOOL)) {
  NSURL *url = MarginLinkForShortcut(item);
  MarginOpenLink(url, 0);
  if (completion) completion(url != nil);
}

// scene:willConnectToSession:options: — Margin was launched by the quick action.
typedef void (*WillConnectIMP)(id, SEL, UIScene *, UISceneSession *, UISceneConnectionOptions *);
static WillConnectIMP originalWillConnect = NULL;

static void MarginWillConnect(id self, SEL _cmd, UIScene *scene, UISceneSession *session, UISceneConnectionOptions *options) {
  if (originalWillConnect) originalWillConnect(self, _cmd, scene, session, options);
  // Tauri is ready once the scene has connected (tao starts the app then). A link
  // re-opened now reaches it as a running app's link, which the deep-link plugin keeps
  // for the page (getCurrent) until the page listens.
  MarginOpenLink(MarginLinkForShortcut(options.shortcutItem), 0.5);
  // Launched by a margin:// link: tao drops links in the connection options, so hand it on the same way.
  for (UIOpenURLContext *context in options.URLContexts) MarginOpenLink(context.URL, 0.5);
}

static void MarginTeachSceneDelegate(Class cls) {
  SEL perform = @selector(windowScene:performActionForShortcutItem:completionHandler:);
  if (!class_respondsToSelector(cls, perform)) {
    class_addMethod(cls, perform, (IMP)MarginPerformShortcut, "v@:@@@?");
  }
  Method connect = class_getInstanceMethod(cls, @selector(scene:willConnectToSession:options:));
  if (connect) originalWillConnect = (WillConnectIMP)method_setImplementation(connect, (IMP)MarginWillConnect);
}

__attribute__((constructor)) static void MarginInstallQuickActions(void) {
  [[NSNotificationCenter defaultCenter] addObserverForName:UIApplicationDidFinishLaunchingNotification object:nil queue:nil usingBlock:^(NSNotification *note) {
    Class cls = NSClassFromString(@"TaoSceneDelegate");
    if (cls) MarginTeachSceneDelegate(cls);
  }];
}

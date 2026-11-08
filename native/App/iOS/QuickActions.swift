import MarginKit
import UIKit

/// Home-screen quick actions (touch and hold Margin's icon): New Document and Search, declared in
/// Info.plist. They reach the app as margin:// links through the router, when Margin is running
/// (`windowScene(_:performActionFor:)`) or launched by one (the connection options).
final class MarginAppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: session.role)
        configuration.delegateClass = MarginSceneDelegate.self
        return configuration
    }
}

final class MarginSceneDelegate: NSObject, UIWindowSceneDelegate {
    static let newDocument = "engineer.riteshrana.margin.native.new"
    static let search = "engineer.riteshrana.margin.native.search"

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        if let item = options.shortcutItem { _ = Self.handle(item) }
    }

    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem) async -> Bool {
        Self.handle(shortcutItem)
    }

    @MainActor static func handle(_ item: UIApplicationShortcutItem) -> Bool {
        switch item.type {
        case newDocument: LinkRouter.shared.receive(.new(text: "", title: nil))
        case search: LinkRouter.shared.receive(.search(query: ""))
        default: return false
        }
        return true
    }
}

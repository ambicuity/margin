import MarginKit
import SwiftUI

@main
struct MarginApp: App {
    @State private var library: LibraryModel
    @AppStorage(SettingsKey.appearance) private var appearance = Appearance.system
    @Environment(\.scenePhase) private var scenePhase

    init() {
        Fonts.register()
        let root = LibraryLocation.root()
        LibraryLocation.prepare(root)
        _library = State(initialValue: LibraryModel(root: root))
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(library)
                .tint(.marginAccent)
                .preferredColorScheme(appearance.colorScheme)
                // Files and other apps can change the library while Margin is away.
                .onChange(of: scenePhase) { _, phase in
                    if phase == .active { Task { await library.reload() } }
                }
        }
    }
}

import MarginKit
import SwiftUI

@main
struct MarginApp: App {
    @UIApplicationDelegateAdaptor(MarginAppDelegate.self) private var appDelegate
    @State private var library: LibraryModel
    @State private var lock: LockModel
    @AppStorage(SettingsKey.appearance) private var appearance = Appearance.system
    @Environment(\.scenePhase) private var scenePhase
    @State private var presenter: PresenterHolder

    init() {
        Fonts.register()
        let root = LibraryLocation.root()
        LibraryLocation.prepare(root)
        let model = LibraryModel(root: root)
        _library = State(initialValue: model)
        let lock = LockModel()
        _lock = State(initialValue: lock)
        IntentLibrary.lock = lock
        let holder = PresenterHolder()
        holder.watch(model)
        _presenter = State(initialValue: holder)
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(library)
                .environment(lock)
                .tint(.marginAccent)
                .preferredColorScheme(appearance.colorScheme)
                // Files and other apps can change the library while Margin is away (and, through
                // the presenter, while it's open).
                .onChange(of: scenePhase) { _, phase in
                    if phase == .active { Task { await library.reload() } }
                }
                .onChange(of: library.library.root) { _, _ in presenter.watch(library) }
        }
    }
}

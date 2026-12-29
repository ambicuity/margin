import MarginKit
import SwiftUI

/// Places → documents → the document, in a three-column split view: columns on the Mac and
/// iPad, a navigation stack on iPhone. Toolbars, sidebar and sheets are the system's Liquid Glass.
struct RootView: View {
    @Environment(LibraryModel.self) private var library
    @Environment(LockModel.self) private var lock
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage(SettingsKey.automationToken) private var automationToken = ""
    @State private var notice: String?
    private let router = LinkRouter.shared
    @State private var columns = NavigationSplitViewVisibility.all
    @State private var showingSettings = false

    var body: some View {
        @Bindable var library = library
        NavigationSplitView(columnVisibility: $columns) {
            #if os(iOS)
            SidebarView(onSettings: { showingSettings = true })
            #else
            SidebarView()
            #endif
        } content: {
            DocumentListView()
        } detail: {
            if let id = library.selection, library.node(id)?.isFile == true {
                EditorScreen(id: id, library: library.library).id(id)
            } else {
                ContentUnavailableView("No Document", systemImage: "doc.text", description: Text("Choose a document, or start a new one."))
            }
        }
        // Behind the lock screen nothing can be reached: not by the pointer, the keyboard or VoiceOver.
        .disabled(lock.isLocked)
        .accessibilityHidden(lock.isLocked)
        .task {
            IntentLibrary.saveOpenDocument = { [library] in _ = library.editorActions?.save() }
            await library.reload()
            if let open = LibraryLocation.documentToOpen(), library.node(open) != nil {
                library.place = .folder(LibraryPath.parent(of: open))
                library.selection = open
            }
            // `-MarginOpenInTab <path>` (development, screenshots): a second document, in a tab.
            if let tab = UserDefaults.standard.string(forKey: "MarginOpenInTab") { library.openInTab(tab) }
            if let link = LibraryLocation.linkAtLaunch() { router.receive(link) }
            // `-MarginImport <file>` (development): File ▸ Import… without the panel.
            if let file = UserDefaults.standard.string(forKey: "MarginImport") {
                await library.importFiles([URL(fileURLWithPath: file)])
            }
            await handleLinks()
        }
        // margin:// links, Shortcuts actions and quick actions all arrive through the router.
        .onOpenURL { router.receive($0) }
        .onChange(of: router.pending) { _, _ in Task { await handleLinks() } }
        .onChange(of: library.notice) { _, message in
            guard let message else { return }
            show(message)
            library.notice = nil
        }
        .libraryFilePanels($library.fileRequest, library: library)
        .modifier(TitleEditPrompts(library: library))
        .onChange(of: library.columnToggle) { _, toggle in
            guard let toggle else { return }
            library.columnToggle = nil
            withAnimation {
                switch toggle {
                case .sidebar: columns = columns == .all ? .doubleColumn : .all
                case .library: columns = columns == .detailOnly ? .all : .detailOnly
                }
            }
        }
        .onChange(of: library.distractionFree) { _, on in
            withAnimation { columns = on ? .detailOnly : .all }
            #if os(macOS)
            if let window = NSApp.keyWindow, window.styleMask.contains(.fullScreen) != on { window.toggleFullScreen(nil) }
            #endif
        }
        #if os(macOS)
        // Leaving full screen (the green button, Esc in some setups) leaves Distraction Free too.
        .onReceive(NotificationCenter.default.publisher(for: NSWindow.didExitFullScreenNotification)) { _ in
            if library.distractionFree { library.distractionFree = false }
        }
        #endif
        .sheet(item: $library.palette) { mode in
            CommandPalette(mode: mode, commands: AppCommands.all(library: library, editor: library.editorActions, lock: lock))
                .environment(library)
                .coveredWhenLocked()
                #if os(iOS)
                .presentationDetents([.large])
                #endif
        }
        .onChange(of: router.refused) { _, _ in Task { await handleLinks() } }
        .onChange(of: lock.isLocked, initial: true) { _, locked in
            if locked { closePrompts() }
            Task { await handleLinks() }
        }
        .onChange(of: scenePhase) { _, phase in lock.scenePhaseChanged(phase) }
        .overlay(alignment: .top) {
            if let notice { Notice(text: notice) }
        }
        .overlay {
            if lock.isLocked { LockScreen(lock: lock) }
        }
        .sheet(isPresented: $showingSettings) {
            NavigationStack {
                SettingsForm()
                    .environment(lock)
                    .navigationTitle("Settings")
                    #if os(iOS)
                    .navigationBarTitleDisplayMode(.inline)
                    #endif
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Done", systemImage: "checkmark") { showingSettings = false }
                                .buttonStyle(.glassProminent)
                                .tint(.marginAccent)
                        }
                    }
            }
            .coveredWhenLocked()
        }
        .animation(.smooth, value: notice)
        .alert("Something Went Wrong", isPresented: Binding(get: { library.problem != nil }, set: { if !$0 { library.problem = nil } })) {
            Button("OK", role: .cancel) { library.problem = nil }
        } message: {
            Text(library.problem ?? "")
        }
    }

    /// Locking takes the keyboard and closes what is drawn above the lock screen.
    func closePrompts() {
        LockModel.resignKeyboard()
        library.titleEdit = nil
        library.fileRequest = nil
        SystemPanels.close()
    }

    /// Carries out the links waiting (once the library has loaded and Margin is unlocked, as in
    /// the Tauri app), then says what happened.
    func handleLinks() async {
        guard library.isLoaded, !lock.isLocked else { return }
        let (links, refused) = router.take()
        if refused { show(String(localized: "Margin can’t open that link")) }
        for link in links {
            if let message = await library.handle(link, token: automationToken) { show(message) }
        }
    }

    func show(_ message: String) {
        notice = message
        Task {
            // `-MarginNoticeSeconds` (development): UI tests keep notices up longer than a slow
            // Simulator's launch takes.
            let seconds = UserDefaults.standard.double(forKey: "MarginNoticeSeconds")
            try? await Task.sleep(for: .seconds(seconds > 0 ? seconds : 3))
            if notice == message { notice = nil }
        }
    }
}

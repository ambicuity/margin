import Foundation

/// Changes made to the library by other apps — Files, iCloud Drive bringing a Mac's edits, a
/// Shortcut — appear while Margin is open (a file presenter: the system tells it of coordinated
/// changes in the folder). Bursts are gathered into one reload half a second later.
nonisolated final class LibraryPresenter: NSObject, NSFilePresenter {
    let presentedItemURL: URL?
    let presentedItemOperationQueue = OperationQueue.main
    private let onChange: @MainActor () -> Void
    nonisolated(unsafe) private var pending: DispatchWorkItem?

    init(root: URL, onChange: @escaping @MainActor () -> Void) {
        presentedItemURL = root
        self.onChange = onChange
        super.init()
        NSFileCoordinator.addFilePresenter(self)
    }

    func stop() { NSFileCoordinator.removeFilePresenter(self) }

    func presentedItemDidChange() { changed() }
    func presentedSubitemDidChange(at url: URL) { changed() }
    func presentedSubitemDidAppear(at url: URL) { changed() }
    func accommodatePresentedSubitemDeletion(at url: URL, completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        changed()
        completionHandler(nil)
    }

    /// On the main queue (`presentedItemOperationQueue`).
    private func changed() {
        pending?.cancel()
        let onChange = onChange
        let work = DispatchWorkItem { MainActor.assumeIsolated { onChange() } }
        pending = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5, execute: work)
    }
}

/// The presenter for the library being shown, replaced when the writer opens another.
@MainActor
final class PresenterHolder {
    private var presenter: LibraryPresenter?

    func watch(_ library: LibraryModel) {
        presenter?.stop()
        presenter = LibraryPresenter(root: library.library.root) { Task { await library.reload() } }
    }
}

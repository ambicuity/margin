#if os(macOS)
import AppKit
#else
import UIKit
#endif

/// What the system shows on top of Margin (share sheets, file and print panels, alerts) can't be
/// covered by Margin's lock screen, so locking closes it.
enum SystemPanels {
    static func close() {
        #if os(macOS)
        for case let panel as NSSavePanel in NSApp.windows.compactMap(\.attachedSheet) { panel.cancel(nil) }
        Printing.closePanel()
        #else
        UIPrintInteractionController.shared.dismiss(animated: false)
        for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
            for window in scene.windows { closeTopmost(above: window.rootViewController) }
        }
        #endif
    }

    #if os(iOS)
    /// The first of the system's own controllers above `root` goes, with anything it shows. Margin's
    /// own sheets stay: they are covered (`coveredWhenLocked`).
    private static func closeTopmost(above root: UIViewController?) {
        var shown = root?.presentedViewController
        while let controller = shown {
            if controller is UIActivityViewController || controller is UIDocumentPickerViewController || controller is UIAlertController {
                controller.presentingViewController?.dismiss(animated: false)
                return
            }
            shown = controller.presentedViewController
        }
    }
    #endif
}

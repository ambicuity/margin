import AppKit
import PDFKit

/// Prints a document through the Mac's print panel: the same pages as its PDF.
enum Printing {
    /// The print panel while it is up, to close it when Margin locks.
    private static weak var panel: NSWindow?

    static func closePanel() {
        guard let panel, let parent = panel.sheetParent else { return }
        parent.endSheet(panel, returnCode: .cancel)
    }

    static func print(pdf data: Data, title: String) {
        guard let document = PDFDocument(data: data) else { return }
        let info = NSPrintInfo.shared.copy() as? NSPrintInfo ?? NSPrintInfo()
        info.topMargin = 0
        info.bottomMargin = 0
        info.leftMargin = 0
        info.rightMargin = 0
        guard let operation = document.printOperation(for: info, scalingMode: .pageScaleNone, autoRotate: true) else { return }
        operation.jobTitle = title
        operation.showsPrintPanel = true
        operation.showsProgressPanel = true
        let window = NSApp.keyWindow ?? NSWindow()
        operation.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
        panel = window.attachedSheet
    }
}

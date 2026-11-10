import MarginKit
import PDFKit
import SwiftUI

extension SettingsKey {
    /// View ▸ Preview as: the typeset page, or the PDF's pages (the Tauri app's Web and PDF).
    static let previewPaged = "previewPaged"
    /// View ▸ Split Preview: the editor and the preview side by side.
    static let previewSplit = "previewSplit"
}

/// The preview as pages: the PDF Margin would export, shown by the system's PDF view — what is
/// seen is what is printed (title page, header, page numbers and all).
struct PDFPreview: View {
    /// Makes the PDF (the exporter's own): called a moment after the text stops changing.
    let text: String
    let template: Template
    let make: @Sendable () -> Data
    @State private var data = Data()

    var body: some View {
        PDFPages(data: data)
            .task(id: PDFKey(text: text, template: template)) {
                // While writing in Split Preview, wait for a pause.
                if !data.isEmpty { try? await Task.sleep(for: .milliseconds(400)) }
                guard !Task.isCancelled else { return }
                // Typeset off the main actor: a long document mustn't stop the typing beside it.
                let made = await Task.detached(priority: .userInitiated) { [make] in make() }.value
                if !Task.isCancelled { data = made }
            }
            .accessibilityIdentifier("preview-pdf")
    }

    private struct PDFKey: Equatable {
        let text: String
        let template: Template
    }
}

#if os(macOS)
private struct PDFPages: NSViewRepresentable {
    let data: Data

    func makeNSView(context: Context) -> PDFView { PDFPagesSetup.view() }
    func updateNSView(_ view: PDFView, context: Context) { PDFPagesSetup.show(data, in: view, context.coordinator) }
    func makeCoordinator() -> PDFPagesSetup.Shown { PDFPagesSetup.Shown() }
}
#else
private struct PDFPages: UIViewRepresentable {
    let data: Data

    func makeUIView(context: Context) -> PDFView { PDFPagesSetup.view() }
    func updateUIView(_ view: PDFView, context: Context) { PDFPagesSetup.show(data, in: view, context.coordinator) }
    func makeCoordinator() -> PDFPagesSetup.Shown { PDFPagesSetup.Shown() }
}
#endif

private enum PDFPagesSetup {
    /// The data on screen, so an unchanged PDF isn't loaded again (and the place in it is kept).
    final class Shown { var data = Data() }

    static func view() -> PDFView {
        let view = PDFView()
        view.autoScales = true
        view.displayMode = .singlePageContinuous
        view.displaysPageBreaks = true
        return view
    }

    static func show(_ data: Data, in view: PDFView, _ shown: Shown) {
        guard data != shown.data else { return }
        shown.data = data
        // Keep the page being read while the text changes beside it.
        let page = view.currentPage.flatMap { view.document?.index(for: $0) }
        view.document = PDFDocument(data: data)
        if let page, let same = view.document?.page(at: min(page, max(0, (view.document?.pageCount ?? 1) - 1))) { view.go(to: same) }
    }
}

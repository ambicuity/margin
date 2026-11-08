import AppKit
import MarginKit
import SwiftUI

/// The Mac editor: an NSTextView (TextKit 2) with Markdown styling, a column no wider than
/// the line-width setting, undo, and the system's spelling, Writing Tools and text services.
struct MarkdownEditorView: NSViewRepresentable {
    @Binding var text: String
    var style: EditorStyle
    var lineWidth: Int
    let controller: EditorController

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeNSView(context: Context) -> NSScrollView {
        let textView = ColumnTextView(frame: .zero)
        textView.delegate = context.coordinator
        textView.isRichText = false
        textView.allowsUndo = true
        textView.importsGraphics = false
        textView.isAutomaticQuoteSubstitutionEnabled = false
        textView.isAutomaticDashSubstitutionEnabled = false
        textView.isContinuousSpellCheckingEnabled = true
        textView.drawsBackground = false
        textView.isVerticallyResizable = true
        textView.isHorizontallyResizable = false
        textView.autoresizingMask = [.width]
        textView.textContainer?.widthTracksTextView = true
        textView.maxSize = NSSize(width: CGFloat.greatestFiniteMagnitude, height: CGFloat.greatestFiniteMagnitude)
        textView.setAccessibilityIdentifier("editor")
        textView.string = text
        textView.columnWidth = style.characterWidth * CGFloat(lineWidth)
        textView.typingAttributes = style.baseAttributes
        if let storage = textView.textStorage { MarkdownStyler.apply(to: storage, style: style) }

        let scroll = NSScrollView()
        scroll.documentView = textView
        scroll.hasVerticalScroller = true
        scroll.drawsBackground = false
        scroll.automaticallyAdjustsContentInsets = true
        controller.textView = textView
        context.coordinator.style = style
        DispatchQueue.main.async { textView.window?.makeFirstResponder(textView) }
        return scroll
    }

    func updateNSView(_ scroll: NSScrollView, context: Context) {
        guard let textView = scroll.documentView as? ColumnTextView else { return }
        context.coordinator.parent = self
        controller.textView = textView
        let styleChanged = context.coordinator.style != style
        context.coordinator.style = style
        textView.columnWidth = style.characterWidth * CGFloat(lineWidth)
        if textView.string != text {
            let selection = textView.selectedRange()
            textView.string = text
            textView.setSelectedRange(NSRange(location: min(selection.location, (text as NSString).length), length: 0))
            context.coordinator.restyle(textView)
        } else if styleChanged {
            context.coordinator.restyle(textView)
        }
    }

    final class Coordinator: NSObject, NSTextViewDelegate {
        var parent: MarkdownEditorView
        var style: EditorStyle

        init(_ parent: MarkdownEditorView) {
            self.parent = parent
            self.style = parent.style
        }

        func textDidChange(_ notification: Notification) {
            guard let textView = notification.object as? NSTextView else { return }
            parent.text = textView.string
            restyle(textView)
        }

        func restyle(_ textView: NSTextView) {
            // Never while an input method is composing (Japanese, Chinese…): restyling would break it.
            guard !textView.hasMarkedText(), let storage = textView.textStorage else { return }
            let selection = textView.selectedRanges
            MarkdownStyler.apply(to: storage, style: style)
            textView.typingAttributes = style.baseAttributes
            textView.selectedRanges = selection
        }
    }
}

/// Centres a column of text no wider than `columnWidth`, however wide the window.
final class ColumnTextView: NSTextView {
    static let minimumMargin: CGFloat = 32
    static let verticalInset: CGFloat = 28

    var columnWidth: CGFloat = 600 {
        didSet { if columnWidth != oldValue { updateInset() } }
    }

    override func setFrameSize(_ newSize: NSSize) {
        super.setFrameSize(newSize)
        updateInset()
    }

    private func updateInset() {
        let margin = max(Self.minimumMargin, (bounds.width - columnWidth) / 2)
        let inset = NSSize(width: margin, height: Self.verticalInset)
        if textContainerInset != inset { textContainerInset = inset }
    }
}

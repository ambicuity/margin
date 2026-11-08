import AppKit
import MarginKit
import SwiftUI

/// The Mac editor: an NSTextView (TextKit 2) with Markdown styling, a column no wider than
/// the line-width setting, undo, and the system's spelling, Writing Tools and text services.
struct MarkdownEditorView: NSViewRepresentable {
    @Binding var text: String
    var style: EditorStyle
    var lineWidth: Int
    var behavior = EditorBehavior()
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
        // The system's Find and Replace bar (⌘F, ⌥⌘F), searching as you type.
        textView.usesFindBar = true
        textView.isIncrementalSearchingEnabled = true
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
        context.coordinator.behavior = behavior
        textView.typewriter = behavior.typewriter
        DispatchQueue.main.async {
            textView.window?.makeFirstResponder(textView)
            context.coordinator.refreshFocus(textView)
        }
        return scroll
    }

    func updateNSView(_ scroll: NSScrollView, context: Context) {
        guard let textView = scroll.documentView as? ColumnTextView else { return }
        context.coordinator.parent = self
        controller.textView = textView
        let styleChanged = context.coordinator.style != style
        context.coordinator.style = style
        textView.columnWidth = style.characterWidth * CGFloat(lineWidth)
        let behaviorChanged = context.coordinator.behavior != behavior
        context.coordinator.behavior = behavior
        textView.typewriter = behavior.typewriter
        if textView.string != text {
            let selection = textView.selectedRange()
            textView.string = text
            textView.setSelectedRange(NSRange(location: min(selection.location, (text as NSString).length), length: 0))
            context.coordinator.restyle(textView)
        } else if styleChanged {
            context.coordinator.restyle(textView)
        }
        if behaviorChanged { context.coordinator.refreshFocus(textView) }
    }

    final class Coordinator: NSObject, NSTextViewDelegate {
        var parent: MarkdownEditorView
        var style: EditorStyle
        var behavior = EditorBehavior()
        let focus = FocusHighlight()

        init(_ parent: MarkdownEditorView) {
            self.parent = parent
            self.style = parent.style
        }

        func textDidChange(_ notification: Notification) {
            guard let textView = notification.object as? NSTextView else { return }
            parent.text = textView.string
            restyle(textView)
        }

        func textViewDidChangeSelection(_ notification: Notification) {
            guard let textView = notification.object as? NSTextView else { return }
            refreshFocus(textView)
        }

        /// Focus dimming follows the caret; typewriter mode keeps its line centred.
        func refreshFocus(_ textView: NSTextView) {
            guard !textView.hasMarkedText() else { return }
            if focus.update(text: textView.string, selection: textView.selectedRange(), unit: behavior.focus.unit) { restyle(textView) }
            if behavior.typewriter { (textView as? ColumnTextView)?.centerCaret() }
        }

        func restyle(_ textView: NSTextView) {
            // Never while an input method is composing (Japanese, Chinese…): restyling would break it.
            guard !textView.hasMarkedText(), let storage = textView.textStorage else { return }
            let selection = textView.selectedRanges
            _ = focus.update(text: textView.string, selection: selection.first?.rangeValue ?? NSRange(), unit: behavior.focus.unit)
            MarkdownStyler.apply(to: storage, style: style, dimmed: focus.dimmed)
            textView.typingAttributes = style.baseAttributes
            textView.selectedRanges = selection
            refreshFocus(textView)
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

    /// Typewriter mode: half a window of space above and below, so any line can sit in the middle.
    var typewriter = false {
        didSet { if typewriter != oldValue { updateInset(); if typewriter { centerCaret() } } }
    }

    override func setFrameSize(_ newSize: NSSize) {
        super.setFrameSize(newSize)
        updateInset()
    }

    private var visibleHeight: CGFloat { enclosingScrollView?.contentView.bounds.height ?? bounds.height }

    private func updateInset() {
        let margin = max(Self.minimumMargin, (bounds.width - columnWidth) / 2)
        let vertical = typewriter ? max(Self.verticalInset, visibleHeight / 2) : Self.verticalInset
        let inset = NSSize(width: margin, height: vertical)
        if textContainerInset != inset { textContainerInset = inset }
    }

    /// Scrolls so the caret's line sits in the middle of the window.
    func centerCaret() {
        guard let layout = textLayoutManager, let clip = enclosingScrollView?.contentView,
              let top = layout.lineTop(at: selectedRange().location) else { return }
        let y = top + textContainerOrigin.y - clip.bounds.height / 2
        clip.setBoundsOrigin(NSPoint(x: clip.bounds.origin.x, y: max(0, y)))
        enclosingScrollView?.reflectScrolledClipView(clip)
    }
}

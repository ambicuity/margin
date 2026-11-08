import MarginKit
import SwiftUI
import UIKit

/// The iPhone and iPad editor: a UITextView (TextKit 2) with Markdown styling, a column no
/// wider than the line-width setting, and the markup bar above the keyboard — a system
/// toolbar, so it is Liquid Glass. Spelling, the edit menu, Writing Tools and Scan Text are iOS's own.
struct MarkdownEditorView: UIViewRepresentable {
    @Binding var text: String
    var style: EditorStyle
    var lineWidth: Int
    var behavior = EditorBehavior()
    let controller: EditorController

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> ColumnTextView {
        let textView = ColumnTextView(usingTextLayoutManager: true)
        textView.delegate = context.coordinator
        textView.backgroundColor = .clear
        textView.alwaysBounceVertical = true
        textView.keyboardDismissMode = .interactive
        textView.smartQuotesType = .no
        textView.smartDashesType = .no
        textView.autocapitalizationType = .sentences
        textView.accessibilityIdentifier = "editor"
        // The system's Find and Replace (⌘F on a keyboard; the Find button in the toolbar).
        textView.isFindInteractionEnabled = true
        textView.text = text
        textView.columnWidth = style.characterWidth * CGFloat(lineWidth)
        textView.typingAttributes = style.baseAttributes
        MarkdownStyler.apply(to: textView.textStorage, style: style)
        textView.inputAccessoryView = MarkupBar.make(controller: controller, textView: textView)
        controller.textView = textView
        context.coordinator.style = style
        context.coordinator.behavior = behavior
        textView.typewriter = behavior.typewriter
        DispatchQueue.main.async { context.coordinator.refreshFocus(textView) }
        return textView
    }

    func updateUIView(_ textView: ColumnTextView, context: Context) {
        context.coordinator.parent = self
        controller.textView = textView
        let styleChanged = context.coordinator.style != style
        context.coordinator.style = style
        textView.columnWidth = style.characterWidth * CGFloat(lineWidth)
        let behaviorChanged = context.coordinator.behavior != behavior
        context.coordinator.behavior = behavior
        textView.typewriter = behavior.typewriter
        if textView.text != text {
            textView.text = text
            context.coordinator.restyle(textView)
        } else if styleChanged {
            context.coordinator.restyle(textView)
        }
        if behaviorChanged { context.coordinator.refreshFocus(textView) }
    }

    final class Coordinator: NSObject, UITextViewDelegate {
        var parent: MarkdownEditorView
        var style: EditorStyle
        var behavior = EditorBehavior()
        let focus = FocusHighlight()

        init(_ parent: MarkdownEditorView) {
            self.parent = parent
            self.style = parent.style
        }

        func textViewDidChange(_ textView: UITextView) {
            parent.text = textView.text
            restyle(textView)
        }

        func textViewDidChangeSelection(_ textView: UITextView) {
            refreshFocus(textView)
        }

        /// Focus dimming follows the caret; typewriter mode keeps its line centred.
        func refreshFocus(_ textView: UITextView) {
            guard textView.markedTextRange == nil else { return }
            if focus.update(text: textView.text, selection: textView.selectedRange, unit: behavior.focus.unit) { restyle(textView) }
            if behavior.typewriter { (textView as? ColumnTextView)?.centerCaret() }
        }

        func restyle(_ textView: UITextView) {
            // Never while an input method is composing (Japanese, Chinese…): restyling would break it.
            guard textView.markedTextRange == nil else { return }
            let selection = textView.selectedRange
            _ = focus.update(text: textView.text, selection: selection, unit: behavior.focus.unit)
            MarkdownStyler.apply(to: textView.textStorage, style: style, dimmed: focus.dimmed)
            textView.typingAttributes = style.baseAttributes
            textView.selectedRange = selection
            refreshFocus(textView)
        }
    }
}

/// Centres a column of text no wider than `columnWidth` (iPad), with comfortable margins.
final class ColumnTextView: UITextView {
    static let minimumMargin: CGFloat = 20
    static let verticalInset: CGFloat = 16

    var columnWidth: CGFloat = 600 {
        didSet { if columnWidth != oldValue { setNeedsLayout() } }
    }

    /// Typewriter mode: half a screen of space above and below, so any line can sit in the middle.
    var typewriter = false {
        didSet { if typewriter != oldValue { setNeedsLayout(); if typewriter { centerCaret() } } }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let margin = max(Self.minimumMargin, (bounds.width - columnWidth) / 2)
        let vertical = typewriter ? max(Self.verticalInset, bounds.height / 2) : Self.verticalInset
        let inset = UIEdgeInsets(top: vertical, left: margin, bottom: vertical, right: margin)
        if textContainerInset != inset { textContainerInset = inset }
    }

    /// Scrolls so the caret's line sits in the middle of the screen.
    func centerCaret() {
        guard let end = selectedTextRange?.end else { return }
        let caret = caretRect(for: end)
        guard caret.origin.y.isFinite else { return }
        let target = caret.midY - (bounds.height - adjustedContentInset.bottom + adjustedContentInset.top) / 2
        setContentOffset(CGPoint(x: contentOffset.x, y: max(-adjustedContentInset.top, target)), animated: false)
    }
}

/// The markup bar above the keyboard: a system toolbar (Liquid Glass on iOS 26) with the
/// Markdown a phone keyboard makes awkward, plus undo and Hide Keyboard.
enum MarkupBar {
    static let commands: [MarkdownCommand] = [.heading, .bold, .italic, .bulletList, .taskList, .link, .quote, .code]

    static func make(controller: EditorController, textView: UITextView) -> UIToolbar {
        let bar = UIToolbar(frame: CGRect(x: 0, y: 0, width: 320, height: 50))
        bar.accessibilityIdentifier = "markup-bar"
        var items: [UIBarButtonItem] = commands.map { command in
            let item = UIBarButtonItem(image: UIImage(systemName: command.symbol), primaryAction: UIAction { [weak controller] _ in
                controller?.perform(command)
            })
            item.accessibilityLabel = command.title
            return item
        }
        items.append(.flexibleSpace())
        let hide = UIBarButtonItem(image: UIImage(systemName: "keyboard.chevron.compact.down"), primaryAction: UIAction { [weak textView] _ in
            textView?.resignFirstResponder()
        })
        hide.accessibilityLabel = String(localized: "Hide Keyboard")
        items.append(hide)
        bar.items = items
        bar.sizeToFit()
        return bar
    }
}

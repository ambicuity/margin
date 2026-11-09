import MarginKit
import SwiftUI
import UIKit

/// The iPhone and iPad editor: a UITextView (TextKit 2) with Markdown styling, a column no
/// wider than the line-width setting, and the markup bar above the keyboard — a system
/// toolbar, so it is Liquid Glass. Spelling, the edit menu, Writing Tools and Scan Text are iOS's own.
struct MarkdownEditorView: UIViewRepresentable {
    @Binding var text: String
    /// Who wrote what (AI, Reference); kept as the text changes.
    @Binding var authors: [AuthorSpan]
    var marks = EditorMarks()
    var spelling = true
    var grammar = true
    /// Edit ▸ Smart Quotes (on by default, as in the Tauri app): “curly” quotes as you type.
    var smartQuotes = true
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
        textView.smartQuotesType = smartQuotes ? .yes : .no
        textView.smartDashesType = .no
        textView.autocapitalizationType = .sentences
        textView.accessibilityIdentifier = "editor"
        textView.spellCheckingType = spelling ? .yes : .no
        textView.controller = controller
        // The system's Find and Replace (⌘F on a keyboard; the Find button in the toolbar).
        textView.isFindInteractionEnabled = true
        textView.text = text
        textView.columnWidth = style.characterWidth * CGFloat(lineWidth)
        textView.typingAttributes = style.baseAttributes
        textView.inputAccessoryView = MarkupBar.make(controller: controller, textView: textView)
        controller.textView = textView
        controller.willEdit = { [weak coordinator = context.coordinator] range, inserted, author in
            coordinator?.pendingEdit = (range, inserted, author)
        }
        context.coordinator.style = style
        context.coordinator.behavior = behavior
        // The first styling goes the same way as every later one: with Style Check, syntax and authors.
        context.coordinator.restyle(textView)
        textView.typewriter = behavior.typewriter
        DispatchQueue.main.async { context.coordinator.refreshFocus(textView) }
        return textView
    }

    func updateUIView(_ textView: ColumnTextView, context: Context) {
        let marksChanged = context.coordinator.parent.marks != marks
            || (!marks.hiddenAuthors.isEmpty && context.coordinator.parent.authors != authors)
        context.coordinator.parent = self
        controller.textView = textView
        textView.controller = controller
        let quotes: UITextSmartQuotesType = smartQuotes ? .yes : .no
        if textView.smartQuotesType != quotes { textView.smartQuotesType = quotes }
        let spell: UITextSpellCheckingType = spelling ? .yes : .no
        if textView.spellCheckingType != spell { textView.spellCheckingType = spell }
        let styleChanged = context.coordinator.style != style || marksChanged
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
        /// The change about to happen, and who it is by (authorship).
        var pendingEdit: (range: NSRange, inserted: Int, author: Author)?

        init(_ parent: MarkdownEditorView) {
            self.parent = parent
            self.style = parent.style
        }

        func textView(_ textView: UITextView, shouldChangeTextIn range: NSRange, replacementText text: String) -> Bool {
            // Tab (a hardware keyboard) and Return: snippets, tables and lists first (EditorKeys).
            if range.length == 0, text == "\t" || text == "\n", textView.markedTextRange == nil,
               parent.controller.handle(text == "\t" ? .tab : .newline) {
                return false
            }
            pendingEdit = (range, text.utf16.count, parent.controller.pendingAuthor ?? .human)
            return true
        }

        func textViewDidChange(_ textView: UITextView) {
            if let edit = pendingEdit {
                parent.authors = Authorship.edit(parent.authors, range: edit.range, inserted: edit.inserted, author: edit.author,
                                                 newLength: (textView.text as NSString).length)
                pendingEdit = nil
            }
            parent.text = textView.text
            restyle(textView)
        }

        func textViewDidChangeSelection(_ textView: UITextView) {
            if parent.controller.selection != textView.selectedRange { parent.controller.selection = textView.selectedRange }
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
            let extras = parent.marks.decorations(for: textView.text, authors: parent.authors)
            MarkdownStyler.apply(to: textView.textStorage, style: style, extras: extras, dimmed: focus.dimmed)
            textView.typingAttributes = style.baseAttributes
            textView.selectedRange = selection
            refreshFocus(textView)
        }
    }
}

/// Centres a column of text no wider than `columnWidth` (iPad), with comfortable margins.
final class ColumnTextView: UITextView {
    static let minimumMargin: CGFloat = 20
    weak var controller: EditorController?

    /// Pasted text is Reference (authorship). A picture without text (a screenshot, a copied
    /// photo) is saved beside the document and becomes a content block.
    override func paste(_ sender: Any?) {
        let board = UIPasteboard.general
        if !board.hasStrings, board.hasImages, let receive = controller?.receiveImage, let png = board.image?.pngData() {
            receive(png)
            return
        }
        controller?.pendingAuthor = .reference
        super.paste(sender)
        controller?.pendingAuthor = nil
    }

    /// Shift-Tab on a hardware keyboard: the previous table cell.
    override var keyCommands: [UIKeyCommand]? {
        let back = UIKeyCommand(input: "\t", modifierFlags: .shift, action: #selector(previousCell))
        back.wantsPriorityOverSystemBehavior = true
        return (super.keyCommands ?? []) + [back]
    }

    @objc private func previousCell() { _ = controller?.handle(.backtab) }

    override func canPerformAction(_ action: Selector, withSender sender: Any?) -> Bool {
        if action == #selector(paste(_:)), UIPasteboard.general.hasImages, controller?.receiveImage != nil { return true }
        return super.canPerformAction(action, withSender: sender)
    }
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
        // Undo and Redo, as the Tauri app's bar has them (no shake needed).
        for (symbol, label, action) in [("arrow.uturn.backward", String(localized: "Undo"), #selector(UndoManager.undo)),
                                        ("arrow.uturn.forward", String(localized: "Redo"), #selector(UndoManager.redo))] {
            let item = UIBarButtonItem(image: UIImage(systemName: symbol), primaryAction: UIAction { [weak textView] _ in
                guard let undo = textView?.undoManager else { return }
                if action == #selector(UndoManager.undo) { if undo.canUndo { undo.undo() } } else if undo.canRedo { undo.redo() }
            })
            item.accessibilityLabel = label
            items.append(item)
        }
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

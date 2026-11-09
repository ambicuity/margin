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
        context.coordinator.history.remember(text, authors)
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
        // Marks changed without an edit (Mark Selection As) are remembered for Undo too.
        context.coordinator.history.remember(text, authors)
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
        /// The markup keys, put back when no [[ is being typed.
        private var markupItems: [UIBarButtonItem]?
        private var suggesting: [String] = []

        /// Inside an unclosed [[: the bar above the keyboard offers matching documents instead
        /// of the markup keys (the Mac uses its completion list); one tap closes the link.
        func suggestLinks(_ textView: UITextView) {
            guard let bar = textView.inputAccessoryView as? UIToolbar else { return }
            if markupItems == nil { markupItems = bar.items }
            let caret = textView.selectedRange.location
            let open = textView.selectedRange.length == 0 ? Wikilinks.openLink(in: textView.text ?? "", at: caret) : nil
            let names = open.flatMap { link in parent.controller.wikilinkNames?(link.query) } ?? []
            guard names != suggesting else { return }
            suggesting = names
            guard let open, !names.isEmpty else {
                bar.setItems(markupItems, animated: true)
                return
            }
            var items: [UIBarButtonItem] = [UIBarButtonItem(image: UIImage(systemName: "link"), style: .plain, target: nil, action: nil)]
            for name in names.prefix(4) {
                items.append(UIBarButtonItem(title: name, primaryAction: UIAction { [weak self, weak textView] _ in
                    guard let self, let textView else { return }
                    let range = NSRange(location: open.start, length: textView.selectedRange.location - open.start)
                    self.parent.controller.apply(TextEdit(range: range, replacement: name + "]]",
                                                          selection: NSRange(location: open.start + (name as NSString).length + 2, length: 0)))
                }))
            }
            items[0].isEnabled = false
            items.append(.flexibleSpace())
            bar.setItems(items, animated: true)
        }

        var parent: MarkdownEditorView
        var style: EditorStyle
        var behavior = EditorBehavior()
        let focus = FocusHighlight()
        /// The change about to happen, and who it is by (authorship).
        var pendingEdit: (range: NSRange, inserted: Int, author: Author)?
        /// Marks by text, so Undo and Redo bring back the marks the text had.
        let history = AuthorHistory()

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
            // One change per mark (a paste's): typing after it is the writer's.
            parent.controller.pendingAuthor = nil
            return true
        }

        func textViewDidChange(_ textView: UITextView) {
            let undo = textView.undoManager
            if undo?.isUndoing == true || undo?.isRedoing == true, let earlier = history.recall((textView.text ?? "")) {
                // Undo and Redo: the marks the text had then.
                parent.authors = earlier
                pendingEdit = nil
            } else if let edit = pendingEdit {
                parent.authors = Authorship.edit(parent.authors, range: edit.range, inserted: edit.inserted, author: edit.author,
                                                 newLength: ((textView.text ?? "") as NSString).length)
                pendingEdit = nil
            }
            history.remember((textView.text ?? ""), parent.authors)
            parent.text = textView.text
            restyle(textView)
        }

        func textViewDidChangeSelection(_ textView: UITextView) {
            if parent.controller.selection != textView.selectedRange { parent.controller.selection = textView.selectedRange }
            refreshFocus(textView)
            suggestLinks(textView)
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
        // iOS pastes asynchronously (the text arrives after this returns), so the mark is taken by
        // the next change itself; a paste that never comes doesn't leave it behind.
        controller?.pendingAuthor = .reference
        super.paste(sender)
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak controller] in
            if controller?.pendingAuthor == .reference { controller?.pendingAuthor = nil }
        }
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
    /// The keys on the bar; the rest are in More, so the bar fits an iPhone's width with Undo,
    /// Undo and Hide Keyboard — iOS 26 spaces bar keys about 55 pt apart, so seven fit (eleven ran
    /// off the screen). Redo is a touch-and-hold on Undo, and in More.
    static let commands: [MarkdownCommand] = [.heading, .bold, .italic, .bulletList]
    static let more: [MarkdownCommand] = [.link, .taskList, .numberedList, .quote, .code, .codeBlock, .strikethrough]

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
        let moreActions: [UIMenuElement] = more.map { command in
            UIAction(title: command.title, image: UIImage(systemName: command.symbol)) { [weak controller] _ in controller?.perform(command) }
        } + [UIAction(title: String(localized: "Insert Table"), image: UIImage(systemName: "tablecells")) { [weak controller] _ in
            controller?.insertBlock(TableEditing.newTable)
        }, UIAction(title: String(localized: "Redo"), image: UIImage(systemName: "arrow.uturn.forward")) { [weak textView] _ in
            if let undo = textView?.undoManager, undo.canRedo { undo.redo() }
        }]
        let moreItem = UIBarButtonItem(image: UIImage(systemName: "ellipsis.circle"), menu: UIMenu(children: moreActions))
        moreItem.accessibilityLabel = String(localized: "More")
        items.append(moreItem)
        items.append(.flexibleSpace())
        // Undo, and Redo by touching and holding it (no shake needed).
        let redo = UIAction(title: String(localized: "Redo"), image: UIImage(systemName: "arrow.uturn.forward")) { [weak textView] _ in
            if let undo = textView?.undoManager, undo.canRedo { undo.redo() }
        }
        let undoItem = UIBarButtonItem(image: UIImage(systemName: "arrow.uturn.backward"), primaryAction: UIAction { [weak textView] _ in
            if let undo = textView?.undoManager, undo.canUndo { undo.undo() }
        }, menu: UIMenu(children: [redo]))
        undoItem.accessibilityLabel = String(localized: "Undo")
        items.append(undoItem)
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

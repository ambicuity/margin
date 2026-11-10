import AppKit
import MarginKit
import SwiftUI

/// The Mac editor: an NSTextView (TextKit 2) with Markdown styling, a column no wider than
/// the line-width setting, undo, and the system's spelling, Writing Tools and text services.
struct MarkdownEditorView: NSViewRepresentable {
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

    func makeNSView(context: Context) -> NSScrollView {
        let textView = ColumnTextView(frame: .zero)
        textView.delegate = context.coordinator
        textView.isRichText = false
        textView.allowsUndo = true
        textView.importsGraphics = false
        // Wikilinks look like the rest of the accent-coloured marks, with the pointing hand.
        textView.linkTextAttributes = [.foregroundColor: NSColor(Color.marginAccent), .cursor: NSCursor.pointingHand]
        textView.isAutomaticQuoteSubstitutionEnabled = smartQuotes
        textView.isAutomaticDashSubstitutionEnabled = false
        textView.isContinuousSpellCheckingEnabled = spelling
        textView.isGrammarCheckingEnabled = grammar
        textView.controller = controller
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

        let scroll = NSScrollView()
        scroll.documentView = textView
        scroll.hasVerticalScroller = true
        scroll.drawsBackground = false
        scroll.automaticallyAdjustsContentInsets = true
        controller.textView = textView
        // Split Preview follows the editor: the clip view says when it scrolls.
        scroll.contentView.postsBoundsChangedNotifications = true
        NotificationCenter.default.addObserver(context.coordinator, selector: #selector(Coordinator.scrolled(_:)),
                                               name: NSView.boundsDidChangeNotification, object: scroll.contentView)
        context.coordinator.style = style
        context.coordinator.history.remember(text, authors)
        context.coordinator.behavior = behavior
        controller.showFolds = { [weak coordinator = context.coordinator, weak textView] in
            if let textView { coordinator?.restyle(textView) }
        }
        // The first styling goes the same way as every later one: with Style Check, syntax and authors.
        context.coordinator.restyle(textView)
        textView.typewriter = behavior.typewriter
        DispatchQueue.main.async {
            textView.window?.makeFirstResponder(textView)
            context.coordinator.refreshFocus(textView)
        }
        return scroll
    }

    func updateNSView(_ scroll: NSScrollView, context: Context) {
        guard let textView = scroll.documentView as? ColumnTextView else { return }
        let marksChanged = context.coordinator.parent.marks != marks
            || (!marks.hiddenAuthors.isEmpty && context.coordinator.parent.authors != authors)
        context.coordinator.parent = self
        // Marks changed without an edit (Mark Selection As) are remembered for Undo too.
        context.coordinator.history.remember(text, authors)
        controller.textView = textView
        textView.controller = controller
        if textView.isAutomaticQuoteSubstitutionEnabled != smartQuotes { textView.isAutomaticQuoteSubstitutionEnabled = smartQuotes }
        if textView.isContinuousSpellCheckingEnabled != spelling { textView.isContinuousSpellCheckingEnabled = spelling }
        if textView.isGrammarCheckingEnabled != grammar { textView.isGrammarCheckingEnabled = grammar }
        let styleChanged = context.coordinator.style != style || marksChanged
        context.coordinator.style = style
        textView.columnWidth = style.characterWidth * CGFloat(lineWidth)
        let behaviorChanged = context.coordinator.behavior != behavior
        context.coordinator.behavior = behavior
        textView.typewriter = behavior.typewriter
        if textView.string != text {
            let selection = textView.selectedRange()
            textView.string = text
            // Text from elsewhere (the file changed, a version restored): folds only where their headings still are.
            controller.folds.validate(in: text)
            context.coordinator.pendingFoldEdit = nil
            textView.setSelectedRange(NSRange(location: min(selection.location, (text as NSString).length), length: 0))
            context.coordinator.restyle(textView)
        } else if styleChanged {
            context.coordinator.restyle(textView)
        }
        if behaviorChanged { context.coordinator.refreshFocus(textView) }
    }

    final class Coordinator: NSObject, NSTextViewDelegate {
        /// Tab, Shift-Tab and Return: snippets, tables and lists first (EditorKeys).
        func textView(_ textView: NSTextView, doCommandBy selector: Selector) -> Bool {
            switch selector {
            case #selector(NSResponder.insertTab(_:)): return parent.controller.handle(.tab)
            case #selector(NSResponder.insertBacktab(_:)): return parent.controller.handle(.backtab)
            case #selector(NSResponder.insertNewline(_:)): return parent.controller.handle(.newline)
            default: return false
            }
        }

        @objc func scrolled(_ notification: Notification) {
            guard parent.controller.reportsScroll, let textView = parent.controller.textView else { return }
            let top = NSPoint(x: textView.textContainerOrigin.x + 1, y: textView.visibleRect.minY + 1)
            parent.controller.scrolled(toCharacter: top.y <= textView.textContainerOrigin.y ? 0 : textView.characterIndexForInsertion(at: top))
        }

        deinit { NotificationCenter.default.removeObserver(self) }

        /// A click on a [[wikilink]] opens its document; other links go to the system.
        func textView(_ textView: NSTextView, clickedOnLink link: Any, at charIndex: Int) -> Bool {
            guard let url = link as? URL, let name = WikilinkURL.name(url) else { return false }
            parent.controller.openWikilink?(name)
            return true
        }

        var parent: MarkdownEditorView
        var style: EditorStyle
        var behavior = EditorBehavior()
        let focus = FocusHighlight()
        /// The change about to happen, and who it is by (authorship).
        var pendingEdit: (range: NSRange, inserted: Int, author: Author)?
        /// Marks by text, so Undo and Redo bring back the marks the text had.
        let history = AuthorHistory()
        /// The same change, for the folded sections (they follow the text).
        var pendingFoldEdit: (range: NSRange, replacement: String)?
        /// The selection before the last change of it, so a caret stepping into a fold steps over it.
        var lastSelection = NSRange(location: 0, length: 0)

        init(_ parent: MarkdownEditorView) {
            self.parent = parent
            self.style = parent.style
        }

        func textView(_ textView: NSTextView, shouldChangeTextIn range: NSRange, replacementString text: String?) -> Bool {
            pendingEdit = (range, (text ?? "" as String).utf16.count, parent.controller.pendingAuthor ?? .human)
            pendingFoldEdit = (range, text ?? "")
            return true
        }

        func textDidChange(_ notification: Notification) {
            guard let textView = notification.object as? NSTextView else { return }
            let undo = textView.undoManager
            if undo?.isUndoing == true || undo?.isRedoing == true, let earlier = history.recall(textView.string) {
                // Undo and Redo: the marks the text had then.
                parent.authors = earlier
                pendingEdit = nil
            } else if let edit = pendingEdit {
                parent.authors = Authorship.edit(parent.authors, range: edit.range, inserted: edit.inserted, author: edit.author,
                                                 newLength: (textView.string as NSString).length)
                pendingEdit = nil
            }
            history.remember(textView.string, parent.authors)
            if let edit = pendingFoldEdit {
                parent.controller.folds.edited(range: edit.range, replacement: edit.replacement, in: textView.string)
            } else {
                parent.controller.folds.validate(in: textView.string)
            }
            pendingFoldEdit = nil
            parent.text = textView.string
            restyle(textView)
            // Typing [[ offers the library's documents (the system's completion list).
            let caret = textView.selectedRange().location
            if caret >= 2, (textView.string as NSString).substring(with: NSRange(location: caret - 2, length: 2)) == "[[" {
                DispatchQueue.main.async { textView.complete(nil) }
            }
        }

        /// Inside an unclosed [[: the documents whose names match what's typed (the Tauri app's ranking).
        func textView(_ textView: NSTextView, completions words: [String], forPartialWordRange charRange: NSRange,
                      indexOfSelectedItem index: UnsafeMutablePointer<Int>?) -> [String] {
            guard Wikilinks.openLink(in: textView.string, at: textView.selectedRange().location) != nil,
                  let names = parent.controller.wikilinkNames else { return words }
            let query = (textView.string as NSString).substring(with: charRange)
            index?.pointee = 0
            return names(query)
        }

        func textViewDidChangeSelection(_ notification: Notification) {
            guard let textView = notification.object as? NSTextView else { return }
            // A caret never rests in folded lines: an arrow key steps over them.
            let old = lastSelection
            lastSelection = textView.selectedRange()
            if let moved = parent.controller.selectionMoved(from: old, to: textView.selectedRange(), in: textView.string) {
                textView.setSelectedRange(moved)
                return
            }
            if parent.controller.selection != textView.selectedRange() { parent.controller.selection = textView.selectedRange() }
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
            let extras = parent.marks.decorations(for: textView.string, authors: parent.authors)
            let folds = parent.controller.folds.hidden(in: textView.string)
            MarkdownStyler.apply(to: storage, style: style, extras: extras, dimmed: focus.dimmed, hidden: folds.map(\.range))
            textView.typingAttributes = style.baseAttributes
            textView.selectedRanges = selection
            (textView as? ColumnTextView)?.show(folds)
            refreshFocus(textView)
        }
    }
}

/// Centres a column of text no wider than `columnWidth`, however wide the window.
final class ColumnTextView: NSTextView {
    static let minimumMargin: CGFloat = 32
    weak var controller: EditorController?

    /// Pasted or dropped text is Reference (authorship). Files and pictures go to the controller:
    /// images become content blocks, documents come into the library.
    override func paste(_ sender: Any?) {
        if receiveFiles(from: .general, at: nil) { return }
        asReference { super.paste(sender) }
    }
    override func pasteAsPlainText(_ sender: Any?) { asReference { super.pasteAsPlainText(sender) } }
    override func pasteAsRichText(_ sender: Any?) { asReference { super.pasteAsRichText(sender) } }
    override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
        let point = convert(sender.draggingLocation, from: nil)
        if receiveFiles(from: sender.draggingPasteboard, at: characterIndexForInsertion(at: point)) {
            // macOS doesn't bring an app forward for a drop: do, so the caret shows after the images.
            NSApp.activate()
            window?.makeFirstResponder(self)
            return true
        }
        var done = false
        asReference { done = super.performDragOperation(sender) }
        return done
    }

    /// Right-click: the system's items, then AI › (the assistant's actions on the selection) and
    /// Mark Selection As › — the Tauri app's editor menu.
    override func menu(for event: NSEvent) -> NSMenu? {
        let menu = super.menu(for: event) ?? NSMenu()
        guard let controller else { return menu }
        menu.addItem(.separator())
        menu.addItem(menuItem(FoldCommand.fold.title) { controller.perform(.fold) })
        menu.addItem(menuItem(FoldCommand.unfold.title) { controller.perform(.unfold) })
        if let run = controller.runAssistant {
            let ai = NSMenu()
            let actions: [AssistantAction] = [.proofread, .shorten, .simplify, .rewrite, .clarify, .concise, .formal, .paraphrase]
            for action in actions { ai.addItem(menuItem(action.title) { run(action) }) }
            let tones = NSMenu()
            for tone in AssistantAction.Tone.allCases { tones.addItem(menuItem(tone.title) { run(.tone(tone)) }) }
            let toneItem = NSMenuItem(title: String(localized: "Change Tone"), action: nil, keyEquivalent: "")
            toneItem.submenu = tones
            ai.addItem(toneItem)
            ai.addItem(.separator())
            ai.addItem(menuItem(AssistantAction.continueWriting.title) { run(.continueWriting) })
            ai.addItem(menuItem(AssistantAction.summarize.title) { run(.summarize) })
            let aiItem = NSMenuItem(title: String(localized: "AI"), action: nil, keyEquivalent: "")
            aiItem.submenu = ai
            menu.addItem(aiItem)
        }
        if let mark = controller.markSelection, selectedRange().length > 0 {
            let marks = NSMenu()
            for author in Author.allCases { marks.addItem(menuItem(author.name) { mark(author) }) }
            let markItem = NSMenuItem(title: String(localized: "Mark Selection As"), action: nil, keyEquivalent: "")
            markItem.submenu = marks
            menu.addItem(markItem)
        }
        return menu
    }

    /// In an unclosed [[, completion covers everything typed after it (spaces included).
    override var rangeForUserCompletion: NSRange {
        let caret = selectedRange().location
        if let open = Wikilinks.openLink(in: string, at: caret) {
            return NSRange(location: open.start, length: caret - open.start)
        }
        return super.rangeForUserCompletion
    }

    /// A chosen document name closes the link.
    override func insertCompletion(_ word: String, forPartialWordRange charRange: NSRange, movement: Int, isFinal flag: Bool) {
        let inLink = Wikilinks.openLink(in: string, at: selectedRange().location) != nil
        let accepted = flag && movement != NSTextMovement.cancel.rawValue && inLink
        super.insertCompletion(accepted ? word + "]]" : word, forPartialWordRange: charRange, movement: movement, isFinal: flag)
    }

    /// A click below the last line puts the caret at the very end (the Tauri app's), not on the
    /// last line under the pointer.
    override func mouseDown(with event: NSEvent) {
        let point = convert(event.locationInWindow, from: nil)
        if event.clickCount == 1, !event.modifierFlags.contains(.shift), let used = textLayoutManager?.usageBoundsForTextContainer,
           point.y > used.maxY + textContainerOrigin.y {
            window?.makeFirstResponder(self)
            let end = NSRange(location: (string as NSString).length, length: 0)
            setSelectedRange(end)
            scrollRangeToVisible(end)
            return
        }
        super.mouseDown(with: event)
    }

    override var readablePasteboardTypes: [NSPasteboard.PasteboardType] {
        super.readablePasteboardTypes + [.fileURL, .png, .tiff]
    }

    /// File URLs, or picture data without text (a screenshot); false when it's text to insert.
    private func receiveFiles(from pasteboard: NSPasteboard, at index: Int?) -> Bool {
        guard let controller else { return false }
        if let urls = pasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL], !urls.isEmpty {
            controller.receiveFiles?(urls, index)
            return controller.receiveFiles != nil
        }
        guard pasteboard.string(forType: .string) == nil, let receive = controller.receiveImage else { return false }
        if let png = pasteboard.data(forType: .png) {
            receive(png)
            return true
        }
        if let tiff = pasteboard.data(forType: .tiff), let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) {
            receive(png)
            return true
        }
        return false
    }

    private func asReference(_ body: () -> Void) {
        controller?.pendingAuthor = .reference
        body()
        controller?.pendingAuthor = nil
    }
    static let verticalInset: CGFloat = 28

    // MARK: Folded sections

    private var folds: [Fold] = []
    private var foldMarkers: [NSButton] = []

    /// A "⋯ 12 lines" marker after each folded heading; a click opens the section.
    func show(_ folds: [Fold]) {
        self.folds = folds
        while foldMarkers.count > folds.count { foldMarkers.removeLast().removeFromSuperview() }
        while foldMarkers.count < folds.count {
            let marker = NSButton(title: "", target: self, action: #selector(openFold(_:)))
            marker.bezelStyle = .accessoryBar
            marker.controlSize = .small
            marker.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
            marker.contentTintColor = .secondaryLabelColor
            marker.toolTip = FoldMarker.hint
            marker.setAccessibilityIdentifier("fold-marker")
            addSubview(marker)
            foldMarkers.append(marker)
        }
        for (marker, fold) in zip(foldMarkers, folds) {
            marker.title = FoldMarker.title(fold)
            marker.tag = fold.heading
            marker.sizeToFit()
        }
        placeFoldMarkers()
    }

    private func placeFoldMarkers() {
        guard let layout = textLayoutManager else { return }
        for (marker, fold) in zip(foldMarkers, folds) {
            guard let caret = layout.caretFrame(at: fold.headingEnd) else { continue }
            marker.setFrameOrigin(NSPoint(x: caret.maxX + textContainerOrigin.x + 10,
                                          y: caret.midY + textContainerOrigin.y - marker.frame.height / 2))
        }
    }

    @objc private func openFold(_ sender: NSButton) { controller?.toggleFold(heading: sender.tag) }

    // MARK: The fold button beside a heading (shown while the pointer is on its line)

    private var foldButton: NSButton?
    private var hoverArea: NSTrackingArea?
    /// The line the pointer was last on, and the heading found there: the outline is read once per line.
    private var hoveredLine: Int?

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let hoverArea { removeTrackingArea(hoverArea) }
        let area = NSTrackingArea(rect: .zero, options: [.mouseMoved, .mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect], owner: self)
        addTrackingArea(area)
        hoverArea = area
    }

    override func mouseMoved(with event: NSEvent) {
        super.mouseMoved(with: event)
        let point = convert(event.locationInWindow, from: nil)
        // Over the button itself the line is still its heading's.
        if let foldButton, !foldButton.isHidden, foldButton.frame.insetBy(dx: -6, dy: -4).contains(point) { return }
        let ns = string as NSString
        let line = ns.lineRange(for: NSRange(location: min(characterIndexForInsertion(at: point), ns.length), length: 0)).location
        guard line != hoveredLine else { return }
        hoveredLine = line
        showFoldButton(Folds.foldableHeading(at: line, in: string))
    }

    override func mouseExited(with event: NSEvent) {
        super.mouseExited(with: event)
        hoveredLine = nil
        showFoldButton(nil)
    }

    override func didChangeText() {
        super.didChangeText()
        hoveredLine = nil
        showFoldButton(nil)
    }

    private func showFoldButton(_ heading: Int?) {
        // A folded heading has its marker instead.
        guard let heading, !folds.contains(where: { $0.heading == heading }), let layout = textLayoutManager,
              let caret = layout.caretFrame(at: heading) else {
            foldButton?.isHidden = true
            return
        }
        let button = foldButton ?? {
            let made = NSButton(image: NSImage(systemSymbolName: "chevron.down", accessibilityDescription: FoldCommand.fold.title) ?? NSImage(),
                                target: self, action: #selector(foldHovered(_:)))
            made.isBordered = false
            made.contentTintColor = .tertiaryLabelColor
            made.toolTip = FoldCommand.fold.title
            made.setAccessibilityIdentifier("fold-button")
            made.frame.size = NSSize(width: 18, height: 18)
            addSubview(made)
            foldButton = made
            return made
        }()
        button.tag = heading
        button.setFrameOrigin(NSPoint(x: max(2, caret.minX + textContainerOrigin.x - 26), y: caret.midY + textContainerOrigin.y - 9))
        button.isHidden = false
    }

    @objc private func foldHovered(_ sender: NSButton) {
        sender.isHidden = true
        hoveredLine = nil
        controller?.toggleFold(heading: sender.tag)
    }

    override func layout() {
        super.layout()
        if !foldMarkers.isEmpty { placeFoldMarkers() }
    }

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

/// A menu item that runs a closure (its target, kept alive by the item).
@MainActor
func menuItem(_ title: String, _ block: @escaping () -> Void) -> NSMenuItem {
    let target = MenuAction(block)
    let item = NSMenuItem(title: title, action: #selector(MenuAction.run), keyEquivalent: "")
    item.target = target
    item.representedObject = target
    return item
}

final class MenuAction: NSObject {
    private let block: () -> Void
    init(_ block: @escaping () -> Void) { self.block = block }
    @objc func run() { block() }
}

import MarginKit
import SwiftUI
#if os(macOS)
import AppKit
typealias PlatformFont = NSFont
typealias PlatformColor = NSColor
#else
import UIKit
typealias PlatformFont = UIFont
typealias PlatformColor = UIColor
#endif

/// Margin's accent: warm orange, a little lighter in the dark (the Tauri app's --accent).
extension PlatformColor {
    static var marginAccent: PlatformColor {
        #if os(macOS)
        // A chosen system accent (not Multicolor): its hue and chroma at Margin's lightness, so
        // contrast holds whatever colour it is (the Tauri app's systemAccent.ts).
        if let system = SystemAccent.current {
            return .oklch(lightLightness: 0.6, darkLightness: 0.74, chroma: system.c, hue: system.h)
        }
        return PlatformColor(name: "MarginAccent") { appearance in
            appearance.bestMatch(from: [.darkAqua, .vibrantDark]) != nil
                ? PlatformColor(srgbRed: 0.92, green: 0.57, blue: 0.29, alpha: 1)
                : PlatformColor(srgbRed: 0.80, green: 0.42, blue: 0.16, alpha: 1)
        }
        #else
        PlatformColor { traits in
            traits.userInterfaceStyle == .dark
                ? PlatformColor(red: 0.92, green: 0.57, blue: 0.29, alpha: 1)
                : PlatformColor(red: 0.80, green: 0.42, blue: 0.16, alpha: 1)
        }
        #endif
    }

    static var editorText: PlatformColor {
        #if os(macOS)
        .textColor
        #else
        .label
        #endif
    }

    static var editorMarkup: PlatformColor {
        #if os(macOS)
        .tertiaryLabelColor
        #else
        .tertiaryLabel
        #endif
    }

    static var editorSecondary: PlatformColor {
        #if os(macOS)
        .secondaryLabelColor
        #else
        .secondaryLabel
        #endif
    }

    static var editorCodeBackground: PlatformColor {
        #if os(macOS)
        .quaternaryLabelColor.withAlphaComponent(0.12)
        #else
        .quaternarySystemFill
        #endif
    }
}

extension Color {
    /// One value, not a new one per read: a `.tint` given a fresh dynamic colour on every render
    /// looks changed every time and redraws the whole window. On the Mac it's refreshed when the
    /// system accent colour changes (`refreshMarginAccent`).
    #if os(macOS)
    static private(set) var marginAccent = Color(PlatformColor.marginAccent)

    @MainActor static func refreshMarginAccent() { marginAccent = Color(PlatformColor.marginAccent) }
    #else
    static let marginAccent = Color(PlatformColor.marginAccent)
    #endif
}

#if os(macOS)
/// The Mac's accent colour when the writer chose one (System Settings ▸ Appearance); nil for
/// Multicolor, which lets Margin keep its amber. Multicolor is the absence of a choice: the
/// global `AppleAccentColor` key isn't set.
enum SystemAccent {
    static var current: (h: CGFloat, c: CGFloat)? {
        guard UserDefaults.standard.object(forKey: "AppleAccentColor") != nil,
              let rgb = NSColor.controlAccentColor.usingColorSpace(.sRGB) else { return nil }
        let accent = Oklch.accent(srgbRed: rgb.redComponent, green: rgb.greenComponent, blue: rgb.blueComponent)
        return (CGFloat(accent.h), CGFloat(accent.c))
    }

    /// Posted when the writer changes the accent colour (or highlight colour) in System Settings.
    static let changed = Notification.Name("AppleColorPreferencesChangedNotification")
}
#endif

/// The editor's look: the chosen typeface at the chosen size.
struct EditorStyle: Equatable {
    var font: EditorFont
    var size: CGFloat

    func face(bold: Bool = false, italic: Bool = false) -> PlatformFont {
        let faces = font.faces
        let name = bold ? faces.bold : italic ? faces.italic : faces.regular
        return PlatformFont(name: name, size: size) ?? .monospacedSystemFont(ofSize: size, weight: bold ? .semibold : .regular)
    }

    var code: PlatformFont {
        PlatformFont(name: EditorFont.mono.faces.regular, size: size * 0.94) ?? .monospacedSystemFont(ofSize: size * 0.94, weight: .regular)
    }

    var paragraph: NSParagraphStyle {
        let style = NSMutableParagraphStyle()
        style.lineHeightMultiple = 1.3
        style.paragraphSpacing = size * 0.35
        return style
    }

    var baseAttributes: [NSAttributedString.Key: Any] {
        [.font: face(), .foregroundColor: PlatformColor.editorText, .paragraphStyle: paragraph]
    }

    /// The width of one character, for the line-width setting.
    var characterWidth: CGFloat {
        ("0" as NSString).size(withAttributes: [.font: face()]).width
    }
}

/// Styles Markdown source in a text storage, iA Writer-style: every character stays, headings
/// and emphasis show as such, the markup is faint.
enum MarkdownStyler {
    /// Styles the whole text; `extras` (Style Check, parts of speech, authors) go over the styling,
    /// `dimmed` ranges (focus mode) are drawn faint over everything, and `hidden` ranges (folded
    /// sections) take no room at all.
    static func apply(to storage: NSTextStorage, style: EditorStyle, extras: [(NSRange, [NSAttributedString.Key: Any])] = [], dimmed: [NSRange] = [],
                      hidden: [NSRange] = []) {
        let full = NSRange(location: 0, length: storage.length)
        storage.beginEditing()
        storage.setAttributes(style.baseAttributes, range: full)
        for span in MarkdownHighlighter.spans(in: storage.string) where NSMaxRange(span.range) <= storage.length {
            storage.addAttributes(attributes(span.style, style), range: span.range)
        }
        for (range, attributes) in extras where NSMaxRange(range) <= storage.length {
            storage.addAttributes(attributes, range: range)
        }
        for range in dimmed where NSMaxRange(range) <= storage.length {
            storage.addAttribute(.foregroundColor, value: PlatformColor.editorMarkup, range: range)
        }
        for range in hidden where NSMaxRange(range) <= storage.length {
            storage.setAttributes(foldedAttributes, range: range)
        }
        storage.endEditing()
    }

    /// Folded lines stay in the text and are laid out with no height: nothing of them shows.
    static let foldedLineHeight: CGFloat = 0.01
    static var foldedAttributes: [NSAttributedString.Key: Any] {
        let paragraph = NSMutableParagraphStyle()
        paragraph.minimumLineHeight = foldedLineHeight
        paragraph.maximumLineHeight = foldedLineHeight
        return [.font: PlatformFont.systemFont(ofSize: foldedLineHeight), .foregroundColor: PlatformColor.clear, .paragraphStyle: paragraph]
    }

    static func attributes(_ kind: MarkdownStyle, _ style: EditorStyle) -> [NSAttributedString.Key: Any] {
        switch kind {
        case .heading: [.font: style.face(bold: true)]
        case .markup: [.foregroundColor: PlatformColor.editorMarkup]
        case .strong: [.font: style.face(bold: true)]
        case .emphasis: [.font: style.face(italic: true)]
        case .strikethrough: [.strikethroughStyle: NSUnderlineStyle.single.rawValue, .foregroundColor: PlatformColor.editorSecondary]
        case .code: [.font: style.code, .backgroundColor: PlatformColor.editorCodeBackground]
        case .codeBlock: [.font: style.code, .foregroundColor: PlatformColor.editorSecondary]
        case .link: [.foregroundColor: PlatformColor.marginAccent]
        case .quote: [.foregroundColor: PlatformColor.editorSecondary]
        case .tag: [.foregroundColor: PlatformColor.marginAccent]
        }
    }
}

/// What the editor's buttons and menus act on: the text view on screen.
@Observable
final class EditorController {
    /// The selection in the editor (UTF-16), kept by the text view's delegate: the one observed
    /// thing here, so the outline and Statistics follow the caret without polling.
    var selection = NSRange(location: 0, length: 0)

    #if os(macOS)
    @ObservationIgnored weak var textView: NSTextView?
    #else
    @ObservationIgnored weak var textView: UITextView?
    #endif

    func perform(_ command: MarkdownCommand) {
        guard let textView else { return }
        #if os(macOS)
        let text = textView.string
        #else
        let text = textView.text ?? ""
        #endif
        apply(MarkdownEditing.edit(command, text: text, selection: textView.selectedRange))
    }

    /// Files dropped or pasted on the text (the drop point, if known): images become content
    /// blocks there, documents come into the library. Set by the screen that shows the editor.
    @ObservationIgnored var receiveFiles: (([URL], Int?) -> Void)?
    /// An image pasted as data (a screenshot, a copied picture), as PNG.
    @ObservationIgnored var receiveImage: ((Data) -> Void)?
    /// A dropped or pasted file that couldn't be read: its name, and why.
    @ObservationIgnored var dropFailed: ((String, Error?) -> Void)?
    /// A [[wikilink]] clicked in the text: its name.
    @ObservationIgnored var openWikilink: ((String) -> Void)?
    /// Runs an assistant action on the selection (the editor's right-click ▸ AI), in the panel.
    @ObservationIgnored var runAssistant: ((AssistantAction) -> Void)?
    /// Marks the selection as written by someone (right-click and Edit ▸ Mark Selection As).
    @ObservationIgnored var markSelection: ((Author) -> Void)?
    /// Document names for a [[ being typed, best first.
    @ObservationIgnored var wikilinkNames: ((String) -> [String])?

    /// The selected text, or nil when nothing is selected.
    var selectedText: String? {
        guard let textView else { return nil }
        #if os(macOS)
        let (text, range) = (textView.string, textView.selectedRange())
        #else
        let (text, range) = (textView.text ?? "", textView.selectedRange)
        #endif
        return range.length > 0 ? (text as NSString).substring(with: range) : nil
    }

    /// The first line showing in the editor (0-based), for Split Preview; kept only while
    /// `reportsScroll` is on.
    var topLine = 0
    @ObservationIgnored var reportsScroll = false

    /// The editor scrolled: the character at the top of what shows. Told a moment later, so a
    /// scroll that happens inside a view update never changes what views observe during it.
    func scrolled(toCharacter index: Int) {
        guard reportsScroll, let (text, _) = textAndSelection else { return }
        let ns = text as NSString
        var line = 0, at = 0
        let end = min(max(0, index), ns.length)
        while at < end {
            let found = ns.range(of: "\n", range: NSRange(location: at, length: end - at))
            if found.location == NSNotFound { break }
            line += 1
            at = found.location + 1
        }
        guard line != topLine else { return }
        DispatchQueue.main.async { [weak self] in
            if self?.topLine != line { self?.topLine = line }
        }
    }

    /// The folded sections (View ▸ Fold Section), and the editor's way to draw them again.
    @ObservationIgnored var folds = Folds()
    @ObservationIgnored var showFolds: (() -> Void)?

    /// Who the next change is by (the editor's authorship tracking reads it once).
    @ObservationIgnored var pendingAuthor: Author?
    /// iOS: a programmatic replace doesn't ask the delegate first, so the editor is told of the
    /// controller's own edits here (range, replacement, author).
    @ObservationIgnored var willEdit: ((NSRange, String, Author) -> Void)?

    /// The selection, or the whole text when nothing is selected (what the assistant works on).
    func target() -> (range: NSRange, text: String)? {
        guard let textView else { return nil }
        #if os(macOS)
        let text = textView.string
        let selection = textView.selectedRange()
        #else
        let text = textView.text ?? ""
        let selection = textView.selectedRange
        #endif
        let ns = text as NSString
        let range = selection.length > 0 ? selection : NSRange(location: 0, length: ns.length)
        return (range, ns.substring(with: range))
    }

    /// Makes the change through the text view (so it can be undone), as written by `author`.
    func apply(_ edit: TextEdit, author: Author) {
        pendingAuthor = author
        apply(edit)
        pendingAuthor = nil
    }

    /// Makes the change through the text view, so it can be undone.
    func apply(_ edit: TextEdit) {
        guard let textView else { return }
        #if os(macOS)
        guard edit.range.location >= 0, edit.range.length >= 0, NSMaxRange(edit.range) <= (textView.string as NSString).length else { return }
        guard textView.shouldChangeText(in: edit.range, replacementString: edit.replacement) else { return }
        textView.textStorage?.replaceCharacters(in: edit.range, with: edit.replacement)
        textView.didChangeText()
        textView.setSelectedRange(edit.selection)
        textView.window?.makeFirstResponder(textView)
        #else
        let length = (textView.text as NSString?)?.length ?? 0
        guard edit.range.location >= 0, edit.range.length >= 0, NSMaxRange(edit.range) <= length else { return }
        guard let start = textView.position(from: textView.beginningOfDocument, offset: edit.range.location),
              let end = textView.position(from: start, offset: edit.range.length),
              let range = textView.textRange(from: start, to: end) else { return }
        willEdit?(edit.range, edit.replacement, pendingAuthor ?? .human)
        textView.replace(range, withText: edit.replacement)
        textView.selectedRange = edit.selection
        #endif
    }

    /// A range from elsewhere (the library's copy of the text, an outline made a moment ago) may
    /// reach past the text on screen; a text view raises an exception for one that does.
    func clamped(_ range: NSRange) -> NSRange {
        let length = ((textAndSelection?.0 ?? "") as NSString).length
        let location = min(max(0, range.location), length)
        return NSRange(location: location, length: min(max(0, range.length), length - location))
    }

    /// Selects `range` and scrolls it into view (a palette hit).
    func select(_ range: NSRange) {
        guard let textView else { return }
        let range = clamped(range)
        open(foldsTouching: range)
        #if os(macOS)
        textView.setSelectedRange(range)
        textView.scrollRangeToVisible(range)
        textView.showFindIndicator(for: range)
        textView.window?.makeFirstResponder(textView)
        #else
        textView.selectedRange = range
        textView.scrollRangeToVisible(range)
        #endif
    }

    /// Puts the caret at `location` and scrolls it into view (the outline).
    func reveal(_ location: Int) {
        guard let textView else { return }
        let range = clamped(NSRange(location: location, length: 0))
        open(foldsTouching: range)
        #if os(macOS)
        textView.setSelectedRange(range)
        textView.scrollRangeToVisible(range)
        textView.window?.makeFirstResponder(textView)
        #else
        textView.selectedRange = range
        textView.scrollRangeToVisible(range)
        #endif
    }

    /// The system's Find (and Replace) for this document.
    func find(replacing: Bool) {
        guard let textView else { return }
        #if os(macOS)
        let action: NSTextFinder.Action = replacing ? .showReplaceInterface : .showFindInterface
        let item = NSMenuItem()
        item.tag = action.rawValue
        textView.window?.makeFirstResponder(textView)
        textView.performTextFinderAction(item)
        #else
        textView.findInteraction?.presentFindNavigator(showingReplace: replacing)
        #endif
    }

    func undo() { textView?.undoManager?.undo() }
    func redo() { textView?.undoManager?.redo() }
}

import AVFoundation
import MarginKit
import NaturalLanguage
import SwiftUI
import UniformTypeIdentifiers
#if os(macOS)
import AppKit
#else
import UIKit
#endif

/// A [[wikilink]] as a link in the editor's text: `margin-wiki:<name>`, read back on a click.
enum WikilinkURL {
    static let scheme = "margin-wiki"

    static func make(_ name: String) -> URL? {
        var parts = URLComponents()
        parts.scheme = scheme
        parts.path = name
        return parts.url
    }

    static func name(_ url: URL) -> String? {
        guard url.scheme == scheme else { return nil }
        return URLComponents(url: url, resolvingAgainstBaseURL: false)?.path
    }
}

/// Edit ▸ Copy as HTML and Copy as Rich Text: the selection, or the whole document, rendered as
/// the preview renders it. HTML puts the source on the clipboard; Rich Text puts formatted text
/// (for Mail, Notes, Pages) with the Markdown as the plain fallback. The Tauri app's copyDoc.ts.
enum CopyAs {
    enum Kind { case html, rich }

    /// Copies and returns what to say ("Copied the selection as HTML").
    static func copy(_ kind: Kind, markdown: String, isSelection: Bool, embed: (String) -> EmbedContent) -> String {
        let html = HTMLExport.blocks(MarkdownParser.blocks(markdown), embed: embed)
        switch kind {
        case .html:
            write(plain: html, html: nil, rtf: nil)
        case .rich:
            let rtf = NSAttributedString.fromHTML(html).flatMap {
                try? $0.data(from: NSRange(location: 0, length: $0.length), documentAttributes: [.documentType: NSAttributedString.DocumentType.rtf])
            }
            write(plain: markdown, html: html, rtf: rtf)
        }
        switch (isSelection, kind) {
        case (true, .html): return String(localized: "Copied the selection as HTML")
        case (true, .rich): return String(localized: "Copied the selection as rich text")
        case (false, .html): return String(localized: "Copied the document as HTML")
        case (false, .rich): return String(localized: "Copied the document as rich text")
        }
    }

    private static func write(plain: String, html: String?, rtf: Data?) {
        #if os(macOS)
        let board = NSPasteboard.general
        board.clearContents()
        if let html { board.setString(html, forType: .html) }
        if let rtf { board.setData(rtf, forType: .rtf) }
        board.setString(plain, forType: .string)
        #else
        var item: [String: Any] = [UTType.plainText.identifier: plain]
        if let html { item[UTType.html.identifier] = html }
        if let rtf { item[UTType.rtf.identifier] = rtf }
        UIPasteboard.general.items = [item]
        #endif
    }
}

extension NSAttributedString {
    static func fromHTML(_ html: String) -> NSAttributedString? {
        let page = "<meta charset=\"utf-8\">" + html
        return try? NSAttributedString(data: Data(page.utf8), options: [.documentType: NSAttributedString.DocumentType.html,
                                                                        .characterEncoding: String.Encoding.utf8.rawValue], documentAttributes: nil)
    }
}

/// Edit ▸ Listen: reads the selection or the document aloud with the system's voices (on the
/// device), in the text's language, a paragraph at a time; choosing it again stops. The Tauri
/// app's listen.ts, with AVSpeechSynthesizer.
@MainActor
final class Listener: NSObject, AVSpeechSynthesizerDelegate {
    static let shared = Listener()
    private let synthesizer = AVSpeechSynthesizer()
    private(set) var isSpeaking = false

    override init() {
        super.init()
        synthesizer.delegate = self
    }

    /// Starts reading, or stops a reading; false when there's nothing to read.
    @discardableResult
    func toggle(_ markdown: String) -> Bool {
        if synthesizer.isSpeaking {
            synthesizer.stopSpeaking(at: .immediate)
            isSpeaking = false
            return true
        }
        let paragraphs = Speakable.paragraphs(markdown)
        guard !paragraphs.isEmpty else { return false }
        let recognizer = NLLanguageRecognizer()
        recognizer.processString(paragraphs.joined(separator: " "))
        let voice = recognizer.dominantLanguage.flatMap { AVSpeechSynthesisVoice(language: $0.rawValue) }
        for paragraph in paragraphs {
            let utterance = AVSpeechUtterance(string: paragraph)
            utterance.voice = voice
            utterance.postUtteranceDelay = 0.25
            synthesizer.speak(utterance)
        }
        isSpeaking = true
        return true
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in if !self.synthesizer.isSpeaking { self.isSpeaking = false } }
    }
}

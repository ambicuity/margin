#if canImport(AppKit)
import AppKit
#elseif canImport(UIKit)
import UIKit
#endif
import CoreText
import Foundation

/// RTF on every device, and Word 97 (.doc) and OpenDocument (.odt) on the Mac, read by the
/// system's text system (the Tauri app runs the Mac's `textutil`, which is the same engine) and
/// written as Margin Markdown: paragraphs, bold, italic, struck text, links and lists. Like the
/// Tauri app's, the file must start the way its kind does (src-tauri/src/convert.rs).
public enum OfficeImport {
    static let signatures: [String: [UInt8]] = [
        "doc": [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1], // OLE2 compound file
        "rtf": Array("{\\rtf".utf8),
        "odt": [0x50, 0x4B, 0x03, 0x04], // zip
    ]
    public static let extensions: Set<String> = ["rtf", "doc", "odt"]

    public static func looksLike(_ data: Data, ext: String) -> Bool {
        guard let signature = signatures[ext.lowercased()] else { return false }
        return data.starts(with: signature)
    }

    public static func markdown(from data: Data, ext: String) throws -> String {
        let ext = ext.lowercased()
        guard signatures[ext] != nil else { throw ImportError.unsupported(ext) }
        guard looksLike(data, ext: ext) else { throw ImportError.notValid(ext) }
        let type: NSAttributedString.DocumentType
        switch ext {
        case "rtf": type = .rtf
        #if os(macOS)
        case "doc": type = .docFormat
        case "odt": type = .openDocument
        #endif
        default: throw ImportError.needsMac(ext)
        }
        let text: NSAttributedString
        do {
            text = try NSAttributedString(data: data, options: [.documentType: type], documentAttributes: nil)
        } catch {
            throw ImportError.notValid(ext)
        }
        return markdown(from: text)
    }

    /// Rich text as Margin Markdown.
    public static func markdown(from text: NSAttributedString) -> String {
        let string = text.string as NSString
        var blocks: [MarkdownWriter.Block] = []
        // Numbered lists count their own items (iOS has no `itemNumber(in:at:)`).
        var numbers: [ObjectIdentifier: Int] = [:]
        var location = 0
        while location < string.length {
            let range = string.paragraphRange(for: NSRange(location: location, length: 0))
            location = NSMaxRange(range)
            var segments: [MarkdownWriter.Segment] = []
            text.enumerateAttributes(in: range) { attributes, run, _ in
                let piece = string.substring(with: run).replacingOccurrences(of: "\n", with: "").replacingOccurrences(of: "\u{2029}", with: "")
                let traits = symbolicTraits(attributes[.font])
                segments.append(.init(text: piece.replacingOccurrences(of: "\u{2028}", with: "\n"),
                                      bold: traits.contains(.traitBold), italic: traits.contains(.traitItalic),
                                      strike: (attributes[.strikethroughStyle] as? Int ?? 0) != 0,
                                      link: webLink(attributes[.link])))
            }
            let style = text.attribute(.paragraphStyle, at: range.location, effectiveRange: nil) as? NSParagraphStyle
            let lists = style?.textLists ?? []
            if let list = lists.last {
                // The system writes the marker into the text ("\t•\t", "\t1.\t"): it's Markdown's now.
                stripMarker(&segments)
                let body = MarkdownWriter.inline(segments).trimmingCharacters(in: .whitespaces)
                guard !body.isEmpty else { continue }
                let indent = String(repeating: "  ", count: lists.count - 1)
                let ordered = !["{disc}", "{circle}", "{square}", "{hyphen}", "{diamond}", "{box}", "{check}"].contains(list.markerFormat.rawValue)
                let number = numbers[ObjectIdentifier(list)].map { $0 + 1 } ?? list.startingItemNumber
                numbers[ObjectIdentifier(list)] = number
                let marker = ordered ? "\(number). " : "- "
                blocks.append(.item(indent + marker + body))
            } else if let marker = typedMarker(segments.map(\.text).joined()) {
                // Word 97 files keep their list markers as text ("•⇥apples", "1⇥first").
                stripMarker(&segments)
                let body = MarkdownWriter.inline(segments).trimmingCharacters(in: .whitespaces)
                if !body.isEmpty { blocks.append(.item(marker + body)) }
            } else {
                let body = MarkdownWriter.inline(segments).trimmingCharacters(in: .whitespaces).replacingOccurrences(of: "\n", with: "  \n")
                if !body.isEmpty { blocks.append(.paragraph(body)) }
            }
        }
        return MarkdownWriter.document(blocks)
    }

    /// The Markdown marker for a list marker typed before a tab, or nil.
    static func typedMarker(_ text: String) -> String? {
        if text.firstMatch(of: /^\t?[•◦▪‣–\-]\t/) != nil { return "- " }
        if let match = text.firstMatch(of: /^\t?(\d{1,3})[.)]?\t/) { return "\(match.1). " }
        return nil
    }

    private static func stripMarker(_ segments: inout [MarkdownWriter.Segment]) {
        var joined = segments.map(\.text).joined()
        guard let marker = joined.firstMatch(of: /^\t?[^\t]{0,8}\t/) else { return }
        var drop = marker.0.count
        joined.removeFirst(drop)
        for i in segments.indices where drop > 0 {
            let cut = min(drop, segments[i].text.count)
            segments[i].text.removeFirst(cut)
            drop -= cut
        }
    }

    private static func webLink(_ value: Any?) -> String? {
        let link = (value as? URL)?.absoluteString ?? (value as? String)
        guard let link, link.hasPrefix("http://") || link.hasPrefix("https://") || link.hasPrefix("mailto:") else { return nil }
        return link
    }

    private static func symbolicTraits(_ font: Any?) -> CTFontSymbolicTraits {
        #if canImport(AppKit)
        guard let font = font as? NSFont else { return [] }
        #else
        guard let font = font as? UIFont else { return [] }
        #endif
        return CTFontGetSymbolicTraits(font as CTFont)
    }
}

import Foundation
import NaturalLanguage

/// Focus mode: what stays bright while the rest of the text dims.
public enum FocusUnit: String, CaseIterable, Sendable {
    case sentence, paragraph
}

public enum FocusRange {
    /// The sentence or paragraph around `location` (UTF-16), or nil in an empty paragraph.
    public static func range(_ unit: FocusUnit, in text: String, at location: Int) -> NSRange? {
        let ns = text as NSString
        guard ns.length > 0 else { return nil }
        let paragraph = self.paragraph(ns, at: min(location, ns.length))
        guard paragraph.length > 0 else { return nil }
        if unit == .paragraph { return paragraph }
        let body = ns.substring(with: paragraph)
        let tokenizer = NLTokenizer(unit: .sentence)
        tokenizer.string = body
        let local = max(0, min(location - paragraph.location, (body as NSString).length))
        var found: NSRange?
        tokenizer.enumerateTokens(in: body.startIndex..<body.endIndex) { range, _ in
            let r = NSRange(range, in: body)
            // The caret at the end of a sentence still belongs to it.
            if local >= r.location && local <= NSMaxRange(r) {
                found = NSRange(location: paragraph.location + r.location, length: trimmedLength(body as NSString, r))
                return false
            }
            return true
        }
        return found ?? paragraph
    }

    /// The run of non-blank lines around `location`.
    static func paragraph(_ ns: NSString, at location: Int) -> NSRange {
        func isBlank(_ line: NSRange) -> Bool {
            ns.substring(with: line).trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        }
        var line = ns.lineRange(for: NSRange(location: min(location, max(0, ns.length - 1)), length: 0))
        if location == ns.length, location > 0, ns.character(at: location - 1) == 10 {
            return NSRange(location: location, length: 0)
        }
        if isBlank(line) { return NSRange(location: line.location, length: 0) }
        var start = line.location
        while start > 0 {
            let previous = ns.lineRange(for: NSRange(location: start - 1, length: 0))
            if isBlank(previous) { break }
            start = previous.location
        }
        var end = NSMaxRange(line)
        while end < ns.length {
            line = ns.lineRange(for: NSRange(location: end, length: 0))
            if isBlank(line) { break }
            end = NSMaxRange(line)
        }
        var length = end - start
        while length > 0, [10, 13].contains(ns.character(at: start + length - 1)) { length -= 1 }
        return NSRange(location: start, length: length)
    }

    static func trimmedLength(_ ns: NSString, _ r: NSRange) -> Int {
        var length = r.length
        while length > 0, let scalar = UnicodeScalar(ns.character(at: r.location + length - 1)), CharacterSet.whitespacesAndNewlines.contains(scalar) {
            length -= 1
        }
        return length
    }
}

import Foundation

/// A heading of the document, for the outline (jump to it).
public struct OutlineItem: Hashable, Identifiable, Sendable {
    public let level: Int
    public let title: String
    /// Where the heading line starts (UTF-16, as text views count).
    public let location: Int
    public var id: Int { location }
}

public enum Outline {
    /// The headings, in order; never one inside a code block.
    public static func items(_ text: String) -> [OutlineItem] {
        let ns = text as NSString
        var items: [OutlineItem] = []
        var inFence = false
        var location = 0
        while location < ns.length {
            let line = ns.lineRange(for: NSRange(location: location, length: 0))
            let content = ns.substring(with: line).trimmingCharacters(in: .newlines)
            let trimmed = content.trimmingCharacters(in: .whitespaces)
            if trimmed.hasPrefix("```") || trimmed.hasPrefix("~~~") {
                inFence.toggle()
            } else if !inFence, let m = content.wholeMatch(of: /(#{1,6})\s+(.*?)\s*#*\s*/), !m.output.2.isEmpty {
                items.append(OutlineItem(level: m.output.1.count, title: String(m.output.2), location: line.location))
            }
            location = NSMaxRange(line)
        }
        return items
    }
}

import Foundation

/// The Statistics panel: words (the word count's own counter), characters with and without
/// spaces (as people count them: an emoji is one), sentences and paragraphs of prose — headings,
/// code and frontmatter left out, list items and quotes counted — and reading time. The Tauri
/// app's `textStats` (src/lib/text/stats.ts).
public struct DocumentStatistics: Equatable, Sendable {
    public var words: Int
    public var characters: Int
    public var charactersNoSpaces: Int
    public var sentences: Int
    public var paragraphs: Int
    public var readingMinutes: Int

    public init(words: Int, characters: Int, charactersNoSpaces: Int, sentences: Int, paragraphs: Int, readingMinutes: Int) {
        (self.words, self.characters, self.charactersNoSpaces) = (words, characters, charactersNoSpaces)
        (self.sentences, self.paragraphs, self.readingMinutes) = (sentences, paragraphs, readingMinutes)
    }

    public init(_ text: String) {
        let trimmed = text.replacingOccurrences(of: "\r", with: "").trimmingCharacters(in: .whitespacesAndNewlines)
        let words = TextStats.words(trimmed)
        let blocks = Self.proseBlocks(trimmed)
        self.init(words: words,
                  characters: trimmed.replacingOccurrences(of: "\n", with: "").unicodeScalars.count,
                  charactersNoSpaces: trimmed.unicodeScalars.filter { !CharacterSet.whitespacesAndNewlines.contains($0) }.count,
                  sentences: blocks.reduce(0) { $0 + Self.sentences(in: $1) },
                  paragraphs: blocks.count,
                  readingMinutes: words == 0 ? 0 : TextStats.readingMinutes(words: words))
    }

    nonisolated(unsafe) static let fence = /^ {0,3}(`{3,}|~{3,})/
    nonisolated(unsafe) static let heading = /^ {0,3}#{1,6}(\s|$)/
    nonisolated(unsafe) static let setext = /^ {0,3}(=+|-+)\s*$/
    nonisolated(unsafe) static let frontmatterEnd = /^(---|\.\.\.)\s*$/
    /// A sentence end: full-width 。！？, or . ! ? … (closing quotes or brackets after) before a space or the end.
    nonisolated(unsafe) static let terminator = /[。！？]+[」』）]*|[.!?…]+["'”’)\]]*(?=\s|$)/
    static let abbreviations: Set<String> = ["e.g", "i.e", "mr", "mrs", "ms", "dr", "prof", "st", "jr", "sr", "vs", "cf", "approx"]

    static func hasLetter<S: StringProtocol>(_ s: S) -> Bool { s.unicodeScalars.contains { CharacterSet.letters.contains($0) } }

    /// Runs of non-blank lines outside code fences, without headings.
    static func proseBlocks(_ text: String) -> [String] {
        var lines = text.split(separator: "\n", omittingEmptySubsequences: false).map(String.init)
        if lines.first?.trimmingCharacters(in: .whitespaces) == "---",
           let close = lines.indices.dropFirst().first(where: { lines[$0].wholeMatch(of: frontmatterEnd) != nil }) {
            lines = Array(lines[(close + 1)...])
        }
        var blocks: [String] = [], current: [String] = []
        var inFence = false
        func flush() {
            if current.contains(where: hasLetter) { blocks.append(current.joined(separator: "\n")) }
            current = []
        }
        for line in lines {
            if line.firstMatch(of: fence) != nil {
                flush()
                inFence.toggle()
            } else if inFence {
                continue
            } else if line.wholeMatch(of: setext) != nil, !current.isEmpty {
                current = [] // The lines above an underline are a heading, not prose.
            } else if line.trimmingCharacters(in: .whitespaces).isEmpty || line.firstMatch(of: heading) != nil || line.wholeMatch(of: setext) != nil {
                flush()
            } else {
                current.append(line)
            }
        }
        flush()
        return blocks
    }

    static func sentences(in block: String) -> Int {
        var count = 0
        var last = block.startIndex
        for match in block.matches(of: terminator) {
            let before = block[..<match.range.lowerBound]
            let word = String(before.reversed().prefix(while: { $0.isASCII && ($0.isLetter || $0 == ".") }).reversed()).lowercased()
            if match.output == "." && abbreviations.contains(word) { continue }
            count += 1
            last = match.range.upperBound
        }
        // A paragraph that just stops, without a full stop, is still a sentence.
        return hasLetter(block[last...]) ? count + 1 : count
    }
}

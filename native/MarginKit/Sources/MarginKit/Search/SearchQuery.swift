import Foundation

/// A document as search sees it.
public struct SearchDocument: Sendable {
    public var name: String
    public var text: String
    /// Lower-case tags: the hashtags in the text and the tags set on the file.
    public var tags: [String]

    public init(name: String, text: String, tags: [String]) {
        self.name = name
        self.text = text
        self.tags = tags
    }
}

/// The library's search language, as the Tauri app reads it (src/lib/search/query.ts), so a
/// smart folder finds the same documents in both apps: words (all must appear), "exact phrases",
/// -exclusions, OR, name:, #tag, NEAR(a, b, n) and [ ] / [x] tasks. Broken syntax degrades to
/// plain words; nothing here throws.
public struct SearchQuery: Sendable {
    indirect enum Term: Sendable {
        case text(String, nameOnly: Bool)
        case tag(String)
        case task(done: Bool)
        case near(String, String, Int)
        case or([Clause])
    }

    struct Clause: Sendable {
        var term: Term
        var negated: Bool
    }

    static let nearDefault = 10
    let clauses: [Clause]

    public init(_ query: String) {
        clauses = Self.group(Self.tokenize(Array(query)))
    }

    public var isEmpty: Bool { clauses.isEmpty }

    public func matches(_ doc: SearchDocument) -> Bool {
        if clauses.isEmpty { return true }
        let prepared = Prepared(doc)
        return clauses.allSatisfy { prepared.test($0.term) != $0.negated }
    }

    // MARK: Reading the query

    enum Token { case clause(Clause), or }

    static func squash(_ s: String) -> String {
        s.lowercased().split(whereSeparator: \.isWhitespace).joined(separator: " ")
    }

    static func tokenize(_ q: [Character]) -> [Token] {
        var tokens: [Token] = []
        var i = 0
        while i < q.count {
            if q[i].isWhitespace { i += 1; continue }
            let (token, next) = readToken(q, i)
            if let token { tokens.append(token) }
            i = next
        }
        return tokens
    }

    static func readToken(_ q: [Character], _ start: Int) -> (Token?, Int) {
        var i = start
        var negated = false
        if q[i] == "-", i + 1 < q.count, !q[i + 1].isWhitespace {
            negated = true
            i += 1
        }
        let rest = String(q[i...])
        func clause(_ term: Term, _ next: Int) -> (Token?, Int) { (.clause(Clause(term: term, negated: negated)), next) }

        if let task = rest.prefixMatch(of: /\[([ xX])\]/) {
            return clause(.task(done: task.output.1 != " "), i + 3)
        }
        if let near = rest.prefixMatch(of: /(?i)near\(([^)]*)\)/) {
            let parts = near.output.1.split(separator: ",", omittingEmptySubsequences: false).map { $0.trimmingCharacters(in: .whitespaces) }
            if parts.count >= 2, !parts[0].isEmpty, !parts[1].isEmpty {
                let n = parts.count > 2 ? Int(parts[2]) ?? 0 : 0
                return clause(.near(parts[0].lowercased(), parts[1].lowercased(), n > 0 ? n : nearDefault), i + near.output.0.count)
            }
        }
        if rest.prefixMatch(of: /(?i)near\(/) != nil, rest.prefixMatch(of: /(?i)near\(([^)]*)\)/) == nil {
            return (nil, i + 5) // unclosed: read what follows as words
        }
        if let tag = rest.prefixMatch(of: /#([\p{L}\p{N}_][\p{L}\p{N}_\/-]*)/) {
            return clause(.tag(tag.output.1.lowercased()), i + tag.output.0.count)
        }
        var nameOnly = false
        if rest.lowercased().hasPrefix("name:") {
            nameOnly = true
            i += 5
        }
        if i < q.count, q[i] == "\"" {
            if let close = q[(i + 1)...].firstIndex(of: "\"") {
                let phrase = squash(String(q[(i + 1)..<close]))
                if !phrase.isEmpty { return clause(.text(phrase, nameOnly: nameOnly), close + 1) }
                return (nil, close + 1) // "" or "  ": nothing to look for
            }
            i += 1 // unclosed quote: ignore it
        }
        var end = i
        while end < q.count, !q[end].isWhitespace { end += 1 }
        let word = String(q[i..<end])
        if !negated, !nameOnly, word == "OR" { return (.or, end) }
        if word.isEmpty || word == "-" { return (nil, max(end, start + 1)) }
        return clause(.text(word.lowercased(), nameOnly: nameOnly), end)
    }

    /// Joins `a OR b OR c` into one clause; a dangling OR is dropped.
    static func group(_ tokens: [Token]) -> [Clause] {
        var clauses: [Clause] = []
        var i = 0
        while i < tokens.count {
            switch tokens[i] {
            case .clause(let c):
                clauses.append(c)
            case .or:
                guard i + 1 < tokens.count, case .clause(let next) = tokens[i + 1], let prev = clauses.popLast() else { break }
                if case .or(let options) = prev.term, !prev.negated {
                    clauses.append(Clause(term: .or(options + [next]), negated: false))
                } else {
                    clauses.append(Clause(term: .or([prev, next]), negated: false))
                }
                i += 1
            }
            i += 1
        }
        return clauses
    }

    // MARK: Matching

    struct Prepared {
        let doc: SearchDocument
        let all: String
        let name: String
        let words: [String]

        init(_ doc: SearchDocument) {
            self.doc = doc
            all = SearchQuery.squash("\(doc.name) \(doc.text)")
            name = SearchQuery.squash(doc.name)
            words = doc.text.lowercased().matches(of: /[\p{L}\p{N}][\p{L}\p{M}\p{N}'’_-]*/).map { String($0.output) }
        }

        func test(_ term: Term) -> Bool {
            switch term {
            case .text(let value, let nameOnly): (nameOnly ? name : all).contains(value)
            case .tag(let tag): doc.tags.contains(tag)
            case .task(let done):
                done ? doc.text.firstMatch(of: /(?m)^[ \t]*(?:[-*+]|\d+[.)])[ \t]+\[[xX]\]/) != nil
                     : doc.text.firstMatch(of: /(?m)^[ \t]*(?:[-*+]|\d+[.)])[ \t]+\[ \]/) != nil
            case .near(let a, let b, let distance): isNear(a, b, distance)
            case .or(let options): options.contains { test($0.term) != $0.negated }
            }
        }

        func isNear(_ a: String, _ b: String, _ distance: Int) -> Bool {
            var lastA = Int.min / 2
            var lastB = Int.min / 2
            for (i, word) in words.enumerated() {
                if a == b {
                    // NEAR(rome, rome): two occurrences within the distance.
                    guard word == a else { continue }
                    if i - lastA <= distance { return true }
                    lastA = i
                    continue
                }
                if word == a { lastA = i }
                if word == b { lastB = i }
                if (word == a || word == b), abs(lastA - lastB) <= distance { return true }
            }
            return false
        }
    }
}

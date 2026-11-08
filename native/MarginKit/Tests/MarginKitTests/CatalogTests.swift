import Foundation
import Testing

/// The native apps' String Catalogs: every string in all 12 languages, plurals with each
/// language's categories, and the same placeholders as the English.
@Suite("Languages (String Catalogs)")
struct CatalogTests {
    static let languages = ["de", "fr", "es", "it", "ja", "ko", "pt-BR", "pt-PT", "ru", "zh-Hans", "zh-Hant"]
    static let pluralCategories: [String: Set<String>] = [
        "de": ["one", "other"], "fr": ["one", "other"], "es": ["one", "other"], "it": ["one", "other"], "pt-BR": ["one", "other"],
        "pt-PT": ["one", "other"], "ru": ["one", "few", "many", "other"], "ja": ["other"], "ko": ["other"], "zh-Hans": ["other"], "zh-Hant": ["other"],
    ]
    static let catalogs = ["native/App/Shared/Localizable.xcstrings", "native/MarginKit/Sources/MarginKit/Localizable.xcstrings",
                           "native/App/Shared/AppShortcuts.xcstrings", "native/App/iOS/InfoPlist.xcstrings"]

    /// Placeholder types in order of argument (positional ones placed by their number).
    static func placeholders(_ s: String) -> [String] {
        let regex = try! NSRegularExpression(pattern: #"%(?:(\d+)\$)?(@|lld|ld|d)|%#@[a-z]+@|\$\{applicationName\}"#)
        let ns = s as NSString
        var positional: [Int: String] = [:], plain: [String] = []
        for m in regex.matches(in: s, range: NSRange(location: 0, length: ns.length)) {
            let whole = ns.substring(with: m.range)
            if m.range(at: 1).location != NSNotFound, let n = Int(ns.substring(with: m.range(at: 1))) {
                positional[n] = ns.substring(with: m.range(at: 2))
            } else {
                plain.append(m.range(at: 2).location != NSNotFound ? ns.substring(with: m.range(at: 2)) : whole)
            }
        }
        return positional.isEmpty ? plain : positional.keys.sorted().map { positional[$0]! }
    }

    @Test(arguments: catalogs)
    func everyStringInEveryLanguage(_ path: String) throws {
        let data = try Data(contentsOf: repoRoot.appendingPathComponent(path))
        let catalog = try #require(try JSONSerialization.jsonObject(with: data) as? [String: Any])
        let strings = try #require(catalog["strings"] as? [String: [String: Any]])
        #expect(!strings.isEmpty)
        for (key, entry) in strings {
            if entry["shouldTranslate"] as? Bool == false { continue }
            let locs = try #require(entry["localizations"] as? [String: [String: Any]], "\(key) has translations")
            let english = Self.placeholders(key)
            for lang in Self.languages {
                let loc = try #require(locs[lang], "\(path): “\(key)” in \(lang)")
                if let value = (loc["stringUnit"] as? [String: Any])?["value"] as? String {
                    #expect(!value.isEmpty, "\(key) in \(lang) is empty")
                    #expect(Self.placeholders(value) == english, "\(path): “\(key)” in \(lang): \(value)")
                } else {
                    let plural = try #require(((loc["variations"] as? [String: Any])?["plural"]) as? [String: [String: Any]], "\(key) in \(lang)")
                    #expect(Set(plural.keys) == Self.pluralCategories[lang]!, "\(key) in \(lang): categories \(plural.keys.sorted())")
                    for (_, form) in plural {
                        let value = ((form["stringUnit"] as? [String: Any])?["value"] as? String) ?? ""
                        #expect(Self.placeholders(value) == english, "\(key) in \(lang): \(value)")
                    }
                }
            }
        }
    }
}

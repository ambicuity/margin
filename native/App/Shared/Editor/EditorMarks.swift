import MarginKit
import SwiftUI
#if os(macOS)
import AppKit
#else
import UIKit
#endif

extension SettingsKey {
    static let spelling = "spell"
    static let grammar = "grammar"
    static let styleCheck = "styleCheck"
    static let styleKinds = "styleKinds"
    static let styleWords = "styleWords"
    static let syntaxOn = "syntaxOn"
    static let syntaxKinds = "syntaxKinds"
    static let hiddenAuthors = "hiddenAuthors"
    /// The authors Hide Authors hides when it is switched on again (the last ones chosen).
    static let hiddenAuthorsChoice = "hiddenAuthorsChoice"
    /// "auto", or a language code: the Tauri app's `language` setting.
    static let styleLanguage = "language"
}

/// A set stored in UserDefaults as a comma-separated string (AppStorage-friendly).
struct StoredSet<Element: RawRepresentable & Hashable & CaseIterable> where Element.RawValue == String {
    static func decode(_ raw: String) -> Set<Element> { Set(raw.split(separator: ",").compactMap { Element(rawValue: String($0)) }) }
    static func encode(_ set: Set<Element>) -> String { Element.allCases.filter(set.contains).map(\.rawValue).joined(separator: ",") }
}

/// Style Check's kinds in the View menu (the Tauri app's Focus menu offers these four).
extension StyleKind {
    static let offered: [StyleKind] = [.filler, .cliche, .redundant, .custom]
    var label: LocalizedStringKey {
        switch self {
        case .filler: "Fillers"
        case .cliche: "Clichés"
        case .redundant: "Redundancies"
        case .custom: "Custom"
        case .repeat_: "Repeats"
        case .weak: "Weak Verbs"
        }
    }
}

extension PartOfSpeech {
    var label: LocalizedStringKey {
        switch self {
        case .adjective: "Adjectives"
        case .noun: "Nouns"
        case .adverb: "Adverbs"
        case .verb: "Verbs"
        case .conjunction: "Conjunctions"
        }
    }

    /// The Tauri app's syntax colours (--syn-*: oklch 0.75 / 0.56 lightness, 0.13 chroma).
    var color: PlatformColor {
        let hue: CGFloat = switch self {
        case .adjective: 28
        case .noun: 250
        case .adverb: 315
        case .verb: 155
        case .conjunction: 80
        }
        return PlatformColor.oklch(lightLightness: 0.56, darkLightness: 0.75, chroma: 0.13, hue: hue)
    }
}

extension Author {
    /// For AppKit menus, which take a String.
    var name: String {
        switch self {
        case .human: String(localized: "Human")
        case .ai: String(localized: "AI")
        case .reference: String(localized: "Reference")
        }
    }

    var label: LocalizedStringKey {
        switch self {
        case .human: "Human"
        case .ai: "AI"
        case .reference: "Reference"
        }
    }
}

extension PlatformColor {
    /// An OKLCH colour, lighter in the dark.
    static func oklch(lightLightness: CGFloat, darkLightness: CGFloat, chroma: CGFloat, hue: CGFloat) -> PlatformColor {
        func rgb(_ l: CGFloat) -> (CGFloat, CGFloat, CGFloat) {
            let h = hue * .pi / 180, a = chroma * cos(h), b = chroma * sin(h)
            let l_ = pow(l + 0.3963377774 * a + 0.2158037573 * b, 3)
            let m_ = pow(l - 0.1055613458 * a - 0.0638541728 * b, 3)
            let s_ = pow(l - 0.0894841775 * a - 1.291485548 * b, 3)
            func encode(_ x: CGFloat) -> CGFloat { let v = min(1, max(0, x)); return v <= 0.0031308 ? 12.92 * v : 1.055 * pow(v, 1 / 2.4) - 0.055 }
            return (encode(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_),
                    encode(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_),
                    encode(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_))
        }
        let light = rgb(lightLightness), dark = rgb(darkLightness)
        #if os(macOS)
        return PlatformColor(name: nil) { appearance in
            let c = appearance.bestMatch(from: [.darkAqua, .vibrantDark]) != nil ? dark : light
            return PlatformColor(srgbRed: c.0, green: c.1, blue: c.2, alpha: 1)
        }
        #else
        return PlatformColor { traits in
            let c = traits.userInterfaceStyle == .dark ? dark : light
            return PlatformColor(red: c.0, green: c.1, blue: c.2, alpha: 1)
        }
        #endif
    }
}

/// Everything the editor marks beyond Markdown: Style Check, parts of speech, and faded authors.
/// Read from Settings on each restyle; applied as text attributes with the styling (never characters).
struct EditorMarks: Equatable {
    var styleKinds: Set<StyleKind> = []
    var customWords: [String] = []
    var syntax: Set<PartOfSpeech> = []
    var hiddenAuthors: Set<Author> = []
    /// Settings ▸ Writing ▸ Language: a fixed language for Style Check, nil to tell from the text.
    var language: String?

    static func fromSettings(_ defaults: UserDefaults = .standard) -> EditorMarks {
        var marks = EditorMarks()
        if defaults.bool(forKey: SettingsKey.styleCheck) {
            let kinds = StoredSet<StyleKind>.decode(defaults.string(forKey: SettingsKey.styleKinds) ?? "filler,cliche,redundant,custom")
            marks.styleKinds = kinds
            marks.customWords = (defaults.string(forKey: SettingsKey.styleWords) ?? "").split(whereSeparator: { $0 == "\n" || $0 == "," }).map(String.init)
        }
        if defaults.bool(forKey: SettingsKey.syntaxOn) {
            marks.syntax = StoredSet<PartOfSpeech>.decode(defaults.string(forKey: SettingsKey.syntaxKinds) ?? "adjective,noun,adverb,verb,conjunction")
        }
        marks.hiddenAuthors = StoredSet<Author>.decode(defaults.string(forKey: SettingsKey.hiddenAuthors) ?? "")
        marks.language = WritingLanguage.fixed
        return marks
    }

    /// The attributes to lay over the styled text.
    func decorations(for text: String, authors: [AuthorSpan]) -> [(NSRange, [NSAttributedString.Key: Any])] {
        var out: [(NSRange, [NSAttributedString.Key: Any])] = []
        // [[Wikilinks]]: a click opens the document (the Tauri app's), in the accent colour.
        for match in text.matches(of: Wikilinks.pattern) {
            if let url = WikilinkURL.make(String(match.1)) {
                out.append((NSRange(match.range, in: text), [.link: url, .foregroundColor: PlatformColor.marginAccent]))
            }
        }
        for (range, kind) in PartOfSpeech.ranges(in: text, kinds: syntax) {
            out.append((range, [.foregroundColor: kind.color]))
        }
        if !styleKinds.isEmpty {
            let rules = StyleRules.forLanguage(language ?? StyleCheck.language(of: text))
            for issue in StyleCheck.issues(in: text, rules: rules, kinds: styleKinds, custom: customWords) {
                out.append((issue.range, [.underlineStyle: NSUnderlineStyle.thick.rawValue | NSUnderlineStyle.patternDot.rawValue,
                                          .underlineColor: PlatformColor.marginAccent]))
            }
        }
        if !hiddenAuthors.isEmpty {
            let length = (text as NSString).length
            let hidden: [NSRange]
            if hiddenAuthors.contains(.human) {
                // Human text is what no span marks.
                var gaps: [NSRange] = []
                var cursor = 0
                for span in authors { if span.from > cursor { gaps.append(NSRange(location: cursor, length: span.from - cursor)) }; cursor = max(cursor, span.to) }
                if cursor < length { gaps.append(NSRange(location: cursor, length: length - cursor)) }
                hidden = gaps + authors.filter { hiddenAuthors.contains($0.author) }.map { NSRange(location: $0.from, length: $0.to - $0.from) }
            } else {
                hidden = authors.filter { hiddenAuthors.contains($0.author) }.map { NSRange(location: $0.from, length: $0.to - $0.from) }
            }
            for range in hidden { out.append((range, [.foregroundColor: PlatformColor.editorMarkup.withAlphaComponent(0.45)])) }
        }
        return out
    }
}

/// Settings ▸ Writing ▸ Language (the Tauri app's): Style Check and the Mac's spelling tell the
/// language from each document, or keep to one.
enum WritingLanguage {
    static let codes = ["en", "de", "fr", "es", "it"]

    /// The fixed language, nil for Automatic.
    static var fixed: String? {
        let chosen = UserDefaults.standard.string(forKey: SettingsKey.styleLanguage) ?? "auto"
        return codes.contains(chosen) ? chosen : nil
    }

    /// The language's own name ("Deutsch"), as the system writes it.
    static func name(_ code: String) -> String {
        (Locale(identifier: code).localizedString(forLanguageCode: code) ?? code).localizedCapitalized
    }

    #if os(macOS)
    /// The Mac's spelling checker keeps to the fixed language, or tells it from the text.
    static func applyToSpelling() {
        let checker = NSSpellChecker.shared
        if let fixed, checker.setLanguage(fixed) {
            checker.automaticallyIdentifiesLanguages = false
        } else {
            checker.automaticallyIdentifiesLanguages = true
        }
    }
    #endif
}

/// View ▸ Hide Authors (⇧⌘A, the Tauri app's): fades the text of the authors chosen, and shows
/// it again; the choice of authors is kept while it is off.
enum HideAuthors {
    static var isOn: Bool { !(UserDefaults.standard.string(forKey: SettingsKey.hiddenAuthors) ?? "").isEmpty }

    static func toggle() {
        let defaults = UserDefaults.standard
        let hidden = defaults.string(forKey: SettingsKey.hiddenAuthors) ?? ""
        if hidden.isEmpty {
            defaults.set(defaults.string(forKey: SettingsKey.hiddenAuthorsChoice) ?? "ai,reference", forKey: SettingsKey.hiddenAuthors)
        } else {
            defaults.set(hidden, forKey: SettingsKey.hiddenAuthorsChoice)
            defaults.set("", forKey: SettingsKey.hiddenAuthors)
        }
    }
}

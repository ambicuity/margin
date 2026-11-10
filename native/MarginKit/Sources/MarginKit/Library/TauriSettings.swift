import Foundation

/// The Tauri app's settings (`settings.json` in its Application Support folder, shaped
/// `{"settings": {…}}`; src/stores/settingsSchema.ts) as the native apps keep theirs: the same
/// choices under the native keys and spellings. Values the native apps don't know are left out,
/// so their own defaults stand.
public enum TauriSettings {
    public enum Value: Equatable, Sendable {
        case bool(Bool), string(String), number(Double), integer(Int)

        /// As UserDefaults stores it.
        public var propertyList: Any {
            switch self {
            case .bool(let value): value
            case .string(let value): value
            case .number(let value): value
            case .integer(let value): value
            }
        }
    }

    static let fonts = ["IBM Plex Mono": "mono", "IBM Plex Sans": "sans", "IBM Plex Serif": "serif", "JetBrains Mono": "jetbrains", "Courier Prime": "courier"]
    static let partsOfSpeech = ["adj": "adjective", "noun": "noun", "adv": "adverb", "verb": "verb", "conj": "conjunction"]
    static let styleKinds = ["fillers": "filler", "cliches": "cliche", "redundancies": "redundant", "custom": "custom"]
    static let sameBools = ["smartQuotes", "spell", "grammar", "typewriter", "syntaxOn", "styleCheck", "pdfTitlePage", "pdfHeader", "pdfPageNumbers"]
    static let fontSizes = 11.0...32.0

    public static func native(from data: Data) -> [String: Value] {
        guard let file = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let old = file["settings"] as? [String: Any] else { return [:] }
        var new: [String: Value] = [:]
        func choice(_ key: String, among allowed: [String], as nativeKey: String? = nil) {
            if let value = old[key] as? String, allowed.contains(value) { new[nativeKey ?? key] = .string(value) }
        }
        func list(_ key: String, _ names: [String: String]) -> String? {
            (old[key] as? [Any]).map { $0.compactMap { ($0 as? String).flatMap { names[$0] } }.joined(separator: ",") }
        }
        // JSON true is not the number 1: only real booleans.
        func bool(_ key: String) -> Bool? {
            guard let number = old[key] as? NSNumber, CFGetTypeID(number) == CFBooleanGetTypeID() else { return nil }
            return number.boolValue
        }
        choice("appearance", among: ["system", "light", "dark"])
        if let font = (old["editorFont"] as? String).flatMap({ fonts[$0] }) { new["editorFont"] = .string(font) }
        if let size = old["fontSize"] as? Double, bool("fontSize") == nil, size.isFinite {
            new["fontSize"] = .number(min(max(size.rounded(), fontSizes.lowerBound), fontSizes.upperBound))
        }
        if let width = old["lineChars"] as? Int, [56, 66, 80].contains(width) { new["lineWidth"] = .integer(width) }
        choice("template", among: Template.allCases.map(\.rawValue))
        choice("sort", among: ["modified", "created", "name"])
        for key in sameBools { if let value = bool(key) { new[key] = .bool(value) } }
        if let on = bool("focusOn") {
            let unit = old["focusUnit"] as? String
            new["focusMode"] = .string(!on ? "off" : unit == "paragraph" ? "paragraph" : "sentence")
        }
        if let kinds = list("syntaxKinds", partsOfSpeech) { new["syntaxKinds"] = .string(kinds) }
        if let kinds = list("styleKinds", styleKinds) { new["styleKinds"] = .string(kinds) }
        if let words = old["styleCustom"] as? [Any] {
            let kept = words.compactMap { $0 as? String }.filter { !$0.isEmpty && !$0.contains("\n") }
            if !kept.isEmpty { new["styleWords"] = .string(kept.joined(separator: "\n")) }
        }
        if let hidden = bool("authorsHidden") {
            let authors = list("hiddenAuthors", ["ai": "ai", "reference": "reference", "human": "human"]) ?? ""
            new["hiddenAuthors"] = .string(hidden ? authors : "")
        }
        // Never what decides whom Margin trusts: the automation token (margin://write), or an
        // address to send text and the key to. A known service has its own address.
        choice("aiProvider", among: Provider.allCases.filter { $0 != .custom }.map(\.rawValue))
        for key in ["aiModel", "aiThinking", "aiThinkingChoice"] {
            if let value = old[key] as? String, !value.isEmpty, value.count <= 500, !value.contains(where: \.isWhitespace) { new[key] = .string(value) }
        }
        choice("appLock", among: AppLock.allCases.map(\.rawValue))
        if let snippets = old["snippets"] as? [Any], !snippets.isEmpty {
            let clean = Snippet.clean(snippets.compactMap { item -> Snippet? in
                guard let item = item as? [String: Any], let abbr = item["abbr"] as? String, let text = item["text"] as? String else { return nil }
                return Snippet(abbr: abbr, text: text)
            })
            let encoder = JSONEncoder()
            encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
            if !clean.isEmpty, let json = try? encoder.encode(clean) { new["snippets"] = .string(String(decoding: json, as: UTF8.self)) }
        }
        return new
    }
}

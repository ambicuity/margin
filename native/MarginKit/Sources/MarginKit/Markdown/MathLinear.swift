import Foundation

/// A formula written out on one line in Unicode (`mc²`, `x₁`, `(a + b)/c`, `√x`, `∑ᵢ₌₁ⁿ`), for
/// inline maths: every renderer — the preview, the PDF, Word, HTML — shows it as text. Nil when
/// Unicode can't write it (a letter with no sub- or superscript form, a matrix, a fifth root):
/// the caller then shows the TeX as written.
public enum MathLinear {
    static let superscripts: [Character: Character] = [
        "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
        "+": "⁺", "−": "⁻", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾",
        "a": "ᵃ", "b": "ᵇ", "c": "ᶜ", "d": "ᵈ", "e": "ᵉ", "f": "ᶠ", "g": "ᵍ", "h": "ʰ", "i": "ⁱ", "j": "ʲ", "k": "ᵏ", "l": "ˡ", "m": "ᵐ",
        "n": "ⁿ", "o": "ᵒ", "p": "ᵖ", "r": "ʳ", "s": "ˢ", "t": "ᵗ", "u": "ᵘ", "v": "ᵛ", "w": "ʷ", "x": "ˣ", "y": "ʸ", "z": "ᶻ",
        "A": "ᴬ", "B": "ᴮ", "D": "ᴰ", "E": "ᴱ", "G": "ᴳ", "H": "ᴴ", "I": "ᴵ", "J": "ᴶ", "K": "ᴷ", "L": "ᴸ", "M": "ᴹ", "N": "ᴺ",
        "O": "ᴼ", "P": "ᴾ", "R": "ᴿ", "T": "ᵀ", "U": "ᵁ", "V": "ⱽ", "W": "ᵂ", "′": "′", "*": "*", "∗": "*",
        "α": "ᵅ", "β": "ᵝ", "γ": "ᵞ", "δ": "ᵟ", "ϕ": "ᵠ", "φ": "ᵠ", "χ": "ᵡ", "θ": "ᶿ",
    ]
    static let subscripts: [Character: Character] = [
        "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
        "+": "₊", "−": "₋", "-": "₋", "=": "₌", "(": "₍", ")": "₎",
        "a": "ₐ", "e": "ₑ", "h": "ₕ", "i": "ᵢ", "j": "ⱼ", "k": "ₖ", "l": "ₗ", "m": "ₘ", "n": "ₙ", "o": "ₒ", "p": "ₚ", "r": "ᵣ",
        "s": "ₛ", "t": "ₜ", "u": "ᵤ", "v": "ᵥ", "x": "ₓ", "β": "ᵦ", "γ": "ᵧ", "ρ": "ᵨ", "φ": "ᵩ", "ϕ": "ᵩ", "χ": "ᵪ",
    ]
    /// Relations and binary operators, written with a space each side.
    static let spaced: Set<String> = ["+", "−", "=", "<", ">", "≤", "≥", "≠", "≈", "≡", "∼", "≃", "≅", "∝", "→", "←", "↔", "⇒", "⇐", "⇔", "↦",
                                      "×", "·", "÷", "±", "∓", "∈", "∉", "⊂", "⊆", "⊃", "⊇", "∪", "∩", "∖", "∧", "∨", "⊕", "⊗", "∘", "∗",
                                      "⋆", "≪", "≫", "⊥", "∥", "∣"]

    public static func text(_ node: MathNode) -> String? {
        line(node, spaced: true).map { $0.replacing(/\ {2,}/, with: " ").trimmingCharacters(in: .whitespaces) }
    }

    static func mapped(_ text: String, _ table: [Character: Character]) -> String? {
        let out = text.compactMap { table[$0] }
        return out.count == text.count ? String(out) : nil
    }

    /// Whether a node is followed by a space before what comes next (`∑ᵢ x`, `sin x`).
    static func wantsSpaceAfter(_ node: MathNode) -> Bool {
        switch node {
        case .big, .symbol(_, style: .function): true
        case .scripts(let base, _, _): wantsSpaceAfter(base)
        default: false
        }
    }

    static func line(_ node: MathNode, spaced: Bool) -> String? {
        switch node {
        case .symbol(let text, _), .text(let text), .big(let text, _):
            return text
        case .space(let ems):
            return ems >= 0.25 && spaced ? " " : ""
        case .row(let nodes):
            var out = ""
            var previousIsOperator = true
            for (index, child) in nodes.enumerated() {
                guard let piece = line(child, spaced: spaced) else { return nil }
                if case .symbol(let op, .operator) = child, spaced {
                    if op == "," || op == ";" {
                        out += op + " "
                    } else if Self.spaced.contains(op), !previousIsOperator {
                        out += " " + op + " "
                    } else {
                        out += op
                    }
                    previousIsOperator = Self.spaced.contains(op)
                } else {
                    out += piece
                    previousIsOperator = false
                    if spaced, wantsSpaceAfter(child), index < nodes.count - 1 { out += " " }
                }
            }
            return out
        case .scripts(let base, let sub, let sup):
            guard let base = line(base, spaced: spaced) else { return nil }
            var out = base
            if let sub { guard let text = line(sub, spaced: false), let small = mapped(text, subscripts) else { return nil }; out += small }
            if let sup { guard let text = line(sup, spaced: false), let small = mapped(text, superscripts) else { return nil }; out += small }
            return out
        case .fraction(let top, let bottom):
            guard let a = line(top, spaced: spaced), let b = line(bottom, spaced: spaced) else { return nil }
            return grouped(top, a) + "/" + grouped(bottom, b)
        case .root(let body, let index):
            guard let inner = line(body, spaced: spaced) else { return nil }
            let sign: String
            switch index.flatMap({ line($0, spaced: false) }) {
            case nil where index == nil, "2": sign = "√"
            case "3": sign = "∛"
            case "4": sign = "∜"
            default: return nil
            }
            return sign + grouped(body, inner)
        case .delimited(let left, let body, let right):
            return line(body, spaced: spaced).map { left + $0 + right }
        case .accent(let body, let mark):
            guard let inner = line(body, spaced: false), inner.count == 1 else { return nil }
            return inner + mark
        case .grid, .numbered:
            return nil
        }
    }

    /// In parentheses when it is more than one thing (`(a + b)/c`, `√(x + 1)`).
    static func grouped(_ node: MathNode, _ text: String) -> String {
        if case .row(let nodes) = node, nodes.count > 1 { return "(" + text + ")" }
        return text
    }
}

import Foundation

/// A formula as the apps lay it out (the preview, and through it the PDF).
public indirect enum MathNode: Equatable, Sendable {
    public enum Style: Equatable, Sendable {
        /// A variable: italic.
        case variable
        /// Numbers, capital Greek, symbols that stand upright.
        case upright
        /// A relation or binary operator: upright, with space around it.
        case `operator`
        /// A named function (sin, log): upright, with a little space after.
        case function
        case bold
    }

    case symbol(String, style: Style)
    case row([MathNode])
    case scripts(base: MathNode, sub: MathNode?, sup: MathNode?)
    case fraction(MathNode, MathNode)
    case root(MathNode, index: MathNode?)
    /// ∑, ∏, ∫, lim: `limits` puts what follows `_` and `^` under and over it.
    case big(String, limits: Bool)
    /// Words inside a formula (`\text{…}`).
    case text(String)
    case delimited(left: String, MathNode, right: String)
    /// A gap, in ems.
    case space(Double)
    /// Rows of cells: a matrix, cases, aligned equations, a binomial — with its brackets ("" for none).
    case grid(rows: [[MathNode]], columns: GridColumns, left: String, right: String)
    /// A mark over what it is given (a combining character: ̂ ̄ ⃗ ̇ ̈ ̃, or ̅ for a bar over several).
    case accent(MathNode, String)
    /// A formula whose rows are numbered (`align`, `equation`, `\tag`): one tag a row, or one for
    /// the whole formula when it isn't a grid. Laid out by `MathNumbering.layout`.
    case numbered(MathNode, tags: [EquationTag])

    public enum GridColumns: Equatable, Sendable {
        /// Every column centred (matrices, binomials, gathered equations).
        case centered
        /// Every column to the left (cases).
        case left
        /// Right, left, right, left… — the two sides of each `&` (aligned equations).
        case alignedPairs
        /// Each column as an `array`'s spec says (`{lcr}`).
        case each([ColumnAlignment])
    }

    public enum ColumnAlignment: Equatable, Sendable { case left, center, right }
}

/// A numbered row's label: the next number, one written with `\tag{…}`, or none (`\nonumber`).
public enum EquationTag: Equatable, Sendable {
    case auto
    case custom(String)
    case none
}

/// The TeX of a display formula into a `MathNode`: letters, numbers, operators, `^` and `_`,
/// `\frac`, `\sqrt`, Greek, the common symbols, big operators with limits, named functions,
/// `\text`, `\mathrm`, `\mathbf`, `\left … \right` and spaces. Anything else — environments,
/// alignment, a command it doesn't know, braces that don't match — makes the whole formula nil,
/// and the TeX is shown as written rather than half typeset.
public enum TeX {
    static let maxDepth = 60

    static let greek: [String: String] = [
        "alpha": "α", "beta": "β", "gamma": "γ", "delta": "δ", "epsilon": "ϵ", "varepsilon": "ε", "zeta": "ζ", "eta": "η", "theta": "θ",
        "vartheta": "ϑ", "iota": "ι", "kappa": "κ", "lambda": "λ", "mu": "μ", "nu": "ν", "xi": "ξ", "pi": "π", "rho": "ρ", "sigma": "σ",
        "tau": "τ", "upsilon": "υ", "phi": "ϕ", "varphi": "φ", "chi": "χ", "psi": "ψ", "omega": "ω",
    ]
    static let upright: [String: String] = [
        "Gamma": "Γ", "Delta": "Δ", "Theta": "Θ", "Lambda": "Λ", "Xi": "Ξ", "Pi": "Π", "Sigma": "Σ", "Upsilon": "Υ", "Phi": "Φ", "Psi": "Ψ",
        "Omega": "Ω", "infty": "∞", "partial": "∂", "nabla": "∇", "forall": "∀", "exists": "∃", "emptyset": "∅", "hbar": "ℏ", "ell": "ℓ",
        "dots": "…", "ldots": "…", "cdots": "⋯", "prime": "′", "angle": "∠", "degree": "°", "Re": "ℜ", "Im": "ℑ", "aleph": "ℵ",
    ]
    static let operators: [String: String] = [
        "times": "×", "cdot": "·", "div": "÷", "pm": "±", "mp": "∓", "leq": "≤", "le": "≤", "geq": "≥", "ge": "≥", "neq": "≠", "ne": "≠",
        "approx": "≈", "equiv": "≡", "sim": "∼", "simeq": "≃", "propto": "∝", "to": "→", "rightarrow": "→", "leftarrow": "←",
        "leftrightarrow": "↔", "Rightarrow": "⇒", "Leftarrow": "⇐", "Leftrightarrow": "⇔", "mapsto": "↦", "in": "∈", "notin": "∉",
        "subset": "⊂", "subseteq": "⊆", "supset": "⊃", "supseteq": "⊇", "cup": "∪", "cap": "∩", "setminus": "∖", "land": "∧", "wedge": "∧",
        "lor": "∨", "vee": "∨", "neg": "¬", "oplus": "⊕", "otimes": "⊗", "circ": "∘", "ast": "∗", "star": "⋆", "ll": "≪", "gg": "≫",
        "perp": "⊥", "parallel": "∥", "mid": "∣", "cong": "≅", "lt": "<", "gt": ">",
    ]
    static let functions: Set<String> = ["sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh",
                                         "log", "ln", "lg", "exp", "det", "dim", "ker", "deg", "gcd", "arg", "mod"]
    static let big: [String: (String, Bool)] = [
        "sum": ("∑", true), "prod": ("∏", true), "coprod": ("∐", true), "bigcup": ("⋃", true), "bigcap": ("⋂", true),
        "int": ("∫", false), "oint": ("∮", false), "iint": ("∬", false),
        "lim": ("lim", true), "max": ("max", true), "min": ("min", true), "sup": ("sup", true), "inf": ("inf", true),
    ]
    static let spaces: [String: Double] = [",": 0.17, ":": 0.22, ";": 0.28, "!": 0, " ": 0.33, "quad": 1, "qquad": 2, "enspace": 0.5, "thinspace": 0.17]
    static let delimiters: [String: String] = ["(": "(", ")": ")", "[": "[", "]": "]", "|": "|", ".": "", "\\{": "{", "\\}": "}",
                                               "\\langle": "⟨", "\\rangle": "⟩", "\\|": "‖", "\\lfloor": "⌊", "\\rfloor": "⌋", "\\lceil": "⌈", "\\rceil": "⌉",
                                               "\\lvert": "|", "\\rvert": "|"]
    /// The environments read, with how their columns sit and their brackets.
    static let environments: [String: (MathNode.GridColumns, String, String)] = [
        "matrix": (.centered, "", ""), "smallmatrix": (.centered, "", ""), "pmatrix": (.centered, "(", ")"), "bmatrix": (.centered, "[", "]"),
        "Bmatrix": (.centered, "{", "}"), "vmatrix": (.centered, "|", "|"), "Vmatrix": (.centered, "‖", "‖"), "cases": (.left, "{", ""),
        "aligned": (.alignedPairs, "", ""), "align": (.alignedPairs, "", ""), "align*": (.alignedPairs, "", ""), "split": (.alignedPairs, "", ""),
        "gathered": (.centered, "", ""), "gather": (.centered, "", ""), "gather*": (.centered, "", ""),
    ]
    static let accents: [String: String] = ["hat": "\u{302}", "widehat": "\u{302}", "bar": "\u{304}", "vec": "\u{20D7}", "dot": "\u{307}",
                                            "ddot": "\u{308}", "tilde": "\u{303}", "widetilde": "\u{303}", "overline": "\u{305}"]
    /// Commands that only say how to set what follows: nothing to show.
    static let styleOnly: Set<String> = ["displaystyle", "textstyle", "scriptstyle", "limits", "nolimits", "left."]

    static let operatorCharacters: [Character: String] = ["+": "+", "-": "−", "=": "=", "<": "<", ">": ">", "*": "∗", "/": "/", ",": ",", ";": ";", ":": ":",
                                                          "!": "!", "(": "(", ")": ")", "[": "[", "]": "]", "|": "|", "'": "′", "?": "?"]

    /// Environments whose rows are numbered (their starred forms are not), and the grids among them.
    static let numberedEnvironments: Set<String> = ["align", "gather", "equation"]
    static let taggable: Set<String> = ["align", "align*", "gather", "gather*", "equation", "equation*"]

    public static func parse(_ source: String) -> MathNode? {
        var parser = Parser(Array(source))
        guard let nodes = parser.sequence(until: nil, depth: 0), parser.atEnd, !nodes.isEmpty else { return nil }
        let node = nodes.count == 1 ? nodes[0] : .row(nodes)
        // `x = 1 \tag{A}`: one label for the whole formula.
        if case .custom = parser.rowTag { return .numbered(node, tags: [parser.rowTag ?? .none]) }
        return node
    }

    struct Parser {
        let chars: [Character]
        var at = 0
        /// The label `\tag` or `\nonumber` gave the row being read.
        var rowTag: EquationTag?

        init(_ chars: [Character]) { self.chars = chars }

        var atEnd: Bool { at >= chars.count }

        mutating func skipSpaces() {
            while at < chars.count, chars[at].isWhitespace { at += 1 }
        }

        /// A backslash command's name ("frac", or one symbol such as "," or "{"), the backslash already seen.
        mutating func commandName() -> String? {
            guard at < chars.count else { return nil }
            if chars[at].isLetter {
                var name = ""
                while at < chars.count, chars[at].isLetter, chars[at].isASCII {
                    name.append(chars[at])
                    at += 1
                }
                return name.isEmpty ? nil : name
            }
            defer { at += 1 }
            return String(chars[at])
        }

        static func wrap(_ nodes: [MathNode]) -> MathNode? {
            nodes.isEmpty ? nil : nodes.count == 1 ? nodes[0] : .row(nodes)
        }

        /// Whether a cell of an environment ends here: at `&`, at `\\` or at `\end`.
        func atCellEnd() -> Bool {
            guard at < chars.count else { return false }
            if chars[at] == "&" { return true }
            guard chars[at] == "\\" else { return false }
            return (at + 1 < chars.count && chars[at + 1] == "\\") || peekCommand() == "end"
        }

        /// Atoms up to `closer` (consumed) or, with none, up to the end (in an environment's cell:
        /// up to its end); nil when something is wrong.
        mutating func sequence(until closer: Character?, depth: Int, inCell: Bool = false) -> [MathNode]? {
            guard depth <= maxDepth else { return nil }
            var nodes: [MathNode] = []
            while true {
                skipSpaces()
                guard at < chars.count else { return closer == nil ? nodes : nil }
                if let closer, chars[at] == closer { at += 1; return nodes }
                if inCell, atCellEnd() { return nodes }
                // A closing brace nobody opened, or `\right` with no `\left`.
                if chars[at] == "}" { return nil }
                if chars[at] == "\\", peekCommand() == "right" { return closer == nil && depth > 0 ? nodes : nil }
                guard var atom = atom(depth: depth) else { return nil }
                guard attachScripts(to: &atom, depth: depth) else { return nil }
                nodes.append(atom)
            }
        }

        func peekCommand() -> String? {
            var copy = self
            copy.at += 1
            return copy.commandName()
        }

        /// `^` and `_` after an atom, in either order.
        mutating func attachScripts(to atom: inout MathNode, depth: Int) -> Bool {
            var sub: MathNode?, sup: MathNode?
            while true {
                skipSpaces()
                // `\limits` and `\nolimits`: limits are placed by the operator itself.
                if at < chars.count, chars[at] == "\\", let name = peekCommand(), name == "limits" || name == "nolimits" {
                    at += 1
                    _ = commandName()
                    continue
                }
                guard at < chars.count, chars[at] == "^" || chars[at] == "_" else { break }
                let isSup = chars[at] == "^"
                at += 1
                skipSpaces()
                guard (isSup ? sup : sub) == nil, let script = argument(depth: depth) else { return false }
                if isSup { sup = script } else { sub = script }
            }
            if sub != nil || sup != nil { atom = .scripts(base: atom, sub: sub, sup: sup) }
            return true
        }

        /// What a command or a script takes: a `{group}`, or the single token that follows.
        mutating func argument(depth: Int) -> MathNode? {
            skipSpaces()
            guard at < chars.count else { return nil }
            if chars[at] == "{" {
                at += 1
                guard let inner = sequence(until: "}", depth: depth + 1) else { return nil }
                return Self.wrap(inner) ?? .row([])
            }
            if chars[at].isNumber {
                // One digit, as TeX takes it (\frac12 is one over two).
                defer { at += 1 }
                return .symbol(String(chars[at]), style: .upright)
            }
            return atom(depth: depth + 1)
        }

        /// The plain words of a `{…}` (for \text): no nesting.
        mutating func textArgument() -> String? {
            skipSpaces()
            guard at < chars.count, chars[at] == "{" else { return nil }
            at += 1
            var text = ""
            while at < chars.count, chars[at] != "}" {
                if chars[at] == "{" || chars[at] == "\\" { return nil }
                text.append(chars[at])
                at += 1
            }
            guard at < chars.count else { return nil }
            at += 1
            return text
        }

        mutating func delimiter() -> String? {
            skipSpaces()
            guard at < chars.count else { return nil }
            var key = String(chars[at])
            at += 1
            if key == "\\" {
                guard let name = commandName() else { return nil }
                key = "\\" + name
            }
            return TeX.delimiters[key]
        }

        mutating func atom(depth: Int) -> MathNode? {
            guard depth <= maxDepth, at < chars.count else { return nil }
            let ch = chars[at]
            if ch == "{" {
                at += 1
                guard let inner = sequence(until: "}", depth: depth + 1) else { return nil }
                return Self.wrap(inner) ?? .row([])
            }
            if ch == "\\" {
                at += 1
                guard let name = commandName() else { return nil }
                return command(name, depth: depth)
            }
            if ch.isNumber {
                var number = ""
                while at < chars.count, chars[at].isNumber || (chars[at] == "." && at + 1 < chars.count && chars[at + 1].isNumber) {
                    number.append(chars[at])
                    at += 1
                }
                return .symbol(number, style: .upright)
            }
            if ch.isLetter {
                at += 1
                return .symbol(String(ch), style: .variable)
            }
            if let symbol = TeX.operatorCharacters[ch] {
                at += 1
                return .symbol(symbol, style: .operator)
            }
            return nil
        }

        mutating func command(_ name: String, depth: Int) -> MathNode? {
            if let letter = TeX.greek[name] { return .symbol(letter, style: .variable) }
            if let symbol = TeX.upright[name] { return .symbol(symbol, style: .upright) }
            if let symbol = TeX.operators[name] { return .symbol(symbol, style: .operator) }
            if TeX.functions.contains(name) { return .symbol(name, style: .function) }
            if let (symbol, limits) = TeX.big[name] { return .big(symbol, limits: limits) }
            if let ems = TeX.spaces[name] { return .space(ems) }
            switch name {
            case "{", "}", "%", "$", "&", "#", "_": return .symbol(name, style: .operator)
            case "frac", "dfrac", "tfrac":
                guard let top = argument(depth: depth), let bottom = argument(depth: depth) else { return nil }
                return .fraction(top, bottom)
            case "sqrt":
                skipSpaces()
                var index: MathNode?
                if at < chars.count, chars[at] == "[" {
                    at += 1
                    guard let inner = sequence(until: "]", depth: depth + 1), let wrapped = Self.wrap(inner) else { return nil }
                    index = wrapped
                }
                guard let body = argument(depth: depth) else { return nil }
                return .root(body, index: index)
            case "text", "textrm", "mbox":
                return textArgument().map(MathNode.text)
            case "mathrm", "operatorname", "mathbf", "boldsymbol", "bm":
                guard let words = textArgument(), !words.isEmpty else { return nil }
                return .symbol(words, style: name == "mathbf" || name == "boldsymbol" || name == "bm" ? .bold : .upright)
            case "begin":
                return environment(depth: depth)
            case "binom", "dbinom", "tbinom":
                guard let top = argument(depth: depth), let bottom = argument(depth: depth) else { return nil }
                return .grid(rows: [[top], [bottom]], columns: .centered, left: "(", right: ")")
            case _ where TeX.accents[name] != nil:
                guard let body = argument(depth: depth), let mark = TeX.accents[name] else { return nil }
                return .accent(body, mark)
            case _ where TeX.styleOnly.contains(name):
                return .space(0)
            case "nonumber", "notag":
                rowTag = EquationTag.none
                return .space(0)
            case "tag":
                skipSpaces()
                if at < chars.count, chars[at] == "*" { at += 1 }
                guard let label = textArgument(), !label.isEmpty else { return nil }
                rowTag = .custom(label)
                return .space(0)
            case "left":
                guard let left = delimiter(), let inner = sequence(until: nil, depth: depth + 1), !atEnd, peekCommand() == "right" else { return nil }
                at += 1
                _ = commandName()
                guard let right = delimiter(), let body = Self.wrap(inner) else { return nil }
                return .delimited(left: left, body, right: right)
            default:
                return nil
            }
        }

        /// `\begin{pmatrix} a & b \\ c & d \end{pmatrix}`, the `\begin` already read.
        mutating func environment(depth: Int) -> MathNode? {
            guard let name = textArgument() else { return nil }
            if name == "equation" || name == "equation*" { return equation(name, depth: depth) }
            var spec: (MathNode.GridColumns, String, String)? = TeX.environments[name]
            if name == "array" {
                guard let columns = textArgument().flatMap(Self.arrayColumns) else { return nil }
                spec = (.each(columns), "", "")
            }
            guard let (columns, left, right) = spec else { return nil }
            // Only the numbered kinds take a row's \tag; inside `aligned`, it is the outer formula's.
            let taggable = TeX.taggable.contains(name)
            let outerTag = rowTag
            if taggable { rowTag = nil }
            var tags: [EquationTag] = []
            var rows: [[MathNode]] = []
            var row: [MathNode] = []
            func endRow(_ rows: inout [[MathNode]], _ row: [MathNode], _ tags: inout [EquationTag], _ rowTag: inout EquationTag?) {
                rows.append(row)
                tags.append(rowTag ?? (TeX.numberedEnvironments.contains(name) ? .auto : .none))
                rowTag = nil
            }
            while true {
                guard let cell = sequence(until: nil, depth: depth + 1, inCell: true), at < chars.count else { return nil }
                row.append(Self.wrap(cell) ?? .row([]))
                if chars[at] == "&" {
                    at += 1
                    continue
                }
                at += 1
                if at < chars.count, chars[at] == "\\" {
                    at += 1
                    if taggable { endRow(&rows, row, &tags, &rowTag) } else { rows.append(row) }
                    row = []
                    continue
                }
                guard commandName() == "end", textArgument() == name else { return nil }
                // A last `\\` adds no empty row.
                if !(row.count == 1 && row[0] == .row([])) || rows.isEmpty {
                    if taggable { endRow(&rows, row, &tags, &rowTag) } else { rows.append(row) }
                }
                let grid = MathNode.grid(rows: rows, columns: columns, left: left, right: right)
                guard taggable else { return grid }
                rowTag = outerTag
                return tags.allSatisfy({ $0 == .none }) ? grid : .numbered(grid, tags: tags)
            }
        }

        /// `\begin{equation} … \end{equation}`: one numbered formula (none with the star, but for a \tag).
        mutating func equation(_ name: String, depth: Int) -> MathNode? {
            let outerTag = rowTag
            rowTag = nil
            guard let inner = sequence(until: nil, depth: depth + 1, inCell: true), at < chars.count, chars[at] == "\\" else { return nil }
            at += 1
            guard commandName() == "end", textArgument() == name, let body = Self.wrap(inner) else { return nil }
            let tag = rowTag ?? (name == "equation" ? .auto : .none)
            rowTag = outerTag
            return tag == .none ? body : .numbered(body, tags: [tag])
        }

        /// An array's column spec (`{l|cr}`): l, c and r; rules between columns aren't drawn.
        static func arrayColumns(_ spec: String) -> [MathNode.ColumnAlignment]? {
            var columns: [MathNode.ColumnAlignment] = []
            for ch in spec where !ch.isWhitespace && ch != "|" {
                switch ch {
                case "l": columns.append(.left)
                case "c": columns.append(.center)
                case "r": columns.append(.right)
                default: return nil
                }
            }
            return columns.isEmpty ? nil : columns
        }
    }
}

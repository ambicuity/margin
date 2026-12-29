import MarginKit
import SwiftUI

/// A display formula, typeset natively from MarginKit's `MathNode` — no web view and no
/// package: SwiftUI lays out the fractions, roots, scripts and limits, in the system's serif.
/// The PDF shows the same view as a picture (`MathImage`).
struct MathView: View {
    let node: MathNode
    /// The formula as written: what VoiceOver reads (TeX is how maths is spoken to those who write it).
    var tex = ""
    var size: CGFloat = 20
    /// The formula's first equation number in its document (nil: its numbers aren't counted here).
    var first: Int?

    var body: some View {
        MathNodeView(node: MathNumbering.layout(node, first: first), size: size)
            .fixedSize()
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(tex)
            .accessibilityAddTraits(.isImage)
            .accessibilityIdentifier("math")
    }
}

private struct MathNodeView: View {
    let node: MathNode
    let size: CGFloat

    /// A script, a limit or a root's index: smaller, but never unreadably so.
    var small: CGFloat { max(size * 0.7, 9) }

    /// Every part keeps its own size: a formula is never squeezed to fit (it scrolls instead).
    var body: some View {
        content.fixedSize()
    }

    @ViewBuilder
    var content: some View {
        switch node {
        case .symbol(let text, let style):
            symbol(text, style)
        case .row(let nodes):
            HStack(alignment: .firstTextBaseline, spacing: 0) {
                ForEach(Array(nodes.enumerated()), id: \.offset) { _, child in MathNodeView(node: child, size: size) }
            }
        case .scripts(let base, let sub, let sup):
            scripts(base, sub, sup)
        case .fraction(let top, let bottom):
            VStack(spacing: size * 0.12) {
                MathNodeView(node: top, size: size * 0.92)
                Rectangle().frame(height: max(1, size * 0.05))
                MathNodeView(node: bottom, size: size * 0.92)
            }
            .fixedSize()
            .padding(.horizontal, size * 0.12)
            // The bar sits on the maths axis, a little above the baseline.
            .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + size * 0.28 }
        case .root(let body, let index):
            HStack(alignment: .firstTextBaseline, spacing: 0) {
                if let index {
                    MathNodeView(node: index, size: small * 0.8)
                        .alignmentGuide(.firstTextBaseline) { $0[.bottom] + size * 0.45 }
                        .padding(.trailing, -size * 0.3)
                }
                MathNodeView(node: body, size: size)
                    .padding(.leading, size * 0.62)
                    .padding(.top, size * 0.16)
                    .padding(.trailing, size * 0.08)
                    .background { Radical(tick: size * 0.62).stroke(style: StrokeStyle(lineWidth: max(1, size * 0.055), lineJoin: .round)) }
            }
        case .big(let text, _):
            if text.count == 1 {
                Text(text).font(.system(size: size * 1.55, design: .serif)).padding(.horizontal, size * 0.06)
            } else {
                Text(text).font(.system(size: size, design: .serif)).padding(.trailing, size * 0.12)
            }
        case .text(let words):
            Text(words).font(.system(size: size, design: .serif))
        case .delimited(let left, let body, let right):
            Fenced(left: left, right: right, size: size) { MathNodeView(node: body, size: size) }
        case .grid(let rows, let columns, let left, let right):
            Fenced(left: left, right: right, size: size) { grid(rows, columns) }
                // A grid sits on the maths axis, as a fraction does.
                .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + size * 0.28 }
        case .numbered(let inner, _):
            MathNodeView(node: inner, size: size)
        case .accent(let body, let mark):
            MathNodeView(node: body, size: size)
                .padding(.top, size * 0.22)
                .overlay(alignment: .top) { accentMark(mark) }
        case .space(let ems):
            Color.clear.frame(width: size * ems, height: 1)
        }
    }

    /// Rows of cells, each column placed as its environment says.
    func grid(_ rows: [[MathNode]], _ columns: MathNode.GridColumns) -> some View {
        let width = rows.map(\.count).max() ?? 0
        return Grid(horizontalSpacing: columns == .alignedPairs ? 0 : size * 0.8, verticalSpacing: size * 0.35) {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                GridRow(alignment: .firstTextBaseline) {
                    ForEach(0..<width, id: \.self) { column in
                        Group {
                            if column < row.count { MathNodeView(node: row[column], size: size) } else { Color.clear.frame(width: 1, height: 1) }
                        }
                        .gridColumnAlignment(alignment(column, columns))
                        // Between the pairs of aligned equations, room.
                        .padding(.trailing, columns == .alignedPairs && column % 2 == 1 && column < width - 1 ? size * 1.2 : 0)
                    }
                }
            }
        }
        .fixedSize()
        .padding(.horizontal, size * 0.1)
    }

    func alignment(_ column: Int, _ columns: MathNode.GridColumns) -> HorizontalAlignment {
        switch columns {
        case .centered: .center
        case .left: .leading
        case .alignedPairs: column % 2 == 0 ? .trailing : .leading
        case .each(let alignments):
            switch column < alignments.count ? alignments[column] : .center {
            case .left: .leading
            case .center: .center
            case .right: .trailing
            }
        }
    }

    /// The mark over an accented symbol (TeX's combining marks, drawn as their spacing forms).
    @ViewBuilder
    func accentMark(_ mark: String) -> some View {
        switch mark {
        case "\u{304}", "\u{305}":
            Rectangle().frame(height: max(1, size * 0.05)).padding(.horizontal, size * 0.04)
        default:
            let glyph = ["\u{302}": "ˆ", "\u{20D7}": "→", "\u{307}": "˙", "\u{308}": "¨", "\u{303}": "˜"][mark] ?? mark
            Text(glyph).font(.system(size: glyph == "→" ? size * 0.55 : size * 0.8, design: .serif)).offset(y: -size * 0.1)
        }
    }

    @ViewBuilder
    func symbol(_ text: String, _ style: MathNode.Style) -> some View {
        switch style {
        case .variable: Text(text).font(.system(size: size, design: .serif).italic())
        case .upright: Text(text).font(.system(size: size, design: .serif))
        case .bold: Text(text).font(.system(size: size, weight: .bold, design: .serif))
        case .function: Text(text).font(.system(size: size, design: .serif)).padding(.trailing, size * 0.14)
        case .operator:
            // Relations and binary operators breathe; brackets and punctuation sit close.
            Text(text).font(.system(size: size, design: .serif))
                .padding(.horizontal, "()[]|,;:!′?{}".contains(text) ? size * 0.02 : size * 0.2)
        }
    }

    @ViewBuilder
    func scripts(_ base: MathNode, _ sub: MathNode?, _ sup: MathNode?) -> some View {
        if case .big(_, true) = base {
            // Limits go over and under (a display formula).
            VStack(spacing: size * 0.02) {
                if let sup { MathNodeView(node: sup, size: small) }
                MathNodeView(node: base, size: size)
                if let sub { MathNodeView(node: sub, size: small) }
            }
            .fixedSize()
            .padding(.horizontal, size * 0.1)
            .alignmentGuide(.firstTextBaseline) { [small] dimensions in
                // The operator's own middle is the stack's middle only when both limits are there.
                let shift = (sup == nil ? -1.0 : 0) + (sub == nil ? 1.0 : 0)
                return dimensions[VerticalAlignment.center] + size * 0.3 + shift * small * 0.6
            }
        } else {
            HStack(alignment: .firstTextBaseline, spacing: size * 0.02) {
                MathNodeView(node: base, size: size)
                VStack(alignment: .leading, spacing: 0) {
                    if let sup { MathNodeView(node: sup, size: small) }
                    if let sub { MathNodeView(node: sub, size: small) }
                }
                .fixedSize()
                .alignmentGuide(.firstTextBaseline) { dimensions in
                    // Raised when there is only a superscript, lowered for only a subscript, astride for both.
                    if sub == nil { return dimensions[.bottom] + size * 0.38 }
                    if sup == nil { return dimensions[.top] + size * 0.28 }
                    return dimensions[VerticalAlignment.center] + size * 0.3
                }
            }
        }
    }
}

/// Brackets that grow with what they hold: drawn to its height, not set as a character.
private struct Fenced<Content: View>: View {
    let left: String
    let right: String
    let size: CGFloat
    @ViewBuilder let content: Content

    var width: CGFloat { size * 0.36 }

    var body: some View {
        content
            .padding(.vertical, size * 0.06)
            .padding(.leading, left.isEmpty ? 0 : width)
            .padding(.trailing, right.isEmpty ? 0 : width)
            .overlay(alignment: .leading) { fence(left, mirrored: false) }
            .overlay(alignment: .trailing) { fence(right, mirrored: true) }
    }

    @ViewBuilder
    func fence(_ kind: String, mirrored: Bool) -> some View {
        if !kind.isEmpty {
            Fence(kind: kind, mirrored: mirrored)
                .stroke(style: StrokeStyle(lineWidth: max(1, size * 0.055), lineCap: .round, lineJoin: .round))
                .frame(width: width)
        }
    }
}

nonisolated private struct Fence: Shape {
    let kind: String
    let mirrored: Bool

    func path(in rect: CGRect) -> Path {
        let w = rect.width, h = rect.height
        var path = Path()
        // Each drawn as the opening (left) one; the closing one is its mirror image.
        switch kind {
        case "(", ")":
            path.move(to: CGPoint(x: w * 0.75, y: 0))
            path.addQuadCurve(to: CGPoint(x: w * 0.75, y: h), control: CGPoint(x: w * 0.05 - h * 0.02, y: h / 2))
        case "[", "]":
            path.move(to: CGPoint(x: w * 0.75, y: 0))
            path.addLines([CGPoint(x: w * 0.75, y: 0), CGPoint(x: w * 0.3, y: 0), CGPoint(x: w * 0.3, y: h), CGPoint(x: w * 0.75, y: h)])
        case "{", "}":
            path.move(to: CGPoint(x: w * 0.85, y: 0))
            path.addQuadCurve(to: CGPoint(x: w * 0.48, y: h * 0.1), control: CGPoint(x: w * 0.48, y: 0))
            path.addLine(to: CGPoint(x: w * 0.48, y: h * 0.4))
            path.addQuadCurve(to: CGPoint(x: w * 0.12, y: h * 0.5), control: CGPoint(x: w * 0.48, y: h * 0.5))
            path.addQuadCurve(to: CGPoint(x: w * 0.48, y: h * 0.6), control: CGPoint(x: w * 0.48, y: h * 0.5))
            path.addLine(to: CGPoint(x: w * 0.48, y: h * 0.9))
            path.addQuadCurve(to: CGPoint(x: w * 0.85, y: h), control: CGPoint(x: w * 0.48, y: h))
        case "|":
            path.move(to: CGPoint(x: w * 0.5, y: 0))
            path.addLine(to: CGPoint(x: w * 0.5, y: h))
        case "‖":
            for x in [w * 0.35, w * 0.65] {
                path.move(to: CGPoint(x: x, y: 0))
                path.addLine(to: CGPoint(x: x, y: h))
            }
        case "⟨", "⟩":
            path.addLines([CGPoint(x: w * 0.75, y: 0), CGPoint(x: w * 0.25, y: h / 2), CGPoint(x: w * 0.75, y: h)])
        case "⌊", "⌋":
            path.addLines([CGPoint(x: w * 0.3, y: 0), CGPoint(x: w * 0.3, y: h), CGPoint(x: w * 0.75, y: h)])
        case "⌈", "⌉":
            path.addLines([CGPoint(x: w * 0.75, y: 0), CGPoint(x: w * 0.3, y: 0), CGPoint(x: w * 0.3, y: h)])
        default:
            break
        }
        guard mirrored else { return path.offsetBy(dx: rect.minX, dy: rect.minY) }
        return path.applying(CGAffineTransform(a: -1, b: 0, c: 0, d: 1, tx: w, ty: 0)).offsetBy(dx: rect.minX, dy: rect.minY)
    }
}

/// The radical sign and the bar over what is under the root.
nonisolated private struct Radical: Shape {
    let tick: CGFloat

    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.maxY - rect.height * 0.42))
        path.addLine(to: CGPoint(x: rect.minX + tick * 0.22, y: rect.maxY - rect.height * 0.5))
        path.addLine(to: CGPoint(x: rect.minX + tick * 0.5, y: rect.maxY))
        path.addLine(to: CGPoint(x: rect.minX + tick * 0.85, y: rect.minY + 1))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY + 1))
        return path
    }
}

/// A formula as a picture, for the PDF (made on the main actor, before the pages are set).
@MainActor
enum MathImage {
    /// Pixels per point: the PDF scales the picture back, so it stays sharp in print.
    static let scale: CGFloat = 4

    static func make(_ tex: String, size: CGFloat, first: Int? = nil) -> CGImage? {
        guard let node = TeX.parse(tex) else { return nil }
        let renderer = ImageRenderer(content: MathView(node: node, tex: tex, size: size, first: first).foregroundStyle(.black).padding(2))
        renderer.scale = scale
        return renderer.cgImage
    }

    /// Every display formula of a document that can be typeset, by its TeX.
    static func all(in markdown: String, size: CGFloat) -> [String: CGImage] {
        var images: [String: CGImage] = [:]
        // Keyed as the PDF looks them up (MathNumbering.key): numbered formulas by their first number too.
        func collect(_ blocks: [MarkdownBlock], counting: Bool) {
            let starts = counting ? MathNumbering.starts(blocks) : [:]
            for (index, block) in blocks.enumerated() {
                switch block {
                case .code("math", let tex):
                    let first = counting ? starts[index] : nil
                    let key = MathNumbering.key(tex, first: first)
                    if images[key] == nil { images[key] = make(tex, size: size, first: first) }
                case .quote(let inner): collect(inner, counting: false)
                default: break
                }
            }
        }
        collect(MarkdownParser.blocks(markdown), counting: true)
        return images
    }
}

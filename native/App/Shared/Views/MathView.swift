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

    var body: some View {
        MathNodeView(node: node, size: size)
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
            HStack(alignment: .firstTextBaseline, spacing: size * 0.04) {
                if !left.isEmpty { Text(left).font(.system(size: size * 1.25, weight: .light, design: .serif)) }
                MathNodeView(node: body, size: size)
                if !right.isEmpty { Text(right).font(.system(size: size * 1.25, weight: .light, design: .serif)) }
            }
        case .space(let ems):
            Color.clear.frame(width: size * ems, height: 1)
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
            .alignmentGuide(.firstTextBaseline) { dimensions in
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

/// The radical sign and the bar over what is under the root.
private struct Radical: Shape {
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

    static func make(_ tex: String, size: CGFloat) -> CGImage? {
        guard let node = TeX.parse(tex) else { return nil }
        let renderer = ImageRenderer(content: MathView(node: node, tex: tex, size: size).foregroundStyle(.black).padding(2))
        renderer.scale = scale
        return renderer.cgImage
    }

    /// Every display formula of a document that can be typeset, by its TeX.
    static func all(in markdown: String, size: CGFloat) -> [String: CGImage] {
        var images: [String: CGImage] = [:]
        func collect(_ blocks: [MarkdownBlock]) {
            for block in blocks {
                switch block {
                case .code("math", let tex): if images[tex] == nil { images[tex] = make(tex, size: size) }
                case .quote(let inner): collect(inner)
                default: break
                }
            }
        }
        collect(MarkdownParser.blocks(markdown))
        return images
    }
}

import CoreGraphics
import CoreText
import Foundation
import ImageIO

/// Paper for PDF and print: US Letter where it is the custom, A4 elsewhere.
public enum Paper: String, CaseIterable, Sendable {
    case a4, letter

    public var size: CGSize { self == .a4 ? CGSize(width: 595.28, height: 841.89) : CGSize(width: 612, height: 792) }

    public static var regional: Paper {
        Locale.current.measurementSystem == .us ? .letter : .a4
    }
}

public struct PDFOptions: Sendable {
    public var titlePage = false
    public var header = false
    public var pageNumbers = false
    public var paper = Paper.regional
    /// Shown on the title page, already formatted.
    public var date = Date().formatted(date: .long, time: .omitted)

    public init(titlePage: Bool = false, header: Bool = false, pageNumbers: Bool = false, paper: Paper = .regional) {
        self.titlePage = titlePage
        self.header = header
        self.pageNumbers = pageNumbers
        self.paper = paper
    }
}

/// A PDF of a document, typeset natively with Core Text (no web view): the template's type,
/// pages split line by line, headings kept with what follows, quotes and code boxed across
/// pages, images scaled to fit, and — as in the Tauri app (src/features/export/pagedPrint.ts) —
/// an optional title page, a header with the title, and "3 of 12" page numbers.
public enum PDFExport {
    /// Page margins in points: room above for the header and below for the page number.
    static let marginX: CGFloat = 60
    static let marginY: CGFloat = 66

    /// `math` gives a display formula's picture by its TeX, and how many pixels it has per point
    /// (the apps typeset formulas; without one, the TeX is set as code).
    public static func make(title: String, markdown: String, template: Template, options: PDFOptions = PDFOptions(),
                            math: [String: CGImage] = [:], mathScale: CGFloat = 1,
                            embed: (String) -> EmbedContent = { _ in .missing }) -> Data {
        let page = CGRect(origin: .zero, size: options.paper.size)
        var layout = PageLayout(content: page.insetBy(dx: marginX, dy: marginY), type: TypeSet(template))
        layout.math = math
        layout.mathScale = max(mathScale, 0.1)
        layout.add(MarkdownParser.blocks(markdown), embed: embed)
        let pages = layout.finish()

        let data = NSMutableData()
        var box = page
        let info = [kCGPDFContextTitle as String: title, kCGPDFContextCreator as String: "Margin"] as CFDictionary
        guard let consumer = CGDataConsumer(data: data as CFMutableData),
              let ctx = CGContext(consumer: consumer, mediaBox: &box, info) else { return Data() }
        let type = layout.type
        if options.titlePage {
            ctx.beginPDFPage(nil)
            draw(type.line(title, font: type.headingFont(level: 1, size: type.size * 2.2), alignment: .center), in: CGRect(x: marginX, y: page.midY, width: page.width - 2 * marginX, height: page.height * 0.2), ctx)
            draw(type.line(options.date, font: type.bodyFont, color: type.muted, alignment: .center), in: CGRect(x: marginX, y: page.midY - 60, width: page.width - 2 * marginX, height: 50), ctx)
            ctx.endPDFPage()
        }
        for (i, commands) in pages.enumerated() {
            ctx.beginPDFPage(nil)
            for command in commands { command(ctx) }
            let small = type.font(type.body.regular, size: 9)
            if options.header {
                draw(type.line(title, font: small, color: type.muted, alignment: .center), in: CGRect(x: marginX, y: page.height - 48, width: page.width - 2 * marginX, height: 22), ctx)
            }
            if options.pageNumbers {
                draw(type.line(.kit("\(i + 1) of \(pages.count)"), font: small, color: type.muted, alignment: .center), in: CGRect(x: marginX, y: 24, width: page.width - 2 * marginX, height: 22), ctx)
            }
            ctx.endPDFPage()
        }
        ctx.closePDF()
        return data as Data
    }

    static func draw(_ text: NSAttributedString, in rect: CGRect, _ ctx: CGContext) {
        let setter = CTFramesetterCreateWithAttributedString(text)
        let frame = CTFramesetterCreateFrame(setter, CFRange(location: 0, length: 0), CGPath(rect: rect, transform: nil), nil)
        CTFrameDraw(frame, ctx)
    }
}

/// Links in the PDF can be clicked: each run of a link's words gets a link area on its page.
enum PDFLinks {
    static let key = NSAttributedString.Key("MarginLinkURL")

    /// An address a PDF may open: a whole web, mail, phone or margin:// address (never a script).
    static func target(_ raw: String) -> NSURL? {
        guard HTMLExport.safeURL(raw) == raw, let url = URL(string: raw.trimmingCharacters(in: .whitespaces)),
              let scheme = url.scheme?.lowercased(), HTMLExport.safeSchemes.contains(scheme) else { return nil }
        return url as NSURL
    }

    static func annotate(_ frame: CTFrame, in rect: CGRect, _ ctx: CGContext) {
        let lines = CTFrameGetLines(frame) as? [CTLine] ?? []
        var origins = [CGPoint](repeating: .zero, count: lines.count)
        CTFrameGetLineOrigins(frame, CFRange(location: 0, length: 0), &origins)
        for (line, origin) in zip(lines, origins) {
            for run in CTLineGetGlyphRuns(line) as? [CTRun] ?? [] {
                let attributes = CTRunGetAttributes(run) as NSDictionary
                guard let url = attributes[key] as? NSURL else { continue }
                var ascent: CGFloat = 0, descent: CGFloat = 0
                let width = CGFloat(CTRunGetTypographicBounds(run, CFRange(location: 0, length: 0), &ascent, &descent, nil))
                let x = CTLineGetOffsetForStringIndex(line, CTRunGetStringRange(run).location, nil)
                let area = CGRect(x: rect.minX + origin.x + x, y: rect.minY + origin.y - descent, width: width, height: ascent + descent)
                ctx.setURL(url as CFURL, for: area)
            }
        }
    }
}

/// The template's type as Core Text attributes.
struct TypeSet {
    let template: Template
    let size: CGFloat
    let body: Template.Faces
    let ink = CGColor(gray: 0.13, alpha: 1)
    let muted = CGColor(gray: 0.47, alpha: 1)
    let accent = CGColor(red: 0.72, green: 0.38, blue: 0.11, alpha: 1)
    let shade = CGColor(red: 0.957, green: 0.953, blue: 0.937, alpha: 1)
    let line = CGColor(gray: 0.85, alpha: 1)

    init(_ template: Template) {
        self.template = template
        size = CGFloat(template.sizePt)
        body = template.body
    }

    var bodyFont: CTFont { font(body.regular, size: size) }

    func font(_ name: String?, size: CGFloat, bold: Bool = false, italic: Bool = false) -> CTFont {
        var base: CTFont
        if let name {
            base = CTFontCreateWithName(name as CFString, size, nil)
        } else {
            base = CTFontCreateUIFontForLanguage(.system, size, nil) ?? CTFontCreateWithName("Helvetica" as CFString, size, nil)
        }
        var traits: CTFontSymbolicTraits = []
        if bold { traits.insert(.traitBold) }
        if italic { traits.insert(.traitItalic) }
        if !traits.isEmpty, let styled = CTFontCreateCopyWithSymbolicTraits(base, size, nil, traits, traits) { base = styled }
        return base
    }

    func faced(bold: Bool, italic: Bool, size: CGFloat, faces: Template.Faces) -> CTFont {
        if bold, let name = faces.bold { return italic ? font(name, size: size, italic: true) : font(name, size: size) }
        if italic, let name = faces.italic { return font(name, size: size) }
        return font(faces.regular, size: size, bold: bold, italic: italic)
    }

    func headingFont(level: Int, size: CGFloat? = nil) -> CTFont {
        let scale: [CGFloat] = template.isBook ? [2.1, 1.3, 1.15, 1.05] : [2.0, 1.5, 1.2, 1.05]
        return faced(bold: true, italic: false, size: size ?? self.size * scale[min(level, 4) - 1], faces: template.heading)
    }

    var mono: CTFont { font("IBMPlexMono-Regular", size: size * 0.82) }

    func paragraphStyle(alignment: CTTextAlignment = .natural, firstIndent: CGFloat = 0, headIndent: CGFloat = 0, lineHeight: CGFloat = 1.45, tabs: [CGFloat] = []) -> CTParagraphStyle {
        var alignment = alignment
        var first = firstIndent, head = headIndent
        var multiple = lineHeight
        let tabStops = tabs.map { CTTextTabCreate(.left, Double($0), nil) } as CFArray
        var tabArray = tabStops
        return withUnsafeBytes(of: &alignment) { a in
            withUnsafeBytes(of: &first) { f in
                withUnsafeBytes(of: &head) { h in
                    withUnsafeBytes(of: &multiple) { m in
                        withUnsafeBytes(of: &tabArray) { t in
                            let settings = [
                                CTParagraphStyleSetting(spec: .alignment, valueSize: MemoryLayout<CTTextAlignment>.size, value: a.baseAddress!),
                                CTParagraphStyleSetting(spec: .firstLineHeadIndent, valueSize: MemoryLayout<CGFloat>.size, value: f.baseAddress!),
                                CTParagraphStyleSetting(spec: .headIndent, valueSize: MemoryLayout<CGFloat>.size, value: h.baseAddress!),
                                CTParagraphStyleSetting(spec: .lineHeightMultiple, valueSize: MemoryLayout<CGFloat>.size, value: m.baseAddress!),
                                CTParagraphStyleSetting(spec: .tabStops, valueSize: MemoryLayout<CFArray>.size, value: t.baseAddress!),
                            ]
                            return CTParagraphStyleCreate(settings, settings.count)
                        }
                    }
                }
            }
        }
    }

    func attributes(_ font: CTFont, color: CGColor? = nil, style: CTParagraphStyle) -> [NSAttributedString.Key: Any] {
        [NSAttributedString.Key(kCTFontAttributeName as String): font,
         NSAttributedString.Key(kCTForegroundColorAttributeName as String): color ?? ink,
         NSAttributedString.Key(kCTParagraphStyleAttributeName as String): style]
    }

    /// A single line (titles, header, page numbers): no extra line spacing.
    func line(_ text: String, font: CTFont, color: CGColor? = nil, alignment: CTTextAlignment = .natural) -> NSAttributedString {
        NSAttributedString(string: text, attributes: attributes(font, color: color, style: paragraphStyle(alignment: alignment, lineHeight: 1.0)))
    }

    /// Inline Markdown as attributed text in this type.
    func inline(_ text: String, size: CGFloat? = nil, faces: Template.Faces? = nil, bold: Bool = false, color: CGColor? = nil, style: CTParagraphStyle) -> NSMutableAttributedString {
        let out = NSMutableAttributedString()
        let size = size ?? self.size
        let faces = faces ?? body
        func add(_ nodes: [Inline], bold: Bool, italic: Bool, color: CGColor?, underline: Bool) {
            for node in nodes {
                switch node {
                case .text(let s):
                    var attrs = attributes(faced(bold: bold, italic: italic, size: size, faces: faces), color: color, style: style)
                    if underline { attrs[NSAttributedString.Key(kCTUnderlineStyleAttributeName as String)] = CTUnderlineStyle.single.rawValue }
                    out.append(NSAttributedString(string: s.replacingOccurrences(of: "\n", with: " "), attributes: attrs))
                case .code(let s):
                    out.append(NSAttributedString(string: s, attributes: attributes(font("IBMPlexMono-Regular", size: size * 0.88), color: color, style: style)))
                case .strong(let c): add(c, bold: true, italic: italic, color: color, underline: underline)
                case .emphasis(let c): add(c, bold: bold, italic: true, color: color, underline: underline)
                case .strikethrough(let c): add(c, bold: bold, italic: italic, color: muted, underline: underline)
                case .link(let url, let c):
                    let from = out.length
                    add(c, bold: bold, italic: italic, color: accent, underline: true)
                    // Remembered on the words, so the page can make them clickable where they land.
                    if let target = PDFLinks.target(url) { out.addAttribute(PDFLinks.key, value: target, range: NSRange(location: from, length: out.length - from)) }
                case .image(let alt, _): add([.text("[\(alt)]")], bold: bold, italic: true, color: muted, underline: false)
                }
            }
        }
        add(InlineMarkdown.parse(text), bold: bold, italic: false, color: color, underline: false)
        return out
    }
}

/// Lays blocks out onto pages; each page is a list of drawing commands.
struct PageLayout {
    typealias Command = (CGContext) -> Void
    enum Box { case none, quote, code }

    let content: CGRect
    let type: TypeSet
    var pages: [[Command]] = [[]]
    /// Where the next block starts, measured up from the page's bottom (PDF coordinates).
    var cursor: CGFloat
    var atTop = true
    /// Display formulas as pictures, by their TeX (and first number: `MathNumbering.key`).
    var math: [String: CGImage] = [:]
    var mathScale: CGFloat = 1
    /// The next equation number (formulas at the top level are counted).
    var mathNumber = 1

    func mathKey(_ tex: String, quoted: Bool) -> String { MathNumbering.key(tex, first: quoted ? nil : mathNumber) }

    init(content: CGRect, type: TypeSet) {
        self.content = content
        self.type = type
        cursor = content.maxY
    }

    mutating func finish() -> [[Command]] {
        if pages.last?.isEmpty == true, pages.count > 1 { pages.removeLast() }
        return pages
    }

    mutating func newPage() {
        pages.append([])
        cursor = content.maxY
        atTop = true
    }

    mutating func space(_ points: CGFloat) {
        if !atTop { cursor -= points }
    }

    mutating func add(_ blocks: [MarkdownBlock], embed: (String) -> EmbedContent, quoted: Bool = false) {
        var previous: MarkdownBlock?
        for block in blocks {
            add(block, after: previous, embed: embed, quoted: quoted)
            previous = block
        }
    }

    mutating func add(_ block: MarkdownBlock, after previous: MarkdownBlock?, embed: (String) -> EmbedContent, quoted: Bool) {
        let size = type.size
        let indent: CGFloat = quoted ? 18 : 0
        switch block {
        case .heading(let level, let text):
            // A heading never sits alone at the foot of a page.
            if cursor - content.minY < size * 6 { newPage() }
            space(size * (level <= 2 ? 1.4 : 1.0))
            let alignment: CTTextAlignment = type.template.isBook && level <= 3 ? .center : .natural
            let style = type.paragraphStyle(alignment: alignment, lineHeight: 1.15)
            let font = type.headingFont(level: level)
            let text = type.inline(text, size: CTFontGetSize(font), faces: type.template.heading, bold: true, style: style)
            flow(text, indent: indent, box: quoted ? .quote : .none)
            if type.template.report && level == 1 || type.template == .docs && level <= 2 {
                rule(width: type.template == .docs ? 0.6 : 1.5, color: type.template == .docs ? type.line : type.ink)
            }
            space(size * 0.5)
        case .paragraph(let text):
            let book = type.template.isBook
            let indentFirst = book && previous.map { if case .paragraph = $0 { true } else { false } } == true
            let style = type.paragraphStyle(alignment: book ? .justified : .natural, firstIndent: indentFirst ? size * 1.5 : 0)
            flow(type.inline(text, color: quoted ? type.muted : nil, style: style), indent: indent, box: quoted ? .quote : .none)
            space(book ? 0 : size * 0.8)
        case .list(let items):
            for item in items {
                let marker = item.checked.map { $0 ? "☑" : "☐" } ?? item.number.map { "\($0)." } ?? "•"
                let left = CGFloat(item.depth) * 18 + 20
                let style = type.paragraphStyle(firstIndent: left - 20, headIndent: left, tabs: [left])
                let text = NSMutableAttributedString(attributedString: type.inline("\(marker)\t", color: type.muted, style: style))
                text.append(type.inline(item.text, color: item.checked == true ? type.muted : nil, style: style))
                flow(text, indent: indent, box: quoted ? .quote : .none)
                space(size * 0.25)
            }
            space(size * 0.6)
        case .quote(let inner):
            add(inner, embed: embed, quoted: true)
        case .code("math", let tex) where math[mathKey(tex, quoted: quoted)] != nil:
            if let formula = math[mathKey(tex, quoted: quoted)] { picture(formula, pointsPerPixel: 1 / mathScale) }
            if !quoted, let node = TeX.parse(tex) { mathNumber += MathNumbering.autoCount(node) }
        case .code(_, let text):
            space(size * 0.3)
            let style = type.paragraphStyle(lineHeight: 1.25)
            let attributed = NSAttributedString(string: text, attributes: type.attributes(type.mono, style: style))
            flow(attributed, indent: indent + 12, box: .code)
            space(size * 1.0)
        case .table(let header, _, let rows):
            table(header: header, rows: rows, indent: indent)
        case .rule:
            space(size * 0.8)
            if type.template.isBook {
                flow(type.line("⁂", font: type.bodyFont, color: type.muted, alignment: .center), indent: 0, box: .none)
            } else {
                rule(width: 0.6, color: type.line)
            }
            space(size * 0.8)
        case .embed(let name):
            switch embed(name) {
            case .image(let data, _): image(data)
            case .table(let header, let rows): table(header: header, rows: rows, indent: indent)
            case .document(let inner): add(inner, embed: { _ in .missing }, quoted: true)
            case .missing:
                flow(type.inline(.kit("“\(name)” isn’t in the library"), color: type.muted, style: type.paragraphStyle()), indent: indent, box: .none)
                space(size * 0.8)
            }
        }
    }

    /// Sets text into the space left, continuing on new pages line by line.
    mutating func flow(_ text: NSAttributedString, indent: CGFloat, box: Box) {
        guard text.length > 0 else { return }
        let type = self.type
        let setter = CTFramesetterCreateWithAttributedString(text)
        var start = 0
        while start < text.length {
            let available = cursor - content.minY
            let rect = CGRect(x: content.minX + indent, y: content.minY, width: content.width - indent, height: max(0, available))
            let frame = CTFramesetterCreateFrame(setter, CFRange(location: start, length: 0), CGPath(rect: rect, transform: nil), nil)
            let visible = CTFrameGetVisibleStringRange(frame)
            if visible.length == 0 {
                if atTop { return } // can't fit even on an empty page: give up rather than loop
                newPage()
                continue
            }
            let used = usedHeight(frame, rect: rect)
            let top = cursor
            let bottom = top - used
            let boxX = content.minX + (box == .quote ? indent - 18 : indent - 12)
            switch box {
            case .quote:
                let bar = CGRect(x: content.minX + max(0, indent - 18), y: bottom, width: 3, height: used)
                pages[pages.count - 1].append { ctx in
                    ctx.setFillColor(type.line)
                    ctx.fill(bar)
                }
            case .code:
                let shade = CGRect(x: boxX, y: bottom - 6, width: content.maxX - boxX, height: used + 12)
                pages[pages.count - 1].append { ctx in
                    ctx.setFillColor(type.shade)
                    ctx.addPath(CGPath(roundedRect: shade, cornerWidth: 5, cornerHeight: 5, transform: nil))
                    ctx.fillPath()
                }
            case .none:
                break
            }
            pages[pages.count - 1].append { ctx in
                CTFrameDraw(frame, ctx)
                PDFLinks.annotate(frame, in: rect, ctx)
            }
            cursor = bottom
            atTop = false
            start += visible.length
            if start < text.length { newPage() }
        }
    }

    /// How much of `rect` the frame's lines fill, from its top.
    func usedHeight(_ frame: CTFrame, rect: CGRect) -> CGFloat {
        let lines = CTFrameGetLines(frame) as? [CTLine] ?? []
        guard let last = lines.last else { return 0 }
        var origins = [CGPoint](repeating: .zero, count: lines.count)
        CTFrameGetLineOrigins(frame, CFRange(location: 0, length: 0), &origins)
        var descent: CGFloat = 0
        CTLineGetTypographicBounds(last, nil, &descent, nil)
        return rect.height - (origins[lines.count - 1].y - descent)
    }

    mutating func rule(width: CGFloat, color: CGColor) {
        let y = cursor - 4
        let x0 = content.minX, x1 = content.maxX
        pages[pages.count - 1].append { ctx in
            ctx.setStrokeColor(color)
            ctx.setLineWidth(width)
            ctx.move(to: CGPoint(x: x0, y: y))
            ctx.addLine(to: CGPoint(x: x1, y: y))
            ctx.strokePath()
        }
        cursor -= 8
        atTop = false
    }

    /// Columns of equal width, the header bold over a rule; long cells wrap within their column.
    mutating func table(header: [String], rows: [[String]], indent: CGFloat) {
        let columns = max(1, header.count)
        let width = (content.width - indent) / CGFloat(columns)
        let small = type.size * 0.88
        func row(_ cells: [String], bold: Bool) {
            let texts = (0..<columns).map { i in type.inline(i < cells.count ? cells[i] : "", size: small, bold: bold, style: type.paragraphStyle(lineHeight: 1.2)) }
            let heights = texts.map { text -> CGFloat in
                let setter = CTFramesetterCreateWithAttributedString(text)
                return CTFramesetterSuggestFrameSizeWithConstraints(setter, CFRange(), nil, CGSize(width: width - 10, height: .greatestFiniteMagnitude), nil).height
            }
            let height = (heights.max() ?? 0) + 8
            if cursor - height < content.minY { newPage() }
            let top = cursor
            for (i, text) in texts.enumerated() {
                let rect = CGRect(x: content.minX + indent + CGFloat(i) * width, y: top - height, width: width - 10, height: height - 4)
                let frame = CTFramesetterCreateFrame(CTFramesetterCreateWithAttributedString(text), CFRange(), CGPath(rect: rect, transform: nil), nil)
                pages[pages.count - 1].append { ctx in
                    CTFrameDraw(frame, ctx)
                    PDFLinks.annotate(frame, in: rect, ctx)
                }
            }
            cursor = top - height
            atTop = false
            rule(width: bold ? 1 : 0.4, color: bold ? type.ink : type.line)
        }
        space(type.size * 0.5)
        row(header, bold: true)
        for cells in rows { row(cells, bold: false) }
        space(type.size)
    }

    /// An image at its own size (as at 96 dpi), never wider than the text nor taller than 60% of a page.
    mutating func image(_ data: Data) {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { return }
        picture(image, pointsPerPixel: 0.75)
    }

    /// A picture centred on the page, never wider than the text nor taller than 60% of a page.
    mutating func picture(_ image: CGImage, pointsPerPixel: CGFloat) {
        let natural = CGSize(width: CGFloat(image.width) * pointsPerPixel, height: CGFloat(image.height) * pointsPerPixel)
        let scale = min(1, content.width / natural.width, content.height * 0.6 / natural.height)
        let size = CGSize(width: natural.width * scale, height: natural.height * scale)
        space(type.size * 0.6)
        if cursor - size.height < content.minY { newPage() }
        let rect = CGRect(x: content.midX - size.width / 2, y: cursor - size.height, width: size.width, height: size.height)
        pages[pages.count - 1].append { ctx in ctx.draw(image, in: rect) }
        cursor -= size.height
        atTop = false
        space(type.size * 0.8)
    }
}

extension Template {
    var report: Bool { self == .report }
}

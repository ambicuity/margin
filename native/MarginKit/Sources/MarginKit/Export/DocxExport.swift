import Foundation

/// A Word document (.docx) for a document, built natively so it works on iPhone and iPad too:
/// headings, paragraphs (Book: justified with a first-line indent), lists and tasks, quotes,
/// code, tables, rules, links, and content blocks (images inline, CSV as tables). Fonts are the
/// template's Word fonts (src/lib/export/templates.ts).
public enum DocxExport {
    /// Half-points, as Word measures text: 12 pt body.
    static let bodySize = 24

    public static func make(title: String, markdown: String, template: Template, embed: @escaping (String) -> EmbedContent = { _ in .missing }) -> Data {
        var writer = Writer(template: template, embed: embed)
        writer.add(MarkdownParser.blocks(markdown))
        var entries: [ZipArchive.Entry] = [
            .init("[Content_Types].xml", contentTypes(images: writer.images)),
            .init("_rels/.rels", """
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>
            """),
            .init("docProps/core.xml", """
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>\(xml(title))</dc:title><dc:creator>Margin</dc:creator></cp:coreProperties>
            """),
            .init("word/document.xml", writer.document()),
            .init("word/styles.xml", styles(template)),
            .init("word/_rels/document.xml.rels", writer.relationships()),
        ]
        entries += writer.images.map { ZipArchive.Entry("word/media/\($0.name)", $0.data) }
        return ZipArchive.stored(entries)
    }

    static func contentTypes(images: [Writer.Image]) -> String {
        let extensions = Set(images.map { ($0.name as NSString).pathExtension })
        let defaults = extensions.sorted().map { "<Default Extension=\"\($0)\" ContentType=\"image/\($0 == "jpg" ? "jpeg" : $0)\"/>" }.joined()
        return """
        <?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>\(defaults)<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>
        """
    }

    static func styles(_ t: Template) -> String {
        let body = xml(t.docxFont), head = xml(t.docxHeadingFont)
        let paragraph = t.isBook ? "<w:spacing w:after=\"0\" w:line=\"300\" w:lineRule=\"auto\"/><w:jc w:val=\"both\"/><w:ind w:firstLine=\"432\"/>"
                                 : "<w:spacing w:after=\"160\" w:line=\"300\" w:lineRule=\"auto\"/>"
        func heading(_ level: Int, _ size: Int) -> String {
            let center = t.isBook ? "<w:jc w:val=\"center\"/>" : ""
            return "<w:style w:type=\"paragraph\" w:styleId=\"Heading\(level)\"><w:name w:val=\"heading \(level)\"/><w:basedOn w:val=\"Normal\"/><w:next w:val=\"Normal\"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before=\"360\" w:after=\"120\"/>\(center)<w:ind w:firstLine=\"0\"/><w:outlineLvl w:val=\"\(level - 1)\"/></w:pPr><w:rPr><w:rFonts w:ascii=\"\(head)\" w:hAnsi=\"\(head)\" w:cs=\"\(head)\"/><w:b/><w:sz w:val=\"\(size)\"/></w:rPr></w:style>"
        }
        return """
        <?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="\(body)" w:hAnsi="\(body)" w:cs="\(body)"/><w:sz w:val="\(bodySize)"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>\(paragraph)</w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>\(heading(1, 40))\(heading(2, 32))\(heading(3, 28))\(heading(4, 26))<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="567" w:firstLine="0"/><w:jc w:val="left"/></w:pPr><w:rPr><w:i/><w:color w:val="555555"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="left"/><w:shd w:val="clear" w:color="auto" w:fill="F4F3EF"/></w:pPr><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/><w:sz w:val="19"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="60"/><w:jc w:val="left"/></w:pPr></w:style><w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="B8621B"/><w:u w:val="single"/></w:rPr></w:style></w:styles>
        """
    }

    static func xml(_ s: String) -> String {
        var out = s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;").replacingOccurrences(of: "\"", with: "&quot;")
        // XML 1.0 can't hold most control characters.
        out.unicodeScalars.removeAll { $0.value < 0x20 && $0 != "\t" && $0 != "\n" && $0 != "\r" }
        return out
    }

    struct Writer {
        struct Image { let name: String; let data: Data; let rid: String; let width: Int; let height: Int }
        struct Marks { var bold = false, italic = false, strike = false, code = false }

        let template: Template
        let embed: (String) -> EmbedContent
        var body = ""
        var links: [(rid: String, url: String)] = []
        var images: [Image] = []
        var nextId = 10

        init(template: Template, embed: @escaping (String) -> EmbedContent) {
            self.template = template
            self.embed = embed
        }

        mutating func rid() -> String { nextId += 1; return "rId\(nextId)" }

        func document() -> String {
            "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\" xmlns:wp=\"http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing\" xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\" xmlns:pic=\"http://schemas.openxmlformats.org/drawingml/2006/picture\"><w:body>\(body)<w:sectPr><w:pgMar w:top=\"1247\" w:right=\"1134\" w:bottom=\"1247\" w:left=\"1134\" w:header=\"708\" w:footer=\"708\" w:gutter=\"0\"/></w:sectPr></w:body></w:document>"
        }

        func relationships() -> String {
            let linkRels = links.map { "<Relationship Id=\"\($0.rid)\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink\" Target=\"\(DocxExport.xml($0.url))\" TargetMode=\"External\"/>" }
            let imageRels = images.map { "<Relationship Id=\"\($0.rid)\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/image\" Target=\"media/\($0.name)\"/>" }
            return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/>" + (linkRels + imageRels).joined() + "</Relationships>"
        }

        mutating func add(_ blocks: [MarkdownBlock], quoted: Bool = false) {
            var previous: MarkdownBlock?
            for block in blocks {
                add(block, quoted: quoted, after: previous)
                previous = block
            }
        }

        mutating func add(_ block: MarkdownBlock, quoted: Bool, after previous: MarkdownBlock?) {
            switch block {
            case .heading(let level, let text):
                paragraph(style: "Heading\(min(level, 4))", runs: runs(text))
            case .paragraph(let text):
                // Book: the first paragraph after a heading, break or other block isn't indented.
                var extra = ""
                if template.isBook, previous.map({ if case .paragraph = $0 { false } else { true } }) ?? true {
                    extra = "<w:ind w:firstLine=\"0\"/>"
                }
                paragraph(style: quoted ? "Quote" : nil, extra: extra, runs: runs(text))
            case .list(let items):
                for item in items {
                    let marker = item.checked.map { $0 ? "☑ " : "☐ " } ?? (item.number.map { "\($0). " } ?? "• ")
                    let indent = 360 + item.depth * 360
                    paragraph(style: "ListParagraph", extra: "<w:ind w:left=\"\(indent)\" w:hanging=\"280\"/>", runs: run(marker, Marks()) + runs(item.text))
                }
            case .quote(let inner):
                add(inner, quoted: true)
            case .code(_, let text):
                for line in text.split(separator: "\n", omittingEmptySubsequences: false) {
                    paragraph(style: "Code", runs: run(String(line), Marks()))
                }
            case .table(let header, _, let rows):
                table(header: header, rows: rows)
            case .rule:
                if template.isBook {
                    paragraph(extra: "<w:jc w:val=\"center\"/><w:ind w:firstLine=\"0\"/>", runs: run("⁂", Marks()))
                } else {
                    paragraph(extra: "<w:pBdr><w:bottom w:val=\"single\" w:sz=\"6\" w:space=\"1\" w:color=\"DDDDDD\"/></w:pBdr>", runs: "")
                }
            case .embed(let name):
                switch embed(name) {
                case .image(let data, let mime): image(data, mime: mime, name: name)
                case .table(let header, let rows): table(header: header, rows: rows)
                case .document(let inner): add(inner, quoted: true)
                case .missing: paragraph(runs: run(.kit("“\(name)” isn’t in the library"), Marks(italic: true)))
                }
            }
        }

        mutating func paragraph(style: String? = nil, extra: String = "", runs: String) {
            let pStyle = style.map { "<w:pStyle w:val=\"\($0)\"/>" } ?? ""
            body += "<w:p><w:pPr>\(pStyle)\(extra)</w:pPr>\(runs)</w:p>"
        }

        mutating func runs(_ text: String) -> String {
            InlineMarkdown.parse(text).map { render($0, Marks()) }.joined()
        }

        mutating func render(_ node: Inline, _ marks: Marks) -> String {
            switch node {
            case .text(let s): return run(s.replacingOccurrences(of: "\n", with: " "), marks)
            case .code(let s): var m = marks; m.code = true; return run(s, m)
            case .strong(let c): var m = marks; m.bold = true; return c.map { render($0, m) }.joined()
            case .emphasis(let c): var m = marks; m.italic = true; return c.map { render($0, m) }.joined()
            case .strikethrough(let c): var m = marks; m.strike = true; return c.map { render($0, m) }.joined()
            case .link(let url, let c):
                let id = rid()
                links.append((id, url))
                let inner = c.map { render($0, marks) }.joined().replacingOccurrences(of: "<w:rPr>", with: "<w:rPr><w:rStyle w:val=\"Hyperlink\"/>")
                return "<w:hyperlink r:id=\"\(id)\">\(inner)</w:hyperlink>"
            case .image(let alt, _): return run("[\(alt)]", marks)
            }
        }

        func run(_ text: String, _ m: Marks) -> String {
            var props = ""
            if m.bold { props += "<w:b/>" }
            if m.italic { props += "<w:i/>" }
            if m.strike { props += "<w:strike/>" }
            if m.code { props += "<w:rFonts w:ascii=\"Courier New\" w:hAnsi=\"Courier New\" w:cs=\"Courier New\"/>" }
            return "<w:r><w:rPr>\(props)</w:rPr><w:t xml:space=\"preserve\">\(DocxExport.xml(text))</w:t></w:r>"
        }

        mutating func table(header: [String], rows: [[String]]) {
            func cell(_ text: String, bold: Bool) -> String {
                var marks = Marks()
                marks.bold = bold
                let content = bold ? run(text, marks) : runs(text)
                return "<w:tc><w:tcPr><w:tcW w:w=\"0\" w:type=\"auto\"/></w:tcPr><w:p><w:pPr><w:ind w:firstLine=\"0\"/><w:jc w:val=\"left\"/></w:pPr>\(content)</w:p></w:tc>"
            }
            var xml = "<w:tbl><w:tblPr><w:tblW w:w=\"5000\" w:type=\"pct\"/><w:tblBorders><w:bottom w:val=\"single\" w:sz=\"4\" w:color=\"DDDDDD\"/><w:insideH w:val=\"single\" w:sz=\"4\" w:color=\"DDDDDD\"/></w:tblBorders></w:tblPr>"
            xml += "<w:tr>" + header.map { cell($0, bold: true) }.joined() + "</w:tr>"
            for row in rows { xml += "<w:tr>" + row.map { cell($0, bold: false) }.joined() + "</w:tr>" }
            body += xml + "</w:tbl><w:p/>"
        }

        /// An image, inline, at its own size up to the text's width (16 cm).
        mutating func image(_ data: Data, mime: String, name: String) {
            let ext = mime == "image/jpeg" ? "jpg" : (mime.split(separator: "/").last.map(String.init) ?? "png")
            let (width, height) = ImageSize.pixels(data) ?? (600, 400)
            let maxWidth = 16.0 * 360_000 // 16 cm in EMU
            let natural = Double(width) * 9525 // 96 dpi pixels in EMU
            let scale = min(1, maxWidth / natural)
            let cx = Int(natural * scale), cy = Int(Double(height) * 9525 * scale)
            let id = rid()
            images.append(Image(name: "image\(images.count + 1).\(ext)", data: data, rid: id, width: cx, height: cy))
            let n = images.count
            let alt = DocxExport.xml(LibraryPath.split(LibraryPath.name(of: name)).stem)
            body += "<w:p><w:pPr><w:jc w:val=\"center\"/><w:ind w:firstLine=\"0\"/></w:pPr><w:r><w:drawing><wp:inline><wp:extent cx=\"\(cx)\" cy=\"\(cy)\"/><wp:docPr id=\"\(n)\" name=\"\(alt)\" descr=\"\(alt)\"/><a:graphic><a:graphicData uri=\"http://schemas.openxmlformats.org/drawingml/2006/picture\"><pic:pic><pic:nvPicPr><pic:cNvPr id=\"\(n)\" name=\"\(alt)\"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed=\"\(id)\"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x=\"0\" y=\"0\"/><a:ext cx=\"\(cx)\" cy=\"\(cy)\"/></a:xfrm><a:prstGeom prst=\"rect\"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>"
        }
    }
}

/// An image's pixel size from its header (PNG, JPEG, GIF), without decoding it.
public enum ImageSize {
    public static func pixels(_ data: Data) -> (Int, Int)? {
        let b = [UInt8](data.prefix(64 * 1024))
        func be16(_ i: Int) -> Int { Int(b[i]) << 8 | Int(b[i + 1]) }
        func be32(_ i: Int) -> Int { be16(i) << 16 | be16(i + 2) }
        if b.count > 24, b[0] == 0x89, b[1] == 0x50 { return (be32(16), be32(20)) }
        if b.count > 10, b[0] == 0x47, b[1] == 0x49 { return (Int(b[6]) | Int(b[7]) << 8, Int(b[8]) | Int(b[9]) << 8) }
        if b.count > 4, b[0] == 0xFF, b[1] == 0xD8 {
            var i = 2
            while i + 9 < b.count {
                guard b[i] == 0xFF else { return nil }
                let marker = b[i + 1]
                let length = be16(i + 2)
                if (0xC0...0xCF).contains(marker), ![0xC4, 0xC8, 0xCC].contains(marker) { return (be16(i + 7), be16(i + 5)) }
                i += 2 + length
            }
        }
        return nil
    }
}

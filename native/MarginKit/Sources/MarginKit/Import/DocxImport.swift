import Foundation

/// Word (.docx) → Margin Markdown, on every device (the Tauri app uses mammoth + turndown; this
/// reads the Office Open XML itself): headings and titles from Word's styles, bold, italic,
/// struck text, links, bulleted and numbered lists (from Word's numbering, or typed "• " / "1. "
/// markers — Margin's own Word export writes those), quotes, code, tables (first row the header,
/// a cell's paragraphs joined with `<br>`), and images, handed to `saveImage` and written as
/// `/name.ext` content blocks. Deleted tracked changes, field codes and text boxes are left out.
public enum DocxImport {
    /// The image formats Margin's preview shows (JPEG, PNG, GIF, WebP); others are skipped.
    static let imageExtensions: Set<String> = ["png", "jpg", "jpeg", "gif", "webp"]

    /// - Parameter saveImage: saves an embedded image (its bytes and extension) and returns the
    ///   name to reference.
    public static func markdown(from data: Data, saveImage: (Data, String) throws -> String) throws -> String {
        let zip: ZipReader
        do { zip = try ZipReader(data) } catch { throw ImportError.notWord }
        guard let document = zip.entry("word/document.xml") else { throw ImportError.notWord }
        let styles = Styles(zip.entry("word/styles.xml"))
        let numbering = Numbering(zip.entry("word/numbering.xml"))
        let links = Relationships(zip.entry("word/_rels/document.xml.rels"))
        return try withoutActuallyEscaping(saveImage) { saveImage in
            let reader = Reader(styles: styles, numbering: numbering) { id in
                guard let target = links.targets[id] else { return nil }
                let path = target.hasPrefix("/") ? String(target.dropFirst()) : "word/" + target
                let ext = (path as NSString).pathExtension.lowercased()
                guard imageExtensions.contains(ext), let bytes = zip.entry(path) else { return nil }
                return try saveImage(bytes, ext == "jpeg" ? "jpg" : ext)
            } link: { id in
                links.external[id]
            }
            let parser = XMLParser(data: document)
            parser.delegate = reader
            guard parser.parse() else { throw reader.failure ?? ImportError.notWord }
            if let failure = reader.failure { throw failure }
            return MarkdownWriter.document(reader.blocks)
        }
    }

    // MARK: - The parts beside the document

    /// Paragraph styles by id: what each one means for Markdown, following `basedOn`.
    struct Styles {
        enum Kind: Equatable { case heading(Int), quote, code, bullet, numbered }
        private var names: [String: String] = [:]
        private var parents: [String: String] = [:]

        init(_ data: Data?) {
            guard let data else { return }
            let found = SimpleXML.elements(in: data, named: ["w:style", "w:name", "w:basedOn"])
            var current: String?
            for element in found {
                switch element.name {
                case "w:style": current = element.attributes["w:styleId"]
                case "w:name": if let current { names[current] = element.attributes["w:val"]?.lowercased() }
                case "w:basedOn": if let current { parents[current] = element.attributes["w:val"] }
                default: break
                }
            }
        }

        func kind(_ id: String?) -> Kind? {
            var id = id
            var seen = Set<String>()
            while let current = id, seen.insert(current).inserted {
                if let kind = Self.kind(name: names[current] ?? current.lowercased()) { return kind }
                id = parents[current]
            }
            return nil
        }

        static func kind(name: String) -> Kind? {
            let compact = name.replacingOccurrences(of: " ", with: "")
            if let match = compact.firstMatch(of: /^heading([1-6])$/), let level = Int(match.1) { return .heading(level) }
            switch compact {
            case "title": return .heading(1)
            case "subtitle": return .heading(2)
            case "quote", "intensequote", "blocktext": return .quote
            case "code", "sourcecode", "htmlpreformatted", "plaintext": return .code
            default: break
            }
            if compact.hasPrefix("listbullet") { return .bullet }
            if compact.hasPrefix("listnumber") { return .numbered }
            return nil
        }
    }

    /// Word's list definitions: whether a list level is bulleted or numbered.
    struct Numbering {
        private var abstractFormats: [String: [Int: String]] = [:]
        private var abstractOf: [String: String] = [:]

        init(_ data: Data?) {
            guard let data else { return }
            var abstract: String?, level: Int?, num: String?
            for element in SimpleXML.elements(in: data, named: ["w:abstractNum", "w:lvl", "w:numFmt", "w:num", "w:abstractNumId"]) {
                switch element.name {
                case "w:abstractNum": abstract = element.attributes["w:abstractNumId"]; num = nil
                case "w:lvl": level = element.attributes["w:ilvl"].flatMap(Int.init)
                case "w:numFmt":
                    if let abstract, let level, num == nil { abstractFormats[abstract, default: [:]][level] = element.attributes["w:val"] }
                case "w:num": num = element.attributes["w:numId"]; abstract = nil
                case "w:abstractNumId": if let num { abstractOf[num] = element.attributes["w:val"] }
                default: break
                }
            }
        }

        func isBullet(numId: String, level: Int) -> Bool {
            guard let abstract = abstractOf[numId], let format = abstractFormats[abstract]?[level] else { return true }
            return format == "bullet" || format == "none"
        }
    }

    struct Relationships {
        var targets: [String: String] = [:]
        var external: [String: String] = [:]

        init(_ data: Data?) {
            guard let data else { return }
            for element in SimpleXML.elements(in: data, named: ["Relationship"]) {
                guard let id = element.attributes["Id"], let target = element.attributes["Target"] else { continue }
                if element.attributes["TargetMode"] == "External" {
                    // Only web and mail links become Markdown links.
                    if target.hasPrefix("http://") || target.hasPrefix("https://") || target.hasPrefix("mailto:") { external[id] = target }
                } else {
                    targets[id] = target
                }
            }
        }
    }

    // MARK: - The document

    final class Reader: NSObject, XMLParserDelegate {
        let styles: Styles
        let numbering: Numbering
        let image: (String) throws -> String?
        let link: (String) -> String?
        var blocks: [MarkdownWriter.Block] = []
        var failure: Error?

        // The paragraph being read.
        private var segments: [MarkdownWriter.Segment] = []
        private var style: String?
        private var list: (numId: String, level: Int)?
        private var images: [String] = []
        /// The paragraph's left indent (twentieths of a point): the depth of a typed list item.
        private var indent = 0
        // The run being read.
        private var bold = false, italic = false, strike = false
        private var inText = false
        private var linkTarget: String?
        // Ignored stretches: deleted text, field instructions, text boxes.
        private var skipping = 0
        // Tables: the rows of the outermost table, and its cells' paragraphs.
        private var tableDepth = 0
        private var rows: [[String]] = []
        private var cellParagraphs: [String] = []
        private var counters: [String: [Int: Int]] = [:]

        init(styles: Styles, numbering: Numbering, image: @escaping (String) throws -> String?, link: @escaping (String) -> String?) {
            self.styles = styles
            self.numbering = numbering
            self.image = image
            self.link = link
        }

        private static let skipped: Set<String> = ["w:del", "w:instrText", "w:txbxContent", "w:delText", "mc:Fallback"]

        func parser(_ parser: XMLParser, didStartElement name: String, namespaceURI: String?, qualifiedName: String?, attributes: [String: String]) {
            if Self.skipped.contains(name) { skipping += 1 }
            guard skipping == 0 else { return }
            switch name {
            case "w:p":
                segments = []; style = nil; list = nil; images = []; indent = 0
            case "w:pStyle": style = attributes["w:val"]
            case "w:ind": indent = Int(attributes["w:left"] ?? attributes["w:start"] ?? "") ?? indent
            case "w:numId":
                if let id = attributes["w:val"], id != "0" { list = (id, list?.level ?? 0) }
            case "w:ilvl":
                let level = Int(attributes["w:val"] ?? "0") ?? 0
                list = (list?.numId ?? "", level)
            case "w:r": bold = false; italic = false; strike = false
            case "w:b": bold = Self.on(attributes)
            case "w:i": italic = Self.on(attributes)
            case "w:strike", "w:dstrike": strike = Self.on(attributes)
            case "w:rStyle":
                switch attributes["w:val"]?.lowercased() {
                case "strong": bold = true
                case "emphasis": italic = true
                default: break
                }
            case "w:t": inText = true
            case "w:tab": append(" ")
            case "w:br", "w:cr": append(tableDepth > 0 ? "<br>" : "\n")
            case "w:hyperlink": linkTarget = attributes["r:id"].flatMap(link)
            case "a:blip":
                if let id = attributes["r:embed"] { addImage(id) }
            case "v:imagedata":
                if let id = attributes["r:id"] { addImage(id) }
            case "w:tbl":
                tableDepth += 1
                if tableDepth == 1 { rows = [] }
            case "w:tr": if tableDepth == 1 { rows.append([]) }
            case "w:tc": if tableDepth == 1 { cellParagraphs = [] }
            default: break
            }
        }

        func parser(_ parser: XMLParser, didEndElement name: String, namespaceURI: String?, qualifiedName: String?) {
            if Self.skipped.contains(name) {
                skipping -= 1
                return
            }
            guard skipping == 0 else { return }
            switch name {
            case "w:t": inText = false
            case "w:hyperlink": linkTarget = nil
            case "w:p": endParagraph()
            case "w:tc":
                if tableDepth == 1, !rows.isEmpty {
                    rows[rows.count - 1].append(cellParagraphs.filter { !$0.isEmpty }.joined(separator: "<br>"))
                }
            case "w:tbl":
                if tableDepth == 1, !rows.isEmpty { blocks.append(.table(MarkdownWriter.table(rows))) }
                tableDepth -= 1
            default: break
            }
        }

        func parser(_ parser: XMLParser, foundCharacters string: String) {
            guard skipping == 0, inText else { return }
            append(string)
        }

        func parser(_ parser: XMLParser, parseErrorOccurred parseError: Error) {
            failure = ImportError.notWord
        }

        private func append(_ text: String) {
            segments.append(.init(text: text, bold: bold, italic: italic, strike: strike, link: linkTarget))
        }

        private func addImage(_ id: String) {
            do {
                if let name = try image(id) { images.append(name) }
            } catch {
                failure = error
            }
        }

        private static func on(_ attributes: [String: String]) -> Bool {
            !["false", "0", "off", "none"].contains(attributes["w:val"]?.lowercased() ?? "true")
        }

        private func endParagraph() {
            let kind = styles.kind(style)
            if tableDepth > 0 {
                cellParagraphs.append(MarkdownWriter.inline(segments, escapingPipes: true).trimmingCharacters(in: .whitespaces))
                for name in images { cellParagraphs.append("/" + name) }
                return
            }
            if kind == .code {
                blocks.append(.code(segments.map(\.text).joined()))
                images.forEach { blocks.append(.image($0)) }
                return
            }
            var text = MarkdownWriter.inline(segments).trimmingCharacters(in: .whitespaces)
            // A line break inside a paragraph: Markdown's hard break.
            text = text.replacingOccurrences(of: "\n", with: "  \n")
            if !text.isEmpty {
                if let item = listItem(text, kind: kind) {
                    blocks.append(.item(item))
                } else {
                    switch kind {
                    case .heading(let level): blocks.append(.heading(level, text))
                    case .quote: blocks.append(.quote(text))
                    default: blocks.append(.paragraph(text))
                    }
                }
            }
            images.forEach { blocks.append(.image($0)) }
        }

        /// A list line ("- …", "1. …", "- [ ] …", indented two spaces a level), or nil.
        private func listItem(_ text: String, kind: Styles.Kind?) -> String? {
            if let list, !list.numId.isEmpty {
                let indent = String(repeating: "  ", count: list.level)
                if numbering.isBullet(numId: list.numId, level: list.level) { return indent + "- " + text }
                var levels = counters[list.numId, default: [:]]
                levels = levels.filter { $0.key <= list.level }
                let n = (levels[list.level] ?? 0) + 1
                levels[list.level] = n
                counters[list.numId] = levels
                return indent + "\(n). " + text
            }
            // Typed markers (Margin's own export, and many documents written by hand); Margin's
            // export indents each level a quarter inch (360) more, from 360.
            let depth = String(repeating: "  ", count: max(0, (indent - 360) / 360))
            for (marker, markdown) in [("☐ ", "- [ ] "), ("☑ ", "- [x] "), ("• ", "- "), ("◦ ", "- "), ("▪ ", "- ")] where text.hasPrefix(marker) {
                return depth + markdown + text.dropFirst(marker.count)
            }
            if kind == .bullet { return "- " + text }
            if let match = text.firstMatch(of: /^(\d{1,3})\. (.*)$/) { return depth + "\(match.1). \(match.2)" }
            if kind == .numbered { return "1. " + text }
            return nil
        }
    }
}

/// The few elements wanted from a small XML part, in document order.
enum SimpleXML {
    struct Element { let name: String; let attributes: [String: String] }

    static func elements(in data: Data, named names: Set<String>) -> [Element] {
        final class Collector: NSObject, XMLParserDelegate {
            let names: Set<String>
            var found: [Element] = []
            init(_ names: Set<String>) { self.names = names }
            func parser(_ parser: XMLParser, didStartElement name: String, namespaceURI: String?, qualifiedName: String?, attributes: [String: String]) {
                if names.contains(name) { found.append(Element(name: name, attributes: attributes)) }
            }
        }
        let collector = Collector(names)
        let parser = XMLParser(data: data)
        parser.delegate = collector
        parser.parse()
        return collector.found
    }
}

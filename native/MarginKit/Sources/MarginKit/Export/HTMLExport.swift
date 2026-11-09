import Foundation

/// A standalone HTML page for a document: the Tauri app's export stylesheet and the template's
/// rules (src/lib/export/html.ts), tasks as ticked boxes, content blocks resolved, images
/// inlined so the page needs nothing beside it.
public enum HTMLExport {
    public static func page(title: String, markdown: String, template: Template, embed: (String) -> EmbedContent = { _ in .missing }) -> String {
        let body = blocks(MarkdownParser.blocks(markdown), embed: embed)
        return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
            + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
            + "<title>\(escape(title))</title><style>\(css(template))</style></head><body>\(body)</body></html>"
    }

    public static func css(_ template: Template) -> String {
        [
            "body{max-width:660px;margin:64px auto;padding:0 24px;font-family:\(template.cssFont);font-size:\(format(template.sizePx))px;line-height:1.6;color:#222120}",
            "h1{font-size:2em;line-height:1.15}", "h2{font-size:1.5em;line-height:1.2}", "h3{font-size:1.2em;line-height:1.25}",
            "ul,ol{margin:0 0 6px;padding-left:1.2em}", "li{margin:0 0 4px}", "li.task-list-item{list-style:none;margin-left:-1.2em}",
            "del{color:#888}",
            "code{font-family:ui-monospace,Menlo,monospace;font-size:.88em;background:#f4f3ef;padding:1px 4px;border-radius:3px}",
            "pre code{background:none;padding:0;font-size:1em}",
            ".table-wrap{overflow-x:auto;margin:24px 0}",
            "table{border-collapse:collapse;width:100%;font-size:.85em;margin:0}",
            "th,td{text-align:left;padding:8px 10px 8px 0;border-bottom:1px solid #ddd}",
            "[align=center]{text-align:center}[align=right]{text-align:right}",
            "th{border-bottom:1.5px solid #222}",
            "blockquote{margin:0 0 18px;padding-left:18px;border-left:3px solid #ddd;color:#555}",
            "pre{background:#f4f3ef;padding:14px 16px;border-radius:6px;font-size:.8em;overflow:auto}",
            "hr{border:0;border-top:1px solid #ddd;margin:32px 0}",
            "img{max-width:100%}", "figure{margin:24px 0}", "figcaption{color:#888;font-size:.8em;text-align:center}",
            "section.embed{margin:24px 0;padding-left:18px;border-left:3px solid #eee}",
            "p.missing{color:#b00;font-style:italic}", "a{color:#b8621b}",
            "@page{size:A4;margin:22mm 20mm}", "@media print{body{margin:0 auto;max-width:none}}",
            "h1,h2,h3{break-after:avoid}", "table,figure,pre,blockquote{break-inside:avoid}",
            template.rules(scope: "body"),
        ].joined()
    }

    static func format(_ value: Double) -> String {
        value == value.rounded() ? String(Int(value)) : String(value)
    }

    public static func blocks(_ blocks: [MarkdownBlock], embed: (String) -> EmbedContent) -> String {
        // Headings carry their anchors, so `[up](#the-title)` works in the exported page.
        let titles = blocks.compactMap { block -> String? in if case .heading(_, let text) = block { text } else { nil } }
        var anchors = HeadingAnchor.slugs(titles).makeIterator()
        return blocks.map { item -> String in
            if case .heading(let level, let text) = item, let anchor = anchors.next(), !anchor.isEmpty {
                return "<h\(level) id=\"\(escape(anchor))\">\(inline(text))</h\(level)>"
            }
            return block(for: item, embed: embed)
        }.joined(separator: "\n")
    }

    static func block(for block: MarkdownBlock, embed: (String) -> EmbedContent) -> String {
        switch block {
        case .heading(let level, let text):
            return "<h\(level)>\(inline(text))</h\(level)>"
        case .paragraph(let text):
            return "<p>\(inline(text))</p>"
        case .list(let items):
            return list(items)
        case .quote(let inner):
            return "<blockquote>\(blocks(inner, embed: embed))</blockquote>"
        case .code(let language, let text):
            let cls = language.isEmpty ? "" : " class=\"language-\(escape(language))\""
            return "<pre><code\(cls)>\(escape(text))</code></pre>"
        case .table(let header, let alignments, let rows):
            return table(header: header, alignments: alignments, rows: rows)
        case .rule:
            return "<hr>"
        case .embed(let name):
            switch embed(name) {
            case .image(let data, let mime):
                return "<figure><img src=\"data:\(mime);base64,\(data.base64EncodedString())\" alt=\"\(escape(LibraryPath.split(LibraryPath.name(of: name)).stem))\"></figure>"
            case .table(let header, let rows):
                return table(header: header, alignments: [], rows: rows)
            case .document(let inner):
                return "<section class=\"embed\">\(blocks(inner, embed: { _ in .missing }))</section>"
            case .missing:
                return "<p class=\"missing\">" + escape(.kit("“\(name)” isn’t in the library")) + "</p>"
            }
        }
    }

    /// Nested lists from the items' depths; tasks as ticked or empty (disabled) boxes.
    static func list(_ items: [ListItem]) -> String {
        var html = ""
        var open: [String] = []
        for item in items {
            let tag = item.number == nil ? "ul" : "ol"
            while open.count > item.depth + 1 { html += "</li></\(open.removeLast())>" }
            if open.count == item.depth + 1 { html += "</li>" }
            while open.count < item.depth + 1 {
                let start = item.number.map { $0 != 1 ? " start=\"\($0)\"" : "" } ?? ""
                html += "<\(tag)\(start)>"
                open.append(tag)
            }
            if let checked = item.checked {
                html += "<li class=\"task-list-item\"><input type=\"checkbox\" disabled\(checked ? " checked" : "")> \(inline(item.text))"
            } else {
                html += "<li>\(inline(item.text))"
            }
        }
        while let tag = open.popLast() { html += "</li></\(tag)>" }
        return html
    }

    static func table(header: [String], alignments: [TableAlignment], rows: [[String]]) -> String {
        func align(_ i: Int) -> String {
            switch alignments.indices.contains(i) ? alignments[i] : .leading {
            case .leading: ""
            case .center: " align=\"center\""
            case .trailing: " align=\"right\""
            }
        }
        let head = header.enumerated().map { "<th\(align($0.offset))>\(inline($0.element))</th>" }.joined()
        let body = rows.map { row in "<tr>" + row.enumerated().map { "<td\(align($0.offset))>\(inline($0.element))</td>" }.joined() + "</tr>" }.joined()
        return "<div class=\"table-wrap\"><table><thead><tr>\(head)</tr></thead><tbody>\(body)</tbody></table></div>"
    }

    public static func inline(_ text: String) -> String {
        InlineMarkdown.parse(text).map(render).joined()
    }

    static func render(_ node: Inline) -> String {
        switch node {
        case .text(let s): escape(s).replacingOccurrences(of: Footnotes.lineBreak, with: "<br>")
        case .code(let s): "<code>\(escape(s))</code>"
        case .strong(let c): "<strong>\(c.map(render).joined())</strong>"
        case .emphasis(let c): "<em>\(c.map(render).joined())</em>"
        case .strikethrough(let c): "<del>\(c.map(render).joined())</del>"
        case .link(let url, let c): "<a href=\"\(escape(safeURL(url)))\">\(c.map(render).joined())</a>"
        case .image(let alt, let src): "<img src=\"\(escape(safeURL(src)))\" alt=\"\(escape(alt))\">"
        }
    }

    /// No script links in an exported page: only web, mail and phone links and addresses within
    /// the page or beside it. Browsers ignore spaces, tabs, line breaks and control characters in
    /// a scheme, so they are ignored here too before deciding.
    static let safeSchemes: Set<String> = ["http", "https", "mailto", "tel", "margin"]

    static func safeURL(_ url: String) -> String {
        let bare = String(String.UnicodeScalarView(url.unicodeScalars.filter { !CharacterSet.whitespacesAndNewlines.contains($0) && !CharacterSet.controlCharacters.contains($0) }))
        guard let colon = bare.firstIndex(of: ":") else { return url }
        let scheme = bare[..<colon]
        // A colon after a slash, ? or # is part of a relative address, not a scheme.
        if scheme.contains(where: { "/?#".contains($0) }) { return url }
        return safeSchemes.contains(scheme.lowercased()) ? url : "#"
    }

    public static func escape(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;").replacingOccurrences(of: "\"", with: "&quot;")
    }
}

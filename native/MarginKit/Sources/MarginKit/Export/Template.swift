import Foundation

/// The type and layout of the preview and of every export (the Tauri app's templates,
/// src/lib/export/templates.ts). Sans, Serif and Mono set the typeface and size; Book, Report
/// and Docs add layout rules.
public enum Template: String, CaseIterable, Identifiable, Sendable {
    case modern, classic, manuscript, book, report, docs

    public var id: String { rawValue }

    public var title: String {
        switch self {
        case .modern: .kit("Modern (Sans)")
        case .classic: .kit("Classic (Serif)")
        case .manuscript: .kit("Manuscript (Mono)")
        case .book: .kit("Book (Serif)")
        case .report: .kit("Report (Sans)")
        case .docs: .kit("Docs (Plain)")
        }
    }

    /// PostScript names of the bundled faces (nil: the system's own sans, San Francisco).
    public struct Faces: Sendable, Equatable {
        public let regular: String?
        public let bold: String?
        public let italic: String?
    }

    public var body: Faces {
        switch self {
        case .modern, .docs: Faces(regular: nil, bold: nil, italic: nil)
        case .classic: Faces(regular: "SourceSerif4Roman-Regular", bold: "SourceSerif4Roman-SemiBold", italic: "SourceSerif4-Italic")
        case .manuscript: Faces(regular: "IBMPlexMono-Regular", bold: "IBMPlexMono-SemiBold", italic: "IBMPlexMono-Italic")
        case .book: Faces(regular: "IBMPlexSerif-Regular", bold: "IBMPlexSerif-SemiBold", italic: "IBMPlexSerif-Italic")
        case .report: Faces(regular: "IBMPlexSans-Regular", bold: "IBMPlexSans-SemiBold", italic: "IBMPlexSans-Italic")
        }
    }

    /// Headings: Report sets them in Plex Serif; the others in the body face, bold.
    public var heading: Faces {
        self == .report ? Template.book.body : body
    }

    /// The body size in CSS pixels (as the HTML export and preview use them).
    public var sizePx: Double {
        switch self {
        case .modern: 17
        case .classic: 19
        case .manuscript: 15.5
        case .book: 18
        case .report, .docs: 16
        }
    }

    /// The same size in points, for print and PDF (96 px to the inch, 72 pt).
    public var sizePt: Double { sizePx * 0.75 }

    /// Word has no bundled fonts: one found on most Macs and PCs.
    public var docxFont: String {
        switch self {
        case .modern: "Helvetica Neue"
        case .classic, .book: "Georgia"
        case .manuscript: "Courier New"
        case .report, .docs: "Arial"
        }
    }

    public var docxHeadingFont: String {
        switch self {
        case .report: "Georgia"
        default: docxFont
        }
    }

    /// Book: justified paragraphs with a first-line indent and no space between them,
    /// centred headings, and ⁂ for a break.
    public var isBook: Bool { self == .book }

    /// The CSS font stack (HTML export).
    public var cssFont: String {
        let sans = "-apple-system, 'Helvetica Neue', Helvetica, Arial, sans-serif"
        switch self {
        case .modern, .docs: return sans
        case .classic: return "'Source Serif 4', Georgia, serif"
        case .manuscript: return "'IBM Plex Mono', ui-monospace, monospace"
        case .book: return "'IBM Plex Serif', Georgia, serif"
        case .report: return "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif"
        }
    }

    /// The template's own layout rules, scoped to `scope` (the Tauri app's templateRules).
    public func rules(scope: String) -> String {
        let rules: [String]
        switch self {
        case .book:
            rules = ["& p{margin:0;text-align:justify;hyphens:auto;-webkit-hyphens:auto;text-indent:1.5em}",
                     "& h1+p,& h2+p,& h3+p,& h4+p,& hr+p,& blockquote+p,& ul+p,& ol+p,& pre+p,& table+p,& .table-wrap+p,& figure+p,& p:first-child{text-indent:0}",
                     "& p+h1,& p+h2,& p+h3{margin-top:1.6em}",
                     "& h1,& h2,& h3{text-align:center;font-weight:600}",
                     "& h1{font-size:2.1em;margin-bottom:1em}",
                     "& h2{font-variant:small-caps;letter-spacing:.04em;font-size:1.3em}",
                     "& hr{border:0;margin:1.4em 0;text-align:center}",
                     "& hr::after{content:'⁂';color:#777}"]
        case .report:
            rules = ["& h1{padding-bottom:.3em;border-bottom:2px solid currentColor}",
                     "& h1,& h2,& h3{font-family:'IBM Plex Serif',Georgia,serif;font-weight:600}",
                     "& h2{margin-top:1.8em}",
                     "& th{text-transform:uppercase;letter-spacing:.05em;font-size:.8em}",
                     "& blockquote{border-left:3px solid currentColor;font-style:italic}"]
        case .docs:
            rules = ["& h1,& h2{padding-bottom:.3em;border-bottom:1px solid #d8d8d8}",
                     "& h1{font-size:1.9em}", "& h2{font-size:1.4em}", "& p,& ul,& ol{line-height:1.55}",
                     "& code{font-size:.85em}", "& blockquote{border-left:4px solid #d8d8d8;color:#5c5c5c}",
                     "& table{font-size:.9em}", "& th,& td{border:1px solid #d8d8d8;padding:6px 12px}"]
        default:
            rules = []
        }
        return rules.map { $0.replacingOccurrences(of: "&", with: scope) }.joined()
    }
}

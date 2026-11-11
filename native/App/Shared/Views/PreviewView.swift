import MarginKit
import SwiftUI

/// The document typeset, natively: headings, paragraphs, lists (tasks can be ticked), quotes,
/// code, tables, rules and content blocks (an image, a CSV table or another document named
/// on its own line). Content, not glass: an opaque page.
struct PreviewView: View {
    let text: String
    var template: Template = .modern
    let folderURL: URL
    let libraryURL: URL
    var maxWidth: CGFloat = 680
    /// Split Preview: the editor's top line, which the preview follows (one way, as in the Tauri app).
    var followLine: Int?
    var onToggleTask: (Int) -> Void = { _ in }
    @Environment(\.openURL) private var openOutside
    @State private var memo = ParsedMemo()

    var body: some View {
        // Parsed once per text: following the editor re-renders this view line by line.
        let parsed = memo.parsed(text)
        ScrollViewReader { proxy in
            ScrollView {
                BlocksView(blocks: parsed.blocks, folderURL: folderURL, libraryURL: libraryURL, anchors: Self.anchors(parsed.blocks),
                           mathStarts: MathNumbering.starts(parsed.blocks), onToggleTask: onToggleTask)
                    .environment(\.previewTemplate, template)
                    .frame(maxWidth: maxWidth, alignment: .leading)
                    .padding(.horizontal, 28)
                    .padding(.vertical, 32)
                    .frame(maxWidth: .infinity)
            }
            // A link to a heading of this document ("#the-title") scrolls to it; others go on.
            .environment(\.openURL, OpenURLAction { url in
                if url.scheme == nil, url.path.isEmpty, let anchor = url.fragment.flatMap({ HeadingAnchor.fragment("#" + $0) }) {
                    withAnimation { proxy.scrollTo(PreviewID.anchor(anchor), anchor: .top) }
                } else {
                    openOutside(url)
                }
                return .handled
            })
            .onChange(of: followLine, initial: true) { _, line in
                guard let line, let index = MarkdownParser.blockIndex(atLine: line, starts: parsed.lines) else { return }
                proxy.scrollTo(PreviewID.block(index), anchor: .top)
            }
        }
        .accessibilityIdentifier("preview")
        .textSelection(.enabled)
    }

    /// Each heading's anchor, by its place among the blocks.
    static func anchors(_ blocks: [MarkdownBlock]) -> [Int: String] {
        let headings = blocks.enumerated().compactMap { index, block -> (Int, String)? in
            if case .heading(_, let text) = block { (index, text) } else { nil }
        }
        return Dictionary(uniqueKeysWithValues: zip(headings.map(\.0), HeadingAnchor.slugs(headings.map(\.1))))
    }
}

/// The blocks of the last text parsed (not observed: reading it changes nothing on screen).
final class ParsedMemo {
    private var text: String?
    private var value: (blocks: [MarkdownBlock], lines: [Int]) = ([], [])

    func parsed(_ text: String) -> (blocks: [MarkdownBlock], lines: [Int]) {
        if text != self.text {
            value = MarkdownParser.blocksWithLines(text)
            self.text = text
        }
        return value
    }
}

/// What the preview can scroll to: a block (by its place), a heading (by its anchor).
enum PreviewID {
    static func block(_ index: Int) -> String { "block-\(index)" }
    static func anchor(_ slug: String) -> String { "anchor-\(slug)" }
}

/// The preview's typefaces: the template's (MarginKit's Template — the same as every export).
enum PreviewFont {
    static func face(_ name: String?, size: CGFloat, relativeTo style: Font.TextStyle, bold: Bool = false) -> Font {
        if let name { return .custom(name, size: size, relativeTo: style) }
        return .system(size: size, weight: bold ? .semibold : .regular)
    }
    static func body(_ template: Template, scale: CGFloat = 1) -> Font {
        face(template.body.regular, size: CGFloat(template.sizePx) * scale, relativeTo: .body)
    }
    static func heading(_ level: Int, _ template: Template) -> Font {
        let scales: [CGFloat] = template.isBook ? [2.1, 1.3, 1.15, 1.05, 1, 1] : [1.9, 1.5, 1.25, 1.1, 1, 0.95]
        let size = CGFloat(template.sizePx) * scales[min(max(level, 1), 6) - 1]
        return face(template.heading.bold, size: size, relativeTo: level == 1 ? .largeTitle : level == 2 ? .title : .title3, bold: true)
    }
    static func code(_ size: CGFloat = 15) -> Font { .custom("IBMPlexMono-Regular", size: size, relativeTo: .callout) }
}

extension EnvironmentValues {
    @Entry var previewTemplate: Template = .modern
}

struct BlocksView: View {
    @Environment(\.previewTemplate) private var template
    let blocks: [MarkdownBlock]
    let folderURL: URL
    let libraryURL: URL
    var depth = 0
    /// Top level only: the headings' anchors, by block.
    var anchors: [Int: String] = [:]
    /// Top level only: the first equation number of each numbered formula, by block.
    var mathStarts: [Int: Int] = [:]
    var onToggleTask: (Int) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            ForEach(Array(blocks.enumerated()), id: \.offset) { index, block in
                if depth == 0 {
                    view(for: block, at: index, after: index > 0 ? blocks[index - 1] : nil)
                        .id(anchors[index].map(PreviewID.anchor) ?? PreviewID.block(index))
                        .background { if anchors[index] != nil { Color.clear.id(PreviewID.block(index)) } }
                } else {
                    view(for: block, at: index, after: index > 0 ? blocks[index - 1] : nil)
                }
            }
        }
    }

    @ViewBuilder
    func view(for block: MarkdownBlock, at index: Int, after previous: MarkdownBlock?) -> some View {
        switch block {
        case .heading(let level, let text):
            Text(Inline.render(text))
                .font(PreviewFont.heading(level, template))
                .multilineTextAlignment(template.isBook && level <= 3 ? .center : .leading)
                .frame(maxWidth: .infinity, alignment: template.isBook && level <= 3 ? .center : .leading)
                .padding(.top, level <= 2 ? 10 : 4)
                .accessibilityAddTraits(.isHeader)
        case .paragraph(let text):
            // Book: no space between paragraphs, and a first-line indent after the first.
            let indent = template.isBook && previous.map { if case .paragraph = $0 { true } else { false } } == true
            Text(Inline.render((indent ? "\u{2003}\u{2002}" : "") + text, codeSize: CGFloat(template.sizePx) * 0.88)).font(PreviewFont.body(template)).lineSpacing(5)
                .padding(.top, template.isBook && indent ? -12 : 0)
        case .list(let items):
            ListBlock(items: items, onToggleTask: onToggleTask)
        case .quote(let inner):
            HStack(alignment: .top, spacing: 14) {
                RoundedRectangle(cornerRadius: 2).fill(Color.marginAccent.opacity(0.6)).frame(width: 3)
                BlocksView(blocks: inner, folderURL: folderURL, libraryURL: libraryURL, depth: depth + 1, onToggleTask: { _ in })
                    .foregroundStyle(.secondary)
            }
            .fixedSize(horizontal: false, vertical: true)
        case .code("math", let tex):
            // Display maths, typeset; TeX the parser doesn't know is shown as written.
            if let formula = TeX.parse(tex) {
                ScrollView(.horizontal, showsIndicators: false) {
                    MathView(node: formula, tex: tex, size: CGFloat(template.sizePx) * 1.15, first: mathStarts[index]).padding(.vertical, 6)
                }
                .frame(maxWidth: .infinity)
                .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
            } else {
                Text(tex).font(PreviewFont.code()).foregroundStyle(.secondary).frame(maxWidth: .infinity)
                    .accessibilityIdentifier("math-source")
            }
        case .code(_, let text):
            ScrollView(.horizontal, showsIndicators: false) {
                Text(text).font(PreviewFont.code()).padding(14)
            }
            .background(.quaternary.opacity(0.35), in: .rect(cornerRadius: 12))
        case .table(let header, let alignments, let rows):
            TableBlock(header: header, alignments: alignments, rows: rows)
        case .rule:
            if template.isBook {
                Text("⁂").foregroundStyle(.secondary).frame(maxWidth: .infinity)
            } else {
                Divider().padding(.vertical, 6)
            }
        case .embed(let name):
            EmbedBlock(name: name, folderURL: folderURL, libraryURL: libraryURL, depth: depth)
        }
    }
}

/// Inline Markdown (bold, italic, code, links, strikethrough) as SwiftUI renders it.
enum Inline {
    /// `codeSize`: the size for `code` spans, set in the editor's mono face on a faint ground
    /// (the Markdown parser marks them, but a Text's own font would otherwise win).
    static func render(_ text: String, codeSize: CGFloat = 15) -> AttributedString {
        let options = AttributedString.MarkdownParsingOptions(interpretedSyntax: .inlineOnlyPreservingWhitespace)
        // [[Wiki links]] show their name and open their document (the editor screen's openURL).
        let plain = text.replacing(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/) { match in
            let shown = String(match.output.2 ?? match.output.1)
            guard let url = WikilinkURL.make(String(match.output.1)) else { return shown }
            return "[\(shown.replacingOccurrences(of: "]", with: "\\]"))](<\(url.absoluteString)>)"
        }
        var rendered = (try? AttributedString(markdown: plain, options: options)) ?? AttributedString(plain)
        for run in rendered.runs where run.inlinePresentationIntent?.contains(.code) == true {
            rendered[run.range].font = PreviewFont.code(codeSize)
            rendered[run.range].backgroundColor = Color.secondary.opacity(0.14)
        }
        return rendered
    }
}

struct ListBlock: View {
    @Environment(\.previewTemplate) private var template
    let items: [ListItem]
    var onToggleTask: (Int) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    marker(item)
                    Text(Inline.render(item.text, codeSize: CGFloat(template.sizePx) * 0.88))
                        .font(PreviewFont.body(template))
                        .strikethrough(item.checked == true, color: .secondary)
                        .foregroundStyle(item.checked == true ? .secondary : .primary)
                }
                .padding(.leading, CGFloat(item.depth) * 22)
            }
        }
    }

    @ViewBuilder
    func marker(_ item: ListItem) -> some View {
        if let checked = item.checked {
            Button { onToggleTask(item.line) } label: {
                Image(systemName: checked ? "checkmark.square.fill" : "square")
                    .foregroundStyle(checked ? Color.marginAccent : .secondary)
                    .imageScale(.large)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(checked ? "Done: \(item.text)" : "To do: \(item.text)")
        } else if let number = item.number {
            Text("\(number).").font(PreviewFont.body(template)).foregroundStyle(.secondary).monospacedDigit()
        } else {
            Text("•").font(PreviewFont.body(template)).foregroundStyle(.secondary)
        }
    }
}

struct TableBlock: View {
    @Environment(\.previewTemplate) private var template
    let header: [String]
    let alignments: [TableAlignment]
    let rows: [[String]]

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            Grid(alignment: .leading, horizontalSpacing: 18, verticalSpacing: 8) {
                GridRow {
                    ForEach(Array(header.enumerated()), id: \.offset) { i, cell in
                        Text(Inline.render(cell, codeSize: CGFloat(template.sizePx) * 0.78)).font(PreviewFont.body(template, scale: 0.88)).bold()
                            .gridColumnAlignment(alignment(i))
                    }
                }
                Divider().gridCellUnsizedAxes(.horizontal)
                ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                    GridRow {
                        ForEach(Array(row.enumerated()), id: \.offset) { _, cell in
                            Text(Inline.render(cell, codeSize: CGFloat(template.sizePx) * 0.78)).font(PreviewFont.body(template, scale: 0.88))
                        }
                    }
                }
            }
            .padding(.vertical, 4)
        }
    }

    func alignment(_ column: Int) -> HorizontalAlignment {
        switch alignments.indices.contains(column) ? alignments[column] : .leading {
        case .leading: .leading
        case .center: .center
        case .trailing: .trailing
        }
    }
}

/// A content block: "/margin.png", "/Elements.csv" or "/Earth.md", found next to the document,
/// else anywhere in the library by name.
struct EmbedBlock: View {
    let name: String
    let folderURL: URL
    let libraryURL: URL
    let depth: Int

    var body: some View {
        if let url = locate() {
            content(url)
        } else {
            Label("“\(name)” isn’t in the library", systemImage: "questionmark.square.dashed")
                .font(PreviewFont.body(.modern, scale: 0.88)).foregroundStyle(.secondary)
        }
    }

    @ViewBuilder
    func content(_ url: URL) -> some View {
        switch url.pathExtension.lowercased() {
        case "png", "jpg", "jpeg", "gif", "heic", "webp":
            if let image = PlatformImage(contentsOfFile: url.path) {
                // Never larger than the picture itself.
                Image(platformImage: image).resizable().scaledToFit()
                    .frame(maxWidth: image.size.width, maxHeight: 480)
                    .clipShape(.rect(cornerRadius: 10))
                    .accessibilityLabel(LibraryPath.title(of: name))
            }
        case "csv":
            let lines = CSV.rows((try? String(contentsOf: url, encoding: .utf8)) ?? "")
            if let header = lines.first {
                TableBlock(header: header, alignments: [], rows: Array(lines.dropFirst()))
            }
        default:
            if depth < 2, let text = try? String(contentsOf: url, encoding: .utf8) {
                BlocksView(blocks: MarkdownParser.blocks(text), folderURL: url.deletingLastPathComponent(), libraryURL: libraryURL, depth: depth + 1, onToggleTask: { _ in })
                    .padding(16)
                    .background(.quaternary.opacity(0.25), in: .rect(cornerRadius: 14))
            }
        }
    }

    /// MarginKit's rule, the exports' own: beside the document, at the library's top, else by
    /// name anywhere in the library — never outside it.
    func locate() -> URL? {
        let library = Library(root: libraryURL)
        let folder = folderURL.standardizedFileURL.path
        let root = library.root.path
        guard folder == root || folder.hasPrefix(root + "/") else { return nil }
        let rel = String(folder.dropFirst(root.count)).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        return library.locateEmbed(name, from: LibraryPath.join(rel, "document"))
    }
}

#if os(macOS)
typealias PlatformImage = NSImage
extension Image {
    init(platformImage: NSImage) { self.init(nsImage: platformImage) }
}
#else
typealias PlatformImage = UIImage
extension Image {
    init(platformImage: UIImage) { self.init(uiImage: platformImage) }
}
#endif

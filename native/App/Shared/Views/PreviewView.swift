import MarginKit
import SwiftUI

/// The document typeset, natively: headings, paragraphs, lists (tasks can be ticked), quotes,
/// code, tables, rules and content blocks (an image, a CSV table or another document named
/// on its own line). Content, not glass: an opaque page.
struct PreviewView: View {
    let text: String
    let folderURL: URL
    let libraryURL: URL
    var maxWidth: CGFloat = 680
    var onToggleTask: (Int) -> Void = { _ in }

    var body: some View {
        ScrollView {
            BlocksView(blocks: MarkdownParser.blocks(text), folderURL: folderURL, libraryURL: libraryURL, onToggleTask: onToggleTask)
                .frame(maxWidth: maxWidth, alignment: .leading)
                .padding(.horizontal, 28)
                .padding(.vertical, 32)
                .frame(maxWidth: .infinity)
        }
        .accessibilityIdentifier("preview")
        .textSelection(.enabled)
    }
}

/// The preview's typefaces: IBM Plex Sans for prose, Plex Mono for code (the Tauri app's
/// default template).
enum PreviewFont {
    static func body(_ size: CGFloat = 17) -> Font { .custom("IBMPlexSans-Regular", size: size, relativeTo: .body) }
    static func heading(_ level: Int) -> Font {
        let sizes: [CGFloat] = [32, 25, 21, 18, 17, 16]
        let size = sizes[min(max(level, 1), 6) - 1]
        return .custom("IBMPlexSans-SemiBold", size: size, relativeTo: level == 1 ? .largeTitle : level == 2 ? .title : .title3)
    }
    static func code(_ size: CGFloat = 15) -> Font { .custom("IBMPlexMono-Regular", size: size, relativeTo: .callout) }
}

struct BlocksView: View {
    let blocks: [MarkdownBlock]
    let folderURL: URL
    let libraryURL: URL
    var depth = 0
    var onToggleTask: (Int) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            ForEach(Array(blocks.enumerated()), id: \.offset) { _, block in
                view(for: block)
            }
        }
    }

    @ViewBuilder
    func view(for block: MarkdownBlock) -> some View {
        switch block {
        case .heading(let level, let text):
            Text(Inline.render(text))
                .font(PreviewFont.heading(level))
                .padding(.top, level <= 2 ? 10 : 4)
                .accessibilityAddTraits(.isHeader)
        case .paragraph(let text):
            Text(Inline.render(text)).font(PreviewFont.body()).lineSpacing(5)
        case .list(let items):
            ListBlock(items: items, onToggleTask: onToggleTask)
        case .quote(let inner):
            HStack(alignment: .top, spacing: 14) {
                RoundedRectangle(cornerRadius: 2).fill(Color.marginAccent.opacity(0.6)).frame(width: 3)
                BlocksView(blocks: inner, folderURL: folderURL, libraryURL: libraryURL, depth: depth + 1, onToggleTask: { _ in })
                    .foregroundStyle(.secondary)
            }
            .fixedSize(horizontal: false, vertical: true)
        case .code(_, let text):
            ScrollView(.horizontal, showsIndicators: false) {
                Text(text).font(PreviewFont.code()).padding(14)
            }
            .background(.quaternary.opacity(0.35), in: .rect(cornerRadius: 12))
        case .table(let header, let alignments, let rows):
            TableBlock(header: header, alignments: alignments, rows: rows)
        case .rule:
            Divider().padding(.vertical, 6)
        case .embed(let name):
            EmbedBlock(name: name, folderURL: folderURL, libraryURL: libraryURL, depth: depth)
        }
    }
}

/// Inline Markdown (bold, italic, code, links, strikethrough) as SwiftUI renders it.
enum Inline {
    static func render(_ text: String) -> AttributedString {
        let options = AttributedString.MarkdownParsingOptions(interpretedSyntax: .inlineOnlyPreservingWhitespace)
        // [[Wiki links]] read as their name.
        let plain = text.replacing(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/) { String($0.output.2 ?? $0.output.1) }
        return (try? AttributedString(markdown: plain, options: options)) ?? AttributedString(plain)
    }
}

struct ListBlock: View {
    let items: [ListItem]
    var onToggleTask: (Int) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    marker(item)
                    Text(Inline.render(item.text))
                        .font(PreviewFont.body())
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
            Text("\(number).").font(PreviewFont.body()).foregroundStyle(.secondary).monospacedDigit()
        } else {
            Text("•").font(PreviewFont.body()).foregroundStyle(.secondary)
        }
    }
}

struct TableBlock: View {
    let header: [String]
    let alignments: [TableAlignment]
    let rows: [[String]]

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            Grid(alignment: .leading, horizontalSpacing: 18, verticalSpacing: 8) {
                GridRow {
                    ForEach(Array(header.enumerated()), id: \.offset) { i, cell in
                        Text(Inline.render(cell)).font(.custom("IBMPlexSans-SemiBold", size: 15, relativeTo: .callout))
                            .gridColumnAlignment(alignment(i))
                    }
                }
                Divider().gridCellUnsizedAxes(.horizontal)
                ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                    GridRow {
                        ForEach(Array(row.enumerated()), id: \.offset) { _, cell in
                            Text(Inline.render(cell)).font(PreviewFont.body(15))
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
                .font(PreviewFont.body(15)).foregroundStyle(.secondary)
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
            let lines = ((try? String(contentsOf: url, encoding: .utf8)) ?? "").split(separator: "\n").map { $0.split(separator: ",", omittingEmptySubsequences: false).map(String.init) }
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

    func locate() -> URL? {
        let fm = FileManager.default
        let candidates = [folderURL.appendingPathComponent(name), libraryURL.appendingPathComponent(name)]
        if let hit = candidates.first(where: { fm.fileExists(atPath: $0.path) }) { return hit }
        let wanted = (name as NSString).lastPathComponent
        let walk = fm.enumerator(at: libraryURL, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles])
        while let url = walk?.nextObject() as? URL {
            if url.lastPathComponent == wanted { return url }
        }
        return nil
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

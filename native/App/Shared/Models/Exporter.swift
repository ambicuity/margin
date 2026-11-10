import MarginKit
import SwiftUI
import UniformTypeIdentifiers

extension SettingsKey {
    static let template = "template"
    static let pdfTitlePage = "pdfTitlePage"
    static let pdfHeader = "pdfHeader"
    static let pdfPageNumbers = "pdfPageNumbers"
}

/// The formats a document can leave Margin in.
enum ExportFormat: String, CaseIterable, Identifiable {
    case pdf, word, html, markdown
    var id: String { rawValue }

    var title: LocalizedStringKey {
        switch self {
        case .pdf: "PDF"
        case .word: "Word"
        case .html: "HTML"
        case .markdown: "Markdown"
        }
    }

    var symbol: String {
        switch self {
        case .pdf: "doc.richtext"
        case .word: "doc.text"
        case .html: "globe"
        case .markdown: "number"
        }
    }

    var type: UTType {
        switch self {
        case .pdf: .pdf
        case .word: UTType("org.openxmlformats.wordprocessingml.document") ?? .data
        case .html: .html
        case .markdown: UTType("net.daringfireball.markdown") ?? .plainText
        }
    }

    var fileExtension: String {
        switch self {
        case .pdf: "pdf"
        case .word: "docx"
        case .html: "html"
        case .markdown: "md"
        }
    }
}

/// An exported file, for the system's Save dialog (fileExporter).
struct ExportFile: FileDocument {
    static var readableContentTypes: [UTType] { [.data] }
    let data: Data

    init(data: Data) { self.data = data }
    init(configuration: ReadConfiguration) throws { data = configuration.file.regularFileContents ?? Data() }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }
}

/// Builds a document's exports with MarginKit, in the template and PDF options from Settings.
enum Exporter {
    /// The PDF, as work that can run off the main actor (the settings are read here, now).
    static func pdfJob(title: String, text: String, id: String, library: Library) -> @Sendable () -> Data {
        let defaults = UserDefaults.standard
        let template = Template(rawValue: defaults.string(forKey: SettingsKey.template) ?? "") ?? .modern
        let options = PDFOptions(titlePage: defaults.bool(forKey: SettingsKey.pdfTitlePage), header: defaults.bool(forKey: SettingsKey.pdfHeader),
                                 pageNumbers: defaults.bool(forKey: SettingsKey.pdfPageNumbers))
        // Formulas are typeset here, on the main actor; the pages are set wherever the job runs.
        let math = MathPictures(images: MathImage.all(in: text, size: CGFloat(template.sizePt) * 1.15))
        let scale = MathImage.scale
        return {
            PDFExport.make(title: title, markdown: text, template: template, options: options, math: math.images, mathScale: scale) {
                library.embed($0, from: id)
            }
        }
    }

    static func data(_ format: ExportFormat, title: String, text: String, id: String, library: Library) -> Data {
        let defaults = UserDefaults.standard
        let template = Template(rawValue: defaults.string(forKey: SettingsKey.template) ?? "") ?? .modern
        let embed: (String) -> EmbedContent = { library.embed($0, from: id) }
        switch format {
        case .pdf:
            let options = PDFOptions(titlePage: defaults.bool(forKey: SettingsKey.pdfTitlePage), header: defaults.bool(forKey: SettingsKey.pdfHeader),
                                     pageNumbers: defaults.bool(forKey: SettingsKey.pdfPageNumbers))
            return PDFExport.make(title: title, markdown: text, template: template, options: options,
                                  math: MathImage.all(in: text, size: CGFloat(template.sizePt) * 1.15), mathScale: MathImage.scale, embed: embed)
        case .word:
            return DocxExport.make(title: title, markdown: text, template: template, embed: embed)
        case .html:
            return Data(HTMLExport.page(title: title, markdown: text, template: template, embed: embed).utf8)
        case .markdown:
            return Data(text.utf8)
        }
    }
}

/// Pictures handed to work off the main actor (a CGImage is immutable once made).
struct MathPictures: @unchecked Sendable {
    let images: [String: CGImage]
}

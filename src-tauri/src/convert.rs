//! Old and other office formats for File ▸ Import: legacy Word (.doc), RTF and
//! OpenDocument (.odt) are converted to HTML by macOS's built-in `textutil`,
//! offline; the frontend turns that HTML into Markdown
//! (src/lib/import/htmlToMarkdown.ts). Modern .docx goes through mammoth in the
//! frontend instead, which keeps headings, tables and images better.

use crate::i18n::{tr, trf};
use std::process::Command;

/// Formats imported this way, each with its file signature. `textutil` reads
/// anything as plain text, so a damaged file must be caught before it runs.
const FORMATS: &[(&str, &[u8])] = &[
    ("doc", &[0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]), // OLE2 compound file
    ("rtf", b"{\\rtf"),
    ("odt", b"PK\x03\x04"), // zip
];
const TEXTUTIL: &str = "/usr/bin/textutil";

#[tauri::command]
pub fn office_to_html(bytes: Vec<u8>, extension: String) -> Result<String, String> {
    let ext = extension.to_ascii_lowercase();
    let Some((_, signature)) = FORMATS.iter().find(|(name, _)| *name == ext) else {
        return Err(trf("Margin can’t convert .{ext} files", &[("ext", &ext)]));
    };
    if !bytes.starts_with(signature) {
        return Err(trf("This file isn’t a valid .{ext} document, or it is damaged", &[("ext", &ext)]));
    }
    let dir = tempfile::Builder::new()
        .prefix("margin-import")
        .tempdir()
        .map_err(|e| trf("Can’t prepare the import: {error}", &[("error", &e.to_string())]))?;
    let input = dir.path().join(format!("document.{ext}"));
    std::fs::write(&input, &bytes).map_err(|e| trf("Can’t prepare the import: {error}", &[("error", &e.to_string())]))?;
    let output = Command::new(TEXTUTIL)
        .args(["-convert", "html", "-stdout"])
        .arg(&input)
        .output()
        .map_err(|e| trf("Can’t run the converter: {error}", &[("error", &e.to_string())]))?;
    if !output.status.success() {
        let reason = String::from_utf8_lossy(&output.stderr);
        return Err(trf("This file couldn’t be read as .{ext}: {reason}", &[("ext", &ext), ("reason", reason.trim())]));
    }
    String::from_utf8(output.stdout).map_err(|_| tr("The converted document isn’t valid text"))
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;

    /// A real .doc, made by textutil itself from HTML.
    fn sample_doc() -> Vec<u8> {
        let dir = tempfile::tempdir().unwrap();
        let html = dir.path().join("in.html");
        std::fs::write(&html, "<h1>Old report</h1><p>Some <b>bold</b> words.</p>").unwrap();
        let doc = dir.path().join("out.doc");
        let status = Command::new(TEXTUTIL).args(["-convert", "doc", "-output"]).arg(&doc).arg(&html).status().unwrap();
        assert!(status.success());
        std::fs::read(doc).unwrap()
    }

    #[test]
    fn converts_a_legacy_word_document_to_html() {
        let html = office_to_html(sample_doc(), "DOC".into()).unwrap();
        assert!(html.contains("Old report"), "{html}");
        assert!(html.contains("bold"), "{html}");
    }

    #[test]
    fn refuses_formats_outside_the_allowlist() {
        assert!(office_to_html(b"#!/bin/sh".to_vec(), "sh".into()).unwrap_err().contains(".sh"));
    }

    #[test]
    fn reports_a_damaged_file() {
        assert!(office_to_html(b"not really a doc".to_vec(), "doc".into()).unwrap_err().contains("damaged"));
    }

    #[test]
    fn converts_rtf() {
        let html = office_to_html(br"{\rtf1\ansi Plain \b bold\b0  text.}".to_vec(), "rtf".into()).unwrap();
        assert!(html.contains("bold"), "{html}");
    }
}

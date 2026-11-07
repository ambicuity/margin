//! Old and other office formats for File ▸ Import: legacy Word (.doc), RTF and
//! OpenDocument (.odt) are converted to HTML by macOS's built-in `textutil`,
//! offline; the frontend turns that HTML into Markdown
//! (src/lib/import/htmlToMarkdown.ts). Modern .docx goes through mammoth in the
//! frontend instead, which keeps headings, tables and images better.

use crate::i18n::{tr, trf};
use std::process::{Child, Command, ExitStatus, Stdio};
use std::time::{Duration, Instant};

/// Formats imported this way, each with its file signature. `textutil` reads
/// anything as plain text, so a damaged file must be caught before it runs.
const FORMATS: &[(&str, &[u8])] = &[
    ("doc", &[0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]), // OLE2 compound file
    ("rtf", b"{\\rtf"),
    ("odt", b"PK\x03\x04"), // zip
];
const TEXTUTIL: &str = "/usr/bin/textutil";

/// A converter that runs longer than this is stopped (a huge or hostile file).
const CONVERT_TIMEOUT: Duration = Duration::from_secs(60);
const POLL: Duration = Duration::from_millis(50);

/// Runs off the main thread, so a slow conversion never freezes the window.
#[tauri::command]
pub async fn office_to_html(bytes: Vec<u8>, extension: String) -> Result<String, String> {
    crate::lock::refuse_if_locked()?;
    tauri::async_runtime::spawn_blocking(move || convert(&bytes, &extension, CONVERT_TIMEOUT))
        .await
        .map_err(|e| trf("Can’t run the converter: {error}", &[("error", &e.to_string())]))?
}

fn convert(bytes: &[u8], extension: &str, timeout: Duration) -> Result<String, String> {
    let ext = extension.to_ascii_lowercase();
    let Some((_, signature)) = FORMATS.iter().find(|(name, _)| *name == ext) else {
        return Err(trf("Margin can’t convert .{ext} files", &[("ext", &ext)]));
    };
    if !bytes.starts_with(signature) {
        return Err(trf("This file isn’t a valid .{ext} document, or it is damaged", &[("ext", &ext)]));
    }
    let prepare = |e: std::io::Error| trf("Can’t prepare the import: {error}", &[("error", &e.to_string())]);
    let dir = tempfile::Builder::new().prefix("margin-import").tempdir().map_err(prepare)?;
    let input = dir.path().join(format!("document.{ext}"));
    let output = dir.path().join("document.html");
    std::fs::write(&input, bytes).map_err(prepare)?;
    // Output and errors go to files: a full pipe can't stall the converter while we wait.
    let errors_path = dir.path().join("errors.txt");
    let errors = std::fs::File::create(&errors_path).map_err(prepare)?;
    let mut child = Command::new(TEXTUTIL)
        .args(["-convert", "html", "-output"])
        .arg(&output)
        .arg(&input)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(errors)
        .spawn()
        .map_err(|e| trf("Can’t run the converter: {error}", &[("error", &e.to_string())]))?;
    let status = wait_with_timeout(&mut child, timeout)?;
    if !status.success() {
        let reason = std::fs::read_to_string(&errors_path).unwrap_or_default();
        return Err(trf("This file couldn’t be read as .{ext}: {reason}", &[("ext", &ext), ("reason", reason.trim())]));
    }
    let html = std::fs::read(&output).map_err(prepare)?;
    String::from_utf8(html).map_err(|_| tr("The converted document isn’t valid text"))
}

fn wait_with_timeout(child: &mut Child, timeout: Duration) -> Result<ExitStatus, String> {
    let started = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) => return Ok(status),
            Ok(None) if started.elapsed() < timeout => std::thread::sleep(POLL),
            Ok(None) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(tr("The document took too long to convert"));
            }
            Err(e) => return Err(trf("Can’t run the converter: {error}", &[("error", &e.to_string())])),
        }
    }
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
        let html = convert(&sample_doc(), "DOC", CONVERT_TIMEOUT).unwrap();
        assert!(html.contains("Old report"), "{html}");
        assert!(html.contains("bold"), "{html}");
    }

    #[test]
    fn refuses_formats_outside_the_allowlist() {
        assert!(convert(b"#!/bin/sh", "sh", CONVERT_TIMEOUT).unwrap_err().contains(".sh"));
    }

    #[test]
    fn reports_a_damaged_file() {
        assert!(convert(b"not really a doc", "doc", CONVERT_TIMEOUT).unwrap_err().contains("damaged"));
    }

    #[test]
    fn converts_rtf() {
        let html = convert(br"{\rtf1\ansi Plain \b bold\b0  text.}", "rtf", CONVERT_TIMEOUT).unwrap();
        assert!(html.contains("bold"), "{html}");
    }

    #[test]
    fn a_converter_that_hangs_is_stopped() {
        let mut child = Command::new("/bin/sleep").arg("30").spawn().unwrap();
        let started = Instant::now();
        let error = wait_with_timeout(&mut child, Duration::from_millis(200)).unwrap_err();
        assert!(error.contains("too long"), "{error}");
        assert!(started.elapsed() < Duration::from_secs(5));
        assert!(child.try_wait().unwrap().is_some(), "the converter is gone");
    }

    #[tokio::test]
    async fn the_command_runs_off_the_calling_thread() {
        let html = office_to_html(br"{\rtf1\ansi Hello}".to_vec(), "rtf".into()).await.unwrap();
        assert!(html.contains("Hello"), "{html}");
    }
}

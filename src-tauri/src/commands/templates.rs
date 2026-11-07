//! Custom preview/export templates, kept in the library at
//! `.margin/templates/<Name>/` so they travel with the documents.
//!
//! A template folder holds CSS (every `*.css` at its top level, or in
//! `Contents/Resources/` for an iA Writer `.iatemplate` bundle) and optionally a
//! `document.html` with `{{body}}` (and `{{title}}`) for exported HTML. iA's own
//! document.html fills content with JavaScript, so only its CSS is used.

use crate::i18n::{tr, trf};
use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;

use super::files::unique_name;
use super::MARGIN_DIR;

const TEMPLATES_DIR: &str = "templates";
const CSS_FILE: &str = "template.css";
const SHELL_FILE: &str = "document.html";
const BODY_SLOT: &str = "{{body}}";
/// Keeps a stray huge file from being pulled into every preview.
const MAX_CSS_BYTES: u64 = 512 * 1024;
/// At most this many CSS files are read from a template folder...
const MAX_CSS_FILES: usize = 50;
/// ...and at most this much CSS in all (later files are left out).
const MAX_TOTAL_CSS_BYTES: u64 = 2 * 1024 * 1024;

#[derive(Debug, Serialize, PartialEq)]
pub struct TemplateFiles {
    pub css: String,
    /// The HTML shell for export, when the template has one with a {{body}} slot.
    pub html: Option<String>,
}

fn templates_dir(root: &Path) -> PathBuf {
    root.join(MARGIN_DIR).join(TEMPLATES_DIR)
}

/// Where a template's files sit: the folder itself, or an iA bundle's resources.
fn resource_dir(src: &Path) -> PathBuf {
    let ia = src.join("Contents").join("Resources");
    if ia.is_dir() { ia } else { src.to_path_buf() }
}

fn css_files(dir: &Path) -> Result<Vec<PathBuf>, String> {
    let mut files: Vec<PathBuf> = fs::read_dir(dir)
        .map_err(|e| trf("Can’t read {folder}: {error}", &[("folder", &dir.display().to_string()), ("error", &e.to_string())]))?
        .filter_map(Result::ok)
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x.eq_ignore_ascii_case("css")))
        .filter(|p| fs::metadata(p).is_ok_and(|m| m.is_file() && m.len() <= MAX_CSS_BYTES))
        .collect();
    files.sort();
    Ok(within_budget(files))
}

/// The first files that fit `MAX_CSS_FILES` and `MAX_TOTAL_CSS_BYTES`.
fn within_budget(files: Vec<PathBuf>) -> Vec<PathBuf> {
    let total = files.len();
    let mut used: u64 = 0;
    let kept: Vec<PathBuf> = files
        .into_iter()
        .take(MAX_CSS_FILES)
        .take_while(|p| {
            used = used.saturating_add(fs::metadata(p).map(|m| m.len()).unwrap_or(0));
            used <= MAX_TOTAL_CSS_BYTES
        })
        .collect();
    if kept.len() < total {
        log::warn!("Template has {total} CSS files; used the first {} within the size limit", kept.len());
    }
    kept
}

/// Copies a template folder into the library; returns its name there.
pub fn import_template(root: &Path, src: &Path) -> Result<String, String> {
    if !src.is_dir() {
        return Err(tr("A template is a folder with a .css file in it"));
    }
    let resources = resource_dir(src);
    let css: Vec<String> = css_files(&resources)?
        .iter()
        .map(fs::read_to_string)
        .collect::<Result<_, _>>()
        .map_err(|e| trf("Can’t read the template’s CSS: {error}", &[("error", &e.to_string())]))?;
    if css.is_empty() {
        return Err(tr("This folder has no .css file, so it isn’t a template"));
    }
    let shell = fs::read_to_string(resources.join(SHELL_FILE)).ok().filter(|h| h.contains(BODY_SLOT));
    // A leading dot would hide the template from the list; drop it.
    let stem = src.file_stem().map(|s| s.to_string_lossy().trim_start_matches('.').trim().to_string()).unwrap_or_default();
    let base = if stem.is_empty() { "Template".to_string() } else { stem };
    let parent = templates_dir(root);
    fs::create_dir_all(&parent).map_err(|e| trf("Can’t create the templates folder: {error}", &[("error", &e.to_string())]))?;
    let name = unique_name(&parent, &base);
    let dest = parent.join(&name);
    fs::create_dir(&dest).map_err(|e| trf("Can’t create {name}: {error}", &[("name", &name), ("error", &e.to_string())]))?;
    fs::write(dest.join(CSS_FILE), css.join("\n")).map_err(|e| trf("Can’t save the template: {error}", &[("error", &e.to_string())]))?;
    if let Some(html) = shell {
        fs::write(dest.join(SHELL_FILE), html).map_err(|e| trf("Can’t save the template: {error}", &[("error", &e.to_string())]))?;
    }
    Ok(name)
}

/// Template names in the library, sorted.
pub fn list_templates(root: &Path) -> Result<Vec<String>, String> {
    let Ok(read) = fs::read_dir(templates_dir(root)) else { return Ok(Vec::new()) };
    let mut names: Vec<String> = read
        .filter_map(Result::ok)
        .filter(|e| e.path().join(CSS_FILE).is_file())
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .filter(|n| !n.starts_with('.'))
        .collect();
    names.sort_by_key(|n| n.to_lowercase());
    Ok(names)
}

pub fn read_template(root: &Path, name: &str) -> Result<TemplateFiles, String> {
    if name.is_empty() || name.contains(['/', '\\']) || name.starts_with('.') {
        return Err(trf("“{name}” isn’t a template name", &[("name", name)]));
    }
    let dir = templates_dir(root).join(name);
    let css = fs::read_to_string(dir.join(CSS_FILE)).map_err(|_| trf("The template “{name}” is missing", &[("name", name)]))?;
    let html = fs::read_to_string(dir.join(SHELL_FILE)).ok().filter(|h| h.contains(BODY_SLOT));
    Ok(TemplateFiles { css, html })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(files: &[(&str, &str)]) -> tempfile::TempDir {
        let dir = tempfile::tempdir().unwrap();
        for (path, text) in files {
            let p = dir.path().join(path);
            fs::create_dir_all(p.parent().unwrap()).unwrap();
            fs::write(p, text).unwrap();
        }
        dir
    }

    #[test]
    fn imports_css_and_a_shell_with_a_body_slot() {
        let lib = tempfile::tempdir().unwrap();
        let src = folder(&[("a.css", "h1{color:red}"), ("b.css", "p{margin:0}"), ("document.html", "<main>{{body}}</main>")]);
        let name = import_template(lib.path(), src.path()).unwrap();
        assert!(!name.starts_with('.'), "{name}");
        assert_eq!(list_templates(lib.path()).unwrap(), vec![name.clone()]);
        let t = read_template(lib.path(), &name).unwrap();
        assert_eq!(t.css, "h1{color:red}\np{margin:0}");
        assert_eq!(t.html.as_deref(), Some("<main>{{body}}</main>"));
    }

    #[test]
    fn reads_an_ia_writer_bundle_and_ignores_its_scripted_shell() {
        let lib = tempfile::tempdir().unwrap();
        let src = tempfile::tempdir().unwrap();
        let bundle = src.path().join("Duo.iatemplate");
        fs::create_dir_all(bundle.join("Contents/Resources")).unwrap();
        fs::write(bundle.join("Contents/Resources/style.css"), "body{font-family:serif}").unwrap();
        fs::write(bundle.join("Contents/Resources/document.html"), "<body><script>…</script></body>").unwrap();
        let name = import_template(lib.path(), &bundle).unwrap();
        assert_eq!(name, "Duo");
        let t = read_template(lib.path(), "Duo").unwrap();
        assert_eq!(t.css, "body{font-family:serif}");
        assert_eq!(t.html, None);
    }

    #[test]
    fn refuses_folders_without_css_and_never_overwrites() {
        let lib = tempfile::tempdir().unwrap();
        let empty = folder(&[("notes.txt", "x")]);
        assert!(import_template(lib.path(), empty.path()).unwrap_err().contains("no .css"));
        let src = folder(&[("t.css", "a{}")]);
        let first = import_template(lib.path(), src.path()).unwrap();
        let second = import_template(lib.path(), src.path()).unwrap();
        assert_ne!(first, second);
    }

    #[test]
    fn reads_at_most_fifty_css_files() {
        let lib = tempfile::tempdir().unwrap();
        let src = tempfile::tempdir().unwrap();
        for i in 0..60 {
            fs::write(src.path().join(format!("{i:02}.css")), format!("/*{i:02}*/")).unwrap();
        }
        let name = import_template(lib.path(), src.path()).unwrap();
        let css = read_template(lib.path(), &name).unwrap().css;
        assert!(css.contains("/*49*/"));
        assert!(!css.contains("/*50*/"));
    }

    #[test]
    fn reads_at_most_two_megabytes_of_css() {
        let lib = tempfile::tempdir().unwrap();
        let src = tempfile::tempdir().unwrap();
        let chunk = "a".repeat(500_000);
        for i in 0..6 {
            fs::write(src.path().join(format!("{i}.css")), &chunk).unwrap();
        }
        let name = import_template(lib.path(), src.path()).unwrap();
        let css = read_template(lib.path(), &name).unwrap().css;
        assert!(css.len() as u64 <= MAX_TOTAL_CSS_BYTES + 10, "{}", css.len());
        assert_eq!(css.matches('\n').count(), 3, "four files fit");
    }

    #[test]
    fn template_names_cannot_escape_the_templates_folder() {
        let lib = tempfile::tempdir().unwrap();
        assert!(read_template(lib.path(), "../../etc").is_err());
        assert!(read_template(lib.path(), ".hidden").is_err());
    }
}

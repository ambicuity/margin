//! Authorship sidecars: `.margin/authors/<encoded rel>.json`, written by the
//! frontend (it owns the format, see src/lib/authors/spans.ts). Documents stay
//! plain Markdown; this file follows the document through renames and moves.

use crate::i18n::{tr, trf};
use std::fs;
use std::path::{Path, PathBuf};

use super::atomic::write_atomic;
use super::versions::{decode_key, encode_key};
use super::{MARGIN_DIR, resolve};

/// Refuse sidecars larger than this; real ones are a few kilobytes.
pub const MAX_AUTHORS_BYTES: usize = 2 * 1024 * 1024;

fn authors_dir(root: &Path) -> PathBuf {
    root.join(MARGIN_DIR).join("authors")
}

fn authors_file(root: &Path, rel: &str) -> Result<PathBuf, String> {
    resolve(root, rel)?;
    Ok(authors_dir(root).join(format!("{}.json", encode_key(rel))))
}

/// The saved authorship for `rel`, or None when there is none.
pub fn read_authors(root: &Path, rel: &str) -> Result<Option<String>, String> {
    let path = authors_file(root, rel)?;
    match fs::read_to_string(&path) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(trf("Can’t read authorship: {error}", &[("error", &e.to_string())])),
    }
}

pub fn write_authors(root: &Path, rel: &str, json: &str) -> Result<(), String> {
    if json.len() > MAX_AUTHORS_BYTES {
        return Err(tr("Authorship data is too large"));
    }
    serde_json::from_str::<serde_json::Value>(json).map_err(|_| tr("Authorship data isn’t valid JSON"))?;
    let path = authors_file(root, rel)?;
    fs::create_dir_all(authors_dir(root)).map_err(|e| trf("Can’t create authorship folder: {error}", &[("error", &e.to_string())]))?;
    write_atomic(&path, json.as_bytes()).map_err(|e| trf("Can’t save authorship: {error}", &[("error", &e.to_string())]))
}

/// Moves the authorship of `old_rel` (a file, or every file inside a folder) to `new_rel`.
pub fn move_authors(root: &Path, old_rel: &str, new_rel: &str) -> Result<(), String> {
    let dir = authors_dir(root);
    let Ok(entries) = fs::read_dir(&dir) else { return Ok(()) };
    let prefix = format!("{old_rel}/");
    for entry in entries.filter_map(|e| e.ok()) {
        let name = entry.file_name().to_string_lossy().into_owned();
        let Some(key) = name.strip_suffix(".json") else { continue };
        let rel = decode_key(key);
        let moved = if rel == old_rel {
            new_rel.to_string()
        } else if let Some(rest) = rel.strip_prefix(&prefix) {
            format!("{new_rel}/{rest}")
        } else {
            continue;
        };
        fs::rename(entry.path(), dir.join(format!("{}.json", encode_key(&moved))))
            .map_err(|e| format!("Can’t move authorship: {e}"))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_and_reports_missing() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(read_authors(dir.path(), "a.md").unwrap(), None);
        write_authors(dir.path(), "Notes/a.md", r#"{"version":1}"#).unwrap();
        assert_eq!(read_authors(dir.path(), "Notes/a.md").unwrap().as_deref(), Some(r#"{"version":1}"#));
    }

    #[test]
    fn rejects_invalid_or_oversized_data_and_escaping_paths() {
        let dir = tempfile::tempdir().unwrap();
        assert!(write_authors(dir.path(), "a.md", "not json").is_err());
        assert!(write_authors(dir.path(), "a.md", &"x".repeat(MAX_AUTHORS_BYTES + 1)).is_err());
        assert!(write_authors(dir.path(), "../a.md", "{}").is_err());
    }

    #[test]
    fn follows_renamed_files_and_folders() {
        let dir = tempfile::tempdir().unwrap();
        write_authors(dir.path(), "Drafts/x.md", "1").unwrap();
        write_authors(dir.path(), "y.md", "2").unwrap();
        move_authors(dir.path(), "Drafts", "Final").unwrap();
        move_authors(dir.path(), "y.md", "z.md").unwrap();
        assert_eq!(read_authors(dir.path(), "Final/x.md").unwrap().as_deref(), Some("1"));
        assert_eq!(read_authors(dir.path(), "z.md").unwrap().as_deref(), Some("2"));
        assert_eq!(read_authors(dir.path(), "y.md").unwrap(), None);
    }
}

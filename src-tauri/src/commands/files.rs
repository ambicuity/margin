//! File and folder operations inside the library root.

use crate::i18n::{tr, trf};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use super::tree::{Node, node_for};
use super::atomic::write_atomic;
use super::authors::move_authors;
use super::versions::move_history;
use super::{join_rel, name_of, parent_of, resolve, valid_name};

fn cycle_error() -> String {
    tr("Can’t move a folder into itself")
}

/// Save refused: the file was modified outside Margin since it was read.
pub const CHANGED_ON_DISK: &str = "changed-on-disk";
/// Save refused: the file was moved or deleted outside Margin since it was read.
pub const MISSING_ON_DISK: &str = "missing-on-disk";

/// Modification time in whole milliseconds, or None when the file is gone.
pub fn mtime_ms(path: &Path) -> Option<u64> {
    let modified = fs::metadata(path).ok()?.modified().ok()?;
    modified.duration_since(UNIX_EPOCH).ok().map(|d| d.as_millis() as u64)
}

/// Reads a document as UTF-8. Other encodings are refused rather than decoded
/// lossily, because saving a lossy decode would destroy the original bytes.
pub fn read_file(root: &Path, rel: &str) -> Result<String, String> {
    let path = resolve(root, rel)?;
    let bytes = fs::read(&path).map_err(|e| trf("Can’t read {file}: {error}", &[("file", rel), ("error", &e.to_string())]))?;
    String::from_utf8(bytes).map_err(|_| {
        trf("“{name}” isn’t UTF-8 text, so Margin won’t open it (to avoid damaging it)", &[("name", &name_of(rel))])
    })
}

/// The text plus its modification time, for conflict-checked saves.
pub fn read_file_stamped(root: &Path, rel: &str) -> Result<(String, u64), String> {
    let text = read_file(root, rel)?;
    let stamp = mtime_ms(&resolve(root, rel)?).unwrap_or(0);
    Ok((text, stamp))
}

/// Writes `text` unconditionally, creating missing parent folders (tests and fixtures).
#[cfg(test)]
pub fn write_file(root: &Path, rel: &str, text: &str) -> Result<u64, String> {
    write_checked(root, rel, text, None)
}

/// Writes `text` and returns the new modification time. With `expected_ms`,
/// refuses when the file changed on disk (`CHANGED_ON_DISK`) or vanished
/// (`MISSING_ON_DISK`) since Margin last read or wrote it.
pub fn write_checked(root: &Path, rel: &str, text: &str, expected_ms: Option<u64>) -> Result<u64, String> {
    let path = resolve(root, rel)?;
    if let Some(expected) = expected_ms {
        match mtime_ms(&path) {
            None => return Err(MISSING_ON_DISK.to_string()),
            Some(actual) if actual != expected => return Err(CHANGED_ON_DISK.to_string()),
            Some(_) => {}
        }
    }
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| trf("Can’t create folder for {file}: {error}", &[("file", rel), ("error", &e.to_string())]))?;
    }
    write_atomic(&path, text.as_bytes()).map_err(|e| trf("Can’t save {file}: {error}", &[("file", rel), ("error", &e.to_string())]))?;
    Ok(mtime_ms(&path).unwrap_or(0))
}

/// Returns `name` if free in `dir`, otherwise "Stem 2.ext", "Stem 3.ext", ...
pub fn unique_name(dir: &Path, name: &str) -> String {
    if !dir.join(name).exists() {
        return name.to_string();
    }
    let (stem, ext) = split_name(name);
    (2..)
        .map(|n| format!("{stem} {n}{ext}"))
        .find(|candidate| !dir.join(candidate).exists())
        .unwrap_or_else(|| name.to_string())
}

fn split_name(name: &str) -> (&str, &str) {
    match name.rsplit_once('.') {
        Some((stem, _)) if !stem.is_empty() => (stem, &name[stem.len()..]),
        _ => (name, ""),
    }
}

fn existing_dir(root: &Path, rel: &str) -> Result<PathBuf, String> {
    let dir = resolve(root, rel)?;
    if !dir.is_dir() {
        return Err(trf("Folder “{file}” doesn’t exist", &[("file", rel)]));
    }
    Ok(dir)
}

pub fn create_file(root: &Path, parent: &str, name: &str) -> Result<Node, String> {
    valid_name(name)?;
    let dir = existing_dir(root, parent)?;
    let name = unique_name(&dir, name);
    fs::write(dir.join(&name), "").map_err(|e| trf("Can’t create {name}: {error}", &[("name", &name), ("error", &e.to_string())]))?;
    node_for(root, &join_rel(parent, &name))
}

pub fn create_folder(root: &Path, parent: &str, name: &str) -> Result<Node, String> {
    valid_name(name)?;
    let dir = existing_dir(root, parent)?;
    let name = unique_name(&dir, name);
    fs::create_dir(dir.join(&name)).map_err(|e| trf("Can’t create folder {name}: {error}", &[("name", &name), ("error", &e.to_string())]))?;
    node_for(root, &join_rel(parent, &name))
}

pub fn rename(root: &Path, rel: &str, new_name: &str) -> Result<Node, String> {
    valid_name(new_name)?;
    let src = resolve(root, rel)?;
    if name_of(rel) == new_name {
        return node_for(root, rel);
    }
    let parent = parent_of(rel);
    let dest = resolve(root, &join_rel(&parent, new_name))?;
    let is_case_change = name_of(rel).to_lowercase() == new_name.to_lowercase();
    if dest.exists() && !is_case_change {
        return Err(trf("“{name}” already exists", &[("name", new_name)]));
    }
    fs::rename(&src, &dest).map_err(|e| trf("Can’t rename {file}: {error}", &[("file", rel), ("error", &e.to_string())]))?;
    let new_rel = join_rel(&parent, new_name);
    keep_history(root, rel, &new_rel);
    node_for(root, &new_rel)
}

/// The document moved already; losing its history must not fail the rename.
fn keep_history(root: &Path, old_rel: &str, new_rel: &str) {
    if let Err(err) = move_history(root, old_rel, new_rel) {
        log::warn!("{err}");
    }
    if let Err(err) = move_authors(root, old_rel, new_rel) {
        log::warn!("{err}");
    }
}

pub fn move_node(root: &Path, rel: &str, new_parent: &str) -> Result<Node, String> {
    let src = resolve(root, rel)?;
    let new_parent = new_parent.trim_matches('/');
    if src.is_dir() && (new_parent == rel || new_parent.starts_with(&format!("{rel}/"))) {
        return Err(cycle_error());
    }
    if parent_of(rel) == new_parent {
        return node_for(root, rel);
    }
    let dir = existing_dir(root, new_parent)?;
    let name = unique_name(&dir, &name_of(rel));
    fs::rename(&src, dir.join(&name)).map_err(|e| trf("Can’t move {file}: {error}", &[("file", rel), ("error", &e.to_string())]))?;
    let new_rel = join_rel(new_parent, &name);
    keep_history(root, rel, &new_rel);
    node_for(root, &new_rel)
}

/// Copies an image from anywhere on disk into `parent`, returning its relative path.
pub fn import_image(root: &Path, src_abs: &str, parent: &str) -> Result<String, String> {
    let src = Path::new(src_abs);
    let original = src
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| trf("{path} has no file name", &[("path", src_abs)]))?;
    let dir = existing_dir(root, parent)?;
    let name = unique_name(&dir, original);
    fs::copy(src, dir.join(&name)).map_err(|e| trf("Can’t import {file}: {error}", &[("file", original), ("error", &e.to_string())]))?;
    Ok(join_rel(parent, &name))
}

/// Writes export bytes to an absolute path chosen through a save dialog.
pub fn save_bytes(abs_path: &str, bytes: &[u8]) -> Result<(), String> {
    write_atomic(Path::new(abs_path), bytes).map_err(|e| trf("Can’t save {path}: {error}", &[("path", abs_path), ("error", &e.to_string())]))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn create_file_uniquifies_name() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();

        let first = create_file(root, "", "Untitled.md").unwrap();
        let second = create_file(root, "", "Untitled.md").unwrap();

        assert_eq!(first.id, "Untitled.md");
        assert_eq!(second.id, "Untitled 2.md");
        assert_eq!(second.name, "Untitled 2.md");
        assert!(root.join("Untitled 2.md").exists());
    }

    #[test]
    fn move_refuses_folder_into_itself() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("A/B")).unwrap();

        let err = move_node(root, "A", "A/B").unwrap_err();
        assert_eq!(err, "Can’t move a folder into itself");
        let err = move_node(root, "A", "A").unwrap_err();
        assert_eq!(err, "Can’t move a folder into itself");
    }

    #[test]
    fn move_and_rename_round_trip() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        create_folder(root, "", "Docs").unwrap();
        write_file(root, "a.md", "text").unwrap();

        let moved = move_node(root, "a.md", "Docs").unwrap();
        assert_eq!(moved.id, "Docs/a.md");
        let renamed = rename(root, "Docs/a.md", "b.md").unwrap();
        assert_eq!(renamed.id, "Docs/b.md");
        assert_eq!(read_file(root, "Docs/b.md").unwrap(), "text");
    }

    #[test]
    fn rejects_paths_escaping_root() {
        let dir = tempfile::tempdir().unwrap();
        assert!(read_file(dir.path(), "../etc/passwd").is_err());
        assert!(create_file(dir.path(), "", "../x.md").is_err());
    }

    #[test]
    fn case_only_rename_succeeds_on_a_case_insensitive_volume() {
        let dir = tempfile::tempdir().unwrap();
        write_file(dir.path(), "note.md", "x").unwrap();
        let renamed = rename(dir.path(), "note.md", "Note.md").unwrap();
        assert_eq!(renamed.id, "Note.md");
        assert_eq!(read_file(dir.path(), "Note.md").unwrap(), "x");
    }

    #[test]
    fn rejects_the_private_margin_folder() {
        let dir = tempfile::tempdir().unwrap();
        assert!(write_file(dir.path(), ".margin/meta.json", "{}").is_err());
        assert!(read_file(dir.path(), ".margin/trash/index.json").is_err());
    }

    #[test]
    fn rejects_symlinks_that_leave_the_root() {
        let outside = tempfile::tempdir().unwrap();
        fs::write(outside.path().join("secret.txt"), "private").unwrap();
        let dir = tempfile::tempdir().unwrap();
        std::os::unix::fs::symlink(outside.path(), dir.path().join("link")).unwrap();
        assert!(read_file(dir.path(), "link/secret.txt").is_err());
        assert!(write_file(dir.path(), "link/new.md", "x").is_err());
        assert!(!outside.path().join("new.md").exists());
    }

    #[test]
    fn checked_write_refuses_a_file_changed_outside_margin() {
        let dir = tempfile::tempdir().unwrap();
        let stamp = write_file(dir.path(), "a.md", "mine").unwrap();
        assert!(write_checked(dir.path(), "a.md", "mine 2", Some(stamp)).is_ok());
        let stamp = mtime_ms(&dir.path().join("a.md")).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(5));
        fs::write(dir.path().join("a.md"), "theirs").unwrap();
        assert_eq!(write_checked(dir.path(), "a.md", "mine 3", Some(stamp)).unwrap_err(), CHANGED_ON_DISK);
        assert_eq!(read_file(dir.path(), "a.md").unwrap(), "theirs");
    }

    #[test]
    fn checked_write_does_not_recreate_a_file_moved_outside_margin() {
        let dir = tempfile::tempdir().unwrap();
        let stamp = write_file(dir.path(), "a.md", "x").unwrap();
        fs::rename(dir.path().join("a.md"), dir.path().join("b.md")).unwrap();
        assert_eq!(write_checked(dir.path(), "a.md", "y", Some(stamp)).unwrap_err(), MISSING_ON_DISK);
        assert!(!dir.path().join("a.md").exists());
    }

    #[test]
    fn refuses_to_open_non_utf8_text() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("latin1.md"), [0x63, 0x61, 0x66, 0xE9]).unwrap();
        let err = read_file(dir.path(), "latin1.md").unwrap_err();
        assert!(err.contains("isn’t UTF-8"));
        assert_eq!(fs::read(dir.path().join("latin1.md")).unwrap(), vec![0x63, 0x61, 0x66, 0xE9]);
    }

    #[test]
    fn rename_carries_version_history() {
        let dir = tempfile::tempdir().unwrap();
        write_file(dir.path(), "a.md", "x").unwrap();
        super::super::versions::snapshot_at(dir.path(), "a.md", "old", 7).unwrap();
        rename(dir.path(), "a.md", "b.md").unwrap();
        assert_eq!(super::super::versions::read_version(dir.path(), "b.md", 7).unwrap(), "old");
    }
}

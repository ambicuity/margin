//! File and folder operations inside the library root.

use std::fs;
use std::path::{Path, PathBuf};

use super::tree::{Node, node_for};
use super::atomic::write_atomic;
use super::{join_rel, name_of, parent_of, resolve, valid_name};

const CYCLE_ERROR: &str = "Can’t move a folder into itself";

pub fn read_file(root: &Path, rel: &str) -> Result<String, String> {
    let path = resolve(root, rel)?;
    let bytes = fs::read(&path).map_err(|e| format!("Can’t read {rel}: {e}"))?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

/// Writes `text`, creating missing parent folders (recreates a file deleted in Finder).
pub fn write_file(root: &Path, rel: &str, text: &str) -> Result<(), String> {
    let path = resolve(root, rel)?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| format!("Can’t create folder for {rel}: {e}"))?;
    }
    write_atomic(&path, text.as_bytes()).map_err(|e| format!("Can’t save {rel}: {e}"))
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
        return Err(format!("Folder “{rel}” doesn’t exist"));
    }
    Ok(dir)
}

pub fn create_file(root: &Path, parent: &str, name: &str) -> Result<Node, String> {
    valid_name(name)?;
    let dir = existing_dir(root, parent)?;
    let name = unique_name(&dir, name);
    fs::write(dir.join(&name), "").map_err(|e| format!("Can’t create {name}: {e}"))?;
    node_for(root, &join_rel(parent, &name))
}

pub fn create_folder(root: &Path, parent: &str, name: &str) -> Result<Node, String> {
    valid_name(name)?;
    let dir = existing_dir(root, parent)?;
    let name = unique_name(&dir, name);
    fs::create_dir(dir.join(&name)).map_err(|e| format!("Can’t create folder {name}: {e}"))?;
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
        return Err(format!("“{new_name}” already exists"));
    }
    fs::rename(&src, &dest).map_err(|e| format!("Can’t rename {rel}: {e}"))?;
    node_for(root, &join_rel(&parent, new_name))
}

pub fn move_node(root: &Path, rel: &str, new_parent: &str) -> Result<Node, String> {
    let src = resolve(root, rel)?;
    let new_parent = new_parent.trim_matches('/');
    if src.is_dir() && (new_parent == rel || new_parent.starts_with(&format!("{rel}/"))) {
        return Err(CYCLE_ERROR.to_string());
    }
    if parent_of(rel) == new_parent {
        return node_for(root, rel);
    }
    let dir = existing_dir(root, new_parent)?;
    let name = unique_name(&dir, &name_of(rel));
    fs::rename(&src, dir.join(&name)).map_err(|e| format!("Can’t move {rel}: {e}"))?;
    node_for(root, &join_rel(new_parent, &name))
}

/// Copies an image from anywhere on disk into `parent`, returning its relative path.
pub fn import_image(root: &Path, src_abs: &str, parent: &str) -> Result<String, String> {
    let src = Path::new(src_abs);
    let original = src
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| format!("{src_abs} has no file name"))?;
    let dir = existing_dir(root, parent)?;
    let name = unique_name(&dir, original);
    fs::copy(src, dir.join(&name)).map_err(|e| format!("Can’t import {original}: {e}"))?;
    Ok(join_rel(parent, &name))
}

/// Writes export bytes to an absolute path chosen through a save dialog.
pub fn save_bytes(abs_path: &str, bytes: &[u8]) -> Result<(), String> {
    write_atomic(Path::new(abs_path), bytes).map_err(|e| format!("Can’t save {abs_path}: {e}"))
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
}

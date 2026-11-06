//! Trash: moves nodes into `.margin/trash/<tid>/` and tracks them in `index.json`.

use std::collections::hash_map::RandomState;
use std::fs;
use std::hash::{BuildHasher, Hasher};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::atomic::write_atomic;
use super::files::unique_name;
use super::tree::{Node, NodeKind, node_for};
use super::{MARGIN_DIR, join_rel, name_of, now_ms, parent_of, resolve};

const INDEX_FILE: &str = "index.json";
const TID_RANDOM_CHARS: usize = 3;
const BASE36: &[u8] = b"0123456789abcdefghijklmnopqrstuvwxyz";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TrashEntry {
    pub tid: String,
    pub name: String,
    pub kind: NodeKind,
    pub parent: String,
    pub original_rel: String,
    pub deleted_ms: u64,
}

fn trash_dir(root: &Path) -> PathBuf {
    root.join(MARGIN_DIR).join("trash")
}

fn read_index(root: &Path) -> Result<Vec<TrashEntry>, String> {
    let path = trash_dir(root).join(INDEX_FILE);
    if !path.exists() {
        return Ok(Vec::new());
    }
    let text = fs::read_to_string(&path).map_err(|e| format!("Can’t read trash index: {e}"))?;
    serde_json::from_str(&text).map_err(|e| format!("Trash index is damaged: {e}"))
}

fn write_index(root: &Path, entries: &[TrashEntry]) -> Result<(), String> {
    let dir = trash_dir(root);
    fs::create_dir_all(&dir).map_err(|e| format!("Can’t create trash: {e}"))?;
    let text = serde_json::to_string_pretty(entries).map_err(|e| e.to_string())?;
    write_atomic(&dir.join(INDEX_FILE), text.as_bytes()).map_err(|e| format!("Can’t write trash index: {e}"))
}

fn base36(mut n: u64) -> String {
    if n == 0 {
        return "0".to_string();
    }
    let mut digits = Vec::new();
    while n > 0 {
        digits.push(BASE36[(n % 36) as usize]);
        n /= 36;
    }
    digits.reverse();
    String::from_utf8(digits).unwrap_or_default()
}

fn random_suffix() -> String {
    let mut hasher = RandomState::new().build_hasher();
    hasher.write_u64(now_ms());
    let mut value = hasher.finish();
    (0..TID_RANDOM_CHARS)
        .map(|_| {
            let c = BASE36[(value % 36) as usize] as char;
            value /= 36;
            c
        })
        .collect()
}

/// Base36 unix milliseconds plus three random characters.
pub fn new_tid() -> String {
    format!("{}{}", base36(now_ms()), random_suffix())
}

pub fn trash_node(root: &Path, rel: &str) -> Result<TrashEntry, String> {
    let node = node_for(root, rel)?;
    let src = resolve(root, rel)?;
    // Read the index first: if it is unreadable, fail before the file moves.
    let existing = read_index(root)?;
    let tid = new_tid();
    let dir = trash_dir(root).join(&tid);
    fs::create_dir_all(&dir).map_err(|e| format!("Can’t create trash: {e}"))?;
    fs::rename(&src, dir.join(&node.name)).map_err(|e| format!("Can’t move {rel} to trash: {e}"))?;
    let entry = TrashEntry {
        tid,
        name: node.name,
        kind: node.kind,
        parent: parent_of(rel),
        original_rel: rel.to_string(),
        deleted_ms: now_ms(),
    };
    let index: Vec<TrashEntry> = existing.into_iter().chain([entry.clone()]).collect();
    write_index(root, &index)?;
    Ok(entry)
}

/// Newest deletions first.
pub fn list_trash(root: &Path) -> Result<Vec<TrashEntry>, String> {
    let mut entries = read_index(root)?;
    entries.sort_by(|a, b| b.deleted_ms.cmp(&a.deleted_ms));
    Ok(entries)
}

fn take_entry(root: &Path, tid: &str) -> Result<(TrashEntry, Vec<TrashEntry>), String> {
    let (found, rest): (Vec<_>, Vec<_>) = read_index(root)?.into_iter().partition(|e| e.tid == tid);
    let entry = found.into_iter().next().ok_or_else(|| "That item is no longer in the trash".to_string())?;
    Ok((entry, rest))
}

pub fn restore(root: &Path, tid: &str) -> Result<Node, String> {
    let (entry, rest) = take_entry(root, tid)?;
    let dest_dir = resolve(root, &entry.parent)?;
    fs::create_dir_all(&dest_dir).map_err(|e| format!("Can’t recreate folder {}: {e}", entry.parent))?;
    let name = unique_name(&dest_dir, &entry.name);
    let src = trash_dir(root).join(tid).join(&entry.name);
    fs::rename(&src, dest_dir.join(&name)).map_err(|e| format!("Can’t restore {}: {e}", entry.name))?;
    let _ = fs::remove_dir_all(trash_dir(root).join(tid));
    write_index(root, &rest)?;
    node_for(root, &join_rel(&entry.parent, &name))
}

pub fn purge(root: &Path, tid: &str) -> Result<(), String> {
    let (entry, rest) = take_entry(root, tid)?;
    let dir = trash_dir(root).join(tid);
    if dir.exists() {
        fs::remove_dir_all(&dir).map_err(|e| format!("Can’t delete {}: {e}", name_of(&entry.name)))?;
    }
    write_index(root, &rest)
}

pub fn empty_trash(root: &Path) -> Result<(), String> {
    let dir = trash_dir(root);
    if dir.exists() {
        fs::remove_dir_all(&dir).map_err(|e| format!("Can’t empty trash: {e}"))?;
    }
    write_index(root, &[])
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn trash_then_restore_round_trips_text() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("Docs")).unwrap();
        fs::write(root.join("Docs/a.md"), "keep me").unwrap();

        let entry = trash_node(root, "Docs/a.md").unwrap();
        assert!(!root.join("Docs/a.md").exists());
        assert_eq!(entry.name, "a.md");
        assert_eq!(entry.parent, "Docs");
        assert_eq!(list_trash(root).unwrap().len(), 1);

        let node = restore(root, &entry.tid).unwrap();
        assert_eq!(node.id, "Docs/a.md");
        assert_eq!(fs::read_to_string(root.join("Docs/a.md")).unwrap(), "keep me");
        assert!(list_trash(root).unwrap().is_empty());
    }

    #[test]
    fn restore_uniquifies_when_original_exists() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::write(root.join("a.md"), "old").unwrap();
        let entry = trash_node(root, "a.md").unwrap();
        fs::write(root.join("a.md"), "new").unwrap();

        let node = restore(root, &entry.tid).unwrap();
        assert_eq!(node.id, "a 2.md");
    }

    #[test]
    fn purge_and_empty_remove_entries() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::write(root.join("a.md"), "a").unwrap();
        fs::write(root.join("b.md"), "b").unwrap();
        let a = trash_node(root, "a.md").unwrap();
        trash_node(root, "b.md").unwrap();

        purge(root, &a.tid).unwrap();
        assert_eq!(list_trash(root).unwrap().len(), 1);
        empty_trash(root).unwrap();
        assert!(list_trash(root).unwrap().is_empty());
    }
}

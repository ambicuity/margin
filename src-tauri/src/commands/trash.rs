//! Trash: moves nodes into `.margin/trash/<tid>/` and tracks them in `index.json`.

use crate::i18n::{tr, trf};
use std::collections::hash_map::RandomState;
use std::fs;
use std::hash::{BuildHasher, Hasher};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::atomic::write_atomic;
use super::files::unique_name;
use super::tree::{Node, NodeKind, node_for};
use super::{MARGIN_DIR, aside_path, join_rel, name_of, now_ms, parent_of, resolve, valid_name};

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

/// The trash index. When it is damaged or missing but items are in the trash,
/// it is rebuilt from the trash folders (roadmap #5), so nothing becomes
/// impossible to put back. A damaged index is kept aside, never deleted.
fn read_index(root: &Path) -> Result<Vec<TrashEntry>, String> {
    let path = trash_dir(root).join(INDEX_FILE);
    match fs::read_to_string(&path) {
        Ok(text) => match serde_json::from_str(&text) {
            Ok(entries) => Ok(entries),
            Err(err) => {
                log::warn!("Trash index is damaged ({err}); rebuilding it from the trash folders");
                keep_damaged_index(&path)?;
                rebuild_index(root)
            }
        },
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            let entries = scan_trash(root)?;
            if !entries.is_empty() {
                log::warn!("Trash index is missing; rebuilt it from {} trash folders", entries.len());
                write_index(root, &entries)?;
            }
            Ok(entries)
        }
        Err(err) => Err(trf("Can’t read trash index: {error}", &[("error", &err.to_string())])),
    }
}

fn keep_damaged_index(path: &Path) -> Result<(), String> {
    let aside = aside_path(path, &format!("damaged-{}", now_ms()));
    fs::rename(path, &aside).map_err(|e| trf("Can’t set the damaged trash index aside: {error}", &[("error", &e.to_string())]))
}

fn rebuild_index(root: &Path) -> Result<Vec<TrashEntry>, String> {
    let entries = scan_trash(root)?;
    write_index(root, &entries)?;
    Ok(entries)
}

/// One entry per `<tid>/` folder that holds exactly one item. The original
/// folder is not recorded on disk, so it is the library's top level.
fn scan_trash(root: &Path) -> Result<Vec<TrashEntry>, String> {
    let dir = trash_dir(root);
    let Ok(read) = fs::read_dir(&dir) else { return Ok(Vec::new()) };
    let mut entries: Vec<TrashEntry> = read
        .filter_map(Result::ok)
        .filter(|e| e.path().is_dir())
        .filter_map(|e| entry_from_folder(&e.path(), &e.file_name().to_string_lossy()))
        .collect();
    entries.sort_by(|a, b| a.deleted_ms.cmp(&b.deleted_ms));
    Ok(entries)
}

fn entry_from_folder(folder: &Path, tid: &str) -> Option<TrashEntry> {
    let items: Vec<fs::DirEntry> = fs::read_dir(folder).ok()?
        .filter_map(Result::ok)
        .filter(|e| e.file_name() != ".DS_Store")
        .collect();
    let [item] = items.as_slice() else {
        log::warn!("Trash folder {tid} holds {} items, expected one; left as is", items.len());
        return None;
    };
    let name = item.file_name().to_string_lossy().into_owned();
    let kind = if item.path().is_dir() { NodeKind::Folder } else { NodeKind::File };
    let deleted_ms = deleted_ms_from_tid(tid)
        .or_else(|| modified_ms(&item.path()))
        .unwrap_or(0);
    Some(TrashEntry { tid: tid.to_string(), name: name.clone(), kind, parent: String::new(), original_rel: name, deleted_ms })
}

/// Trash ids are base36 milliseconds followed by `TID_RANDOM_CHARS` characters.
fn deleted_ms_from_tid(tid: &str) -> Option<u64> {
    let digits = tid.get(..tid.len().checked_sub(TID_RANDOM_CHARS)?)?;
    if digits.is_empty() {
        return None;
    }
    u64::from_str_radix(digits, 36).ok()
}

fn modified_ms(path: &Path) -> Option<u64> {
    let modified = fs::metadata(path).ok()?.modified().ok()?;
    modified.duration_since(std::time::UNIX_EPOCH).ok().and_then(|d| u64::try_from(d.as_millis()).ok())
}

fn write_index(root: &Path, entries: &[TrashEntry]) -> Result<(), String> {
    let dir = trash_dir(root);
    fs::create_dir_all(&dir).map_err(|e| trf("Can’t create trash: {error}", &[("error", &e.to_string())]))?;
    let text = serde_json::to_string_pretty(entries).map_err(|e| e.to_string())?;
    write_atomic(&dir.join(INDEX_FILE), text.as_bytes()).map_err(|e| trf("Can’t write trash index: {error}", &[("error", &e.to_string())]))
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

/// Trash id for an item trashed at `ms`: base36 milliseconds plus three random
/// characters. `deleted_ms_from_tid` reads the time back.
fn tid_at(ms: u64) -> String {
    format!("{}{}", base36(ms), random_suffix())
}

pub fn trash_node(root: &Path, rel: &str) -> Result<TrashEntry, String> {
    let node = node_for(root, rel)?;
    let src = resolve(root, rel)?;
    // Read the index first: if it is unreadable, fail before the file moves.
    let existing = read_index(root)?;
    let deleted_ms = now_ms();
    let tid = tid_at(deleted_ms);
    let dir = trash_dir(root).join(&tid);
    fs::create_dir_all(&dir).map_err(|e| trf("Can’t create trash: {error}", &[("error", &e.to_string())]))?;
    fs::rename(&src, dir.join(&node.name)).map_err(|e| trf("Can’t move {file} to trash: {error}", &[("file", rel), ("error", &e.to_string())]))?;
    let entry = TrashEntry {
        tid,
        name: node.name,
        kind: node.kind,
        parent: parent_of(rel),
        original_rel: rel.to_string(),
        deleted_ms,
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

fn not_in_trash() -> String {
    tr("That item is no longer in the trash")
}

/// A trash id names one folder directly inside the trash: a single plain
/// component, never `..`, a separator or a dot-name like `index.json`'s neighbours.
fn valid_tid(tid: &str) -> Result<(), String> {
    let is_plain = !tid.is_empty()
        && !tid.starts_with('.')
        && !tid.contains(['/', '\\', '\0'])
        && tid != INDEX_FILE;
    if is_plain { Ok(()) } else { Err(not_in_trash()) }
}

/// The entry's folder in the trash, refused when it is a symlink (it could lead anywhere).
fn entry_dir(root: &Path, tid: &str) -> Result<PathBuf, String> {
    valid_tid(tid)?;
    let dir = trash_dir(root).join(tid);
    match fs::symlink_metadata(&dir) {
        Ok(meta) if meta.file_type().is_symlink() => Err(not_in_trash()),
        _ => Ok(dir),
    }
}

fn take_entry(root: &Path, tid: &str) -> Result<(TrashEntry, Vec<TrashEntry>), String> {
    valid_tid(tid)?;
    let (found, rest): (Vec<_>, Vec<_>) = read_index(root)?.into_iter().partition(|e| e.tid == tid);
    let entry = found.into_iter().next().ok_or_else(not_in_trash)?;
    Ok((entry, rest))
}

pub fn restore(root: &Path, tid: &str) -> Result<Node, String> {
    let (entry, rest) = take_entry(root, tid)?;
    let folder = entry_dir(root, tid)?;
    // The index is a plain file anyone can edit: its folder and name are checked
    // like any other library path before anything moves.
    valid_name(&entry.name)?;
    let dest_dir = resolve(root, &entry.parent)?;
    fs::create_dir_all(&dest_dir).map_err(|e| trf("Can’t recreate folder {folder}: {error}", &[("folder", &entry.parent), ("error", &e.to_string())]))?;
    let name = unique_name(&dest_dir, &entry.name);
    let src = folder.join(&entry.name);
    fs::rename(&src, dest_dir.join(&name)).map_err(|e| trf("Can’t restore {name}: {error}", &[("name", &entry.name), ("error", &e.to_string())]))?;
    if let Err(err) = fs::remove_dir_all(&folder) {
        log::warn!("Could not remove the empty trash folder {tid}: {err}");
    }
    write_index(root, &rest)?;
    node_for(root, &join_rel(&entry.parent, &name))
}

pub fn purge(root: &Path, tid: &str) -> Result<(), String> {
    let (entry, rest) = take_entry(root, tid)?;
    let dir = entry_dir(root, tid)?;
    if dir.exists() {
        fs::remove_dir_all(&dir).map_err(|e| trf("Can’t delete {name}: {error}", &[("name", &name_of(&entry.name)), ("error", &e.to_string())]))?;
    }
    write_index(root, &rest)
}

pub fn empty_trash(root: &Path) -> Result<(), String> {
    let dir = trash_dir(root);
    if dir.exists() {
        fs::remove_dir_all(&dir).map_err(|e| trf("Can’t empty trash: {error}", &[("error", &e.to_string())]))?;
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

    #[test]
    fn a_damaged_index_is_rebuilt_from_the_trash_folders_and_kept_aside() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("Docs")).unwrap();
        fs::write(root.join("Docs/a.md"), "first").unwrap();
        fs::write(root.join("b.md"), "second").unwrap();
        let a = trash_node(root, "Docs/a.md").unwrap();
        let b = trash_node(root, "b.md").unwrap();
        fs::write(trash_dir(root).join(INDEX_FILE), "{ not json").unwrap();

        let listed = list_trash(root).unwrap();
        let mut names: Vec<&str> = listed.iter().map(|e| e.name.as_str()).collect();
        names.sort();
        assert_eq!(names, vec!["a.md", "b.md"]);
        let rebuilt_a = listed.iter().find(|e| e.tid == a.tid).unwrap();
        assert_eq!(rebuilt_a.kind, NodeKind::File);
        // The deletion time comes back from the id, to the millisecond.
        assert_eq!(rebuilt_a.deleted_ms, a.deleted_ms);
        let kept: Vec<String> = fs::read_dir(trash_dir(root)).unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .filter(|n| n.starts_with("index.damaged-")).collect();
        assert_eq!(kept.len(), 1, "the damaged index is kept, not deleted");

        // The original folder is unknown, so Put Back restores to the top level.
        let node = restore(root, &a.tid).unwrap();
        assert_eq!(node.id, "a.md");
        assert_eq!(fs::read_to_string(root.join("a.md")).unwrap(), "first");
        assert!(restore(root, &b.tid).is_ok());
    }

    #[test]
    fn a_missing_index_with_trashed_items_is_rebuilt() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("Folder")).unwrap();
        fs::write(root.join("Folder/x.md"), "x").unwrap();
        let entry = trash_node(root, "Folder").unwrap();
        fs::remove_file(trash_dir(root).join(INDEX_FILE)).unwrap();

        let listed = list_trash(root).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].tid, entry.tid);
        assert_eq!(listed[0].kind, NodeKind::Folder);
    }

    fn hand_edited_index(root: &Path, entry: serde_json::Value) {
        fs::create_dir_all(trash_dir(root)).unwrap();
        fs::write(trash_dir(root).join(INDEX_FILE), serde_json::json!([entry]).to_string()).unwrap();
    }

    fn entry_json(tid: &str, name: &str, parent: &str) -> serde_json::Value {
        serde_json::json!({ "tid": tid, "name": name, "kind": "file", "parent": parent, "original_rel": name, "deleted_ms": 1 })
    }

    #[test]
    fn purge_refuses_a_trash_id_that_climbs_out() {
        let outer = tempfile::tempdir().unwrap();
        let root = outer.path().join("lib");
        fs::create_dir_all(&root).unwrap();
        let victim = outer.path().join("victim");
        fs::create_dir_all(&victim).unwrap();
        fs::write(victim.join("keep.md"), "precious").unwrap();
        for tid in ["../../../victim", "../../victim", "..", "../..", "", ".hidden", "a/b", "a\\b", "index.json"] {
            hand_edited_index(&root, entry_json(tid, "x.md", ""));
            assert!(purge(&root, tid).is_err(), "{tid:?}");
            assert!(restore(&root, tid).is_err(), "{tid:?}");
        }
        assert!(victim.join("keep.md").exists());
        assert!(trash_dir(&root).join(INDEX_FILE).exists());
    }

    #[test]
    fn restore_refuses_a_hand_edited_name_or_folder_outside_the_library() {
        let outer = tempfile::tempdir().unwrap();
        let root = outer.path().join("lib");
        fs::create_dir_all(&root).unwrap();
        fs::write(root.join("a.md"), "a").unwrap();
        let entry = trash_node(&root, "a.md").unwrap();

        hand_edited_index(&root, entry_json(&entry.tid, "../../../../escaped.md", ""));
        assert!(restore(&root, &entry.tid).is_err());
        hand_edited_index(&root, entry_json(&entry.tid, "a.md", "../.."));
        assert!(restore(&root, &entry.tid).is_err());
        hand_edited_index(&root, entry_json(&entry.tid, "a.md", ".margin"));
        assert!(restore(&root, &entry.tid).is_err());
        assert!(!outer.path().join("a.md").exists());
        assert!(!outer.path().join("escaped.md").exists());
        assert!(trash_dir(&root).join(&entry.tid).join("a.md").exists(), "the item stays in the trash");

        hand_edited_index(&root, entry_json(&entry.tid, "a.md", ""));
        assert_eq!(restore(&root, &entry.tid).unwrap().id, "a.md");
    }

    #[test]
    fn a_trash_folder_that_is_a_symlink_is_never_followed() {
        let outer = tempfile::tempdir().unwrap();
        let root = outer.path().join("lib");
        fs::create_dir_all(trash_dir(&root)).unwrap();
        let elsewhere = outer.path().join("elsewhere");
        fs::create_dir_all(&elsewhere).unwrap();
        fs::write(elsewhere.join("x.md"), "not yours").unwrap();
        std::os::unix::fs::symlink(&elsewhere, trash_dir(&root).join("abc123")).unwrap();
        hand_edited_index(&root, entry_json("abc123", "x.md", ""));
        assert!(restore(&root, "abc123").is_err());
        assert!(!root.join("x.md").exists());
        assert!(elsewhere.join("x.md").exists());
    }

    #[test]
    fn deletion_time_decodes_from_the_trash_id() {
        assert_eq!(deleted_ms_from_tid(&format!("{}abc", base36(1_793_992_060_747))), Some(1_793_992_060_747));
        assert_eq!(deleted_ms_from_tid("x"), None);
    }
}

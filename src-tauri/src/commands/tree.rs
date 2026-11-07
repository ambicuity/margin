//! Library tree: walks the root and describes every visible file and folder.

use crate::i18n::trf;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use walkdir::{DirEntry, WalkDir};

use super::{name_of, parent_of, resolve};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum NodeKind {
    File,
    Folder,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Node {
    pub id: String,
    pub kind: NodeKind,
    pub name: String,
    pub parent: String,
    pub modified_ms: u64,
    pub created_ms: u64,
    pub size: u64,
}

/// True for dotfiles and `.margin`; the root itself (depth 0) is never hidden.
pub fn is_hidden(entry: &DirEntry) -> bool {
    entry.depth() > 0
        && entry
            .file_name()
            .to_str()
            .map(|n| n.starts_with('.'))
            .unwrap_or(true)
}

/// Depth-first walk of visible entries below `root`, siblings sorted by name.
pub fn visible_entries(root: &Path) -> impl Iterator<Item = walkdir::Result<DirEntry>> {
    WalkDir::new(root)
        .min_depth(1)
        .sort_by_file_name()
        .into_iter()
        .filter_entry(|e| !is_hidden(e))
}

/// Relative id of `path` under `root`, with `/` separators and no leading slash.
pub fn rel_of(root: &Path, path: &Path) -> Result<String, String> {
    let rel = path
        .strip_prefix(root)
        .map_err(|_| format!("{} is outside the library", path.display()))?;
    Ok(rel
        .components()
        .map(|c| c.as_os_str().to_string_lossy().into_owned())
        .collect::<Vec<_>>()
        .join("/"))
}

pub fn list_tree(root: &Path) -> Result<Vec<Node>, String> {
    visible_entries(root)
        .map(|entry| {
            let entry = entry.map_err(|e| trf("Can’t read library: {error}", &[("error", &e.to_string())]))?;
            node_from_path(root, entry.path())
        })
        .collect()
}

/// Describes the node at relative path `rel`.
pub fn node_for(root: &Path, rel: &str) -> Result<Node, String> {
    let path: PathBuf = resolve(root, rel)?;
    node_from_path(root, &path)
}

pub fn node_from_path(root: &Path, path: &Path) -> Result<Node, String> {
    let meta = std::fs::metadata(path).map_err(|e| trf("Can’t read {file}: {error}", &[("file", &path.display().to_string()), ("error", &e.to_string())]))?;
    let id = rel_of(root, path)?;
    let modified_ms = time_ms(meta.modified().ok());
    let created_ms = match time_ms(meta.created().ok()) {
        0 => modified_ms,
        ms => ms,
    };
    let kind = if meta.is_dir() { NodeKind::Folder } else { NodeKind::File };
    let size = if meta.is_dir() { 0 } else { meta.len() };
    Ok(Node { name: name_of(&id), parent: parent_of(&id), id, kind, modified_ms, created_ms, size })
}

fn time_ms(time: Option<SystemTime>) -> u64 {
    time.and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn lists_nested_folders_and_skips_dotfiles() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("A/B")).unwrap();
        fs::create_dir_all(root.join(".margin/trash")).unwrap();
        fs::write(root.join("A/B/c.md"), "hi").unwrap();
        fs::write(root.join("top.md"), "top").unwrap();
        fs::write(root.join(".DS_Store"), "x").unwrap();

        let nodes = list_tree(root).unwrap();

        let ids: Vec<&str> = nodes.iter().map(|n| n.id.as_str()).collect();
        assert_eq!(ids, vec!["A", "A/B", "A/B/c.md", "top.md"]);
        let b = nodes.iter().find(|n| n.id == "A/B").unwrap();
        assert_eq!(b.kind, NodeKind::Folder);
        assert_eq!(b.parent, "A");
        let top = nodes.iter().find(|n| n.id == "top.md").unwrap();
        assert_eq!(top.parent, "");
        assert_eq!(top.kind, NodeKind::File);
        assert_eq!(top.size, 3);
        assert!(top.modified_ms > 0);
    }
}

//! Per-root metadata in `.margin/meta.json`.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::MARGIN_DIR;

const META_FILE: &str = "meta.json";
const DEFAULT_SIDE_W: u32 = 220;
const DEFAULT_LIST_W: u32 = 300;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Meta {
    pub favorites: Vec<String>,
    pub tags: HashMap<String, Vec<String>>,
    pub goals: HashMap<String, u32>,
    pub tabs: Vec<String>,
    pub active: Option<String>,
    pub cwd: Option<String>,
    pub side_w: u32,
    pub list_w: u32,
}

impl Default for Meta {
    fn default() -> Self {
        Meta {
            favorites: Vec::new(),
            tags: HashMap::new(),
            goals: HashMap::new(),
            tabs: Vec::new(),
            active: None,
            cwd: None,
            side_w: DEFAULT_SIDE_W,
            list_w: DEFAULT_LIST_W,
        }
    }
}

fn meta_path(root: &Path) -> PathBuf {
    root.join(MARGIN_DIR).join(META_FILE)
}

pub fn read_meta(root: &Path) -> Result<Meta, String> {
    let path = meta_path(root);
    if !path.exists() {
        return Ok(Meta::default());
    }
    let text = fs::read_to_string(&path).map_err(|e| format!("Can’t read metadata: {e}"))?;
    serde_json::from_str(&text).map_err(|e| format!("Metadata is damaged: {e}"))
}

pub fn write_meta(root: &Path, meta: &Meta) -> Result<(), String> {
    let path = meta_path(root);
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| format!("Can’t create .margin: {e}"))?;
    }
    let text = serde_json::to_string_pretty(meta).map_err(|e| e.to_string())?;
    fs::write(&path, text).map_err(|e| format!("Can’t write metadata: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn meta_round_trip() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let mut meta = Meta::default();
        meta.favorites.push("Welcome.md".into());
        meta.tags.insert("a.md".into(), vec!["draft".into()]);
        meta.goals.insert("a.md".into(), 500);
        meta.tabs = vec!["a.md".into()];
        meta.active = Some("a.md".into());

        write_meta(root, &meta).unwrap();
        let back = read_meta(root).unwrap();

        assert_eq!(back, meta);
    }

    #[test]
    fn missing_meta_uses_defaults() {
        let dir = tempfile::tempdir().unwrap();
        let meta = read_meta(dir.path()).unwrap();
        assert_eq!(meta.side_w, 220);
        assert_eq!(meta.list_w, 300);
        assert!(meta.favorites.is_empty());
    }
}

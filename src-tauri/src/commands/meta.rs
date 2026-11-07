//! Per-root metadata in `.margin/meta.json`.

use crate::i18n::trf;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::atomic::write_atomic;
use super::{MARGIN_DIR, aside_path, now_ms};

const META_FILE: &str = "meta.json";
const DEFAULT_SIDE_W: u32 = 220;
const DEFAULT_LIST_W: u32 = 300;

/// A saved search shown under Smart Folders (the query uses the library's search language).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SmartFolder {
    pub name: String,
    pub query: String,
}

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
    pub smart_folders: Vec<SmartFolder>,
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
            smart_folders: Vec::new(),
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
    let text = fs::read_to_string(&path).map_err(|e| trf("Can’t read metadata: {error}", &[("error", &e.to_string())]))?;
    match serde_json::from_str(&text) {
        Ok(meta) => Ok(meta),
        Err(_) => {
            // Keep the damaged copy for inspection and start fresh rather than refuse to open.
            let aside = aside_path(&path, &format!("damaged-{}", now_ms()));
            if let Err(err) = fs::rename(&path, &aside) {
                log::warn!("Could not keep the damaged metadata aside: {err}");
            }
            Ok(Meta::default())
        }
    }
}

pub fn write_meta(root: &Path, meta: &Meta) -> Result<(), String> {
    let path = meta_path(root);
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| trf("Can’t create .margin: {error}", &[("error", &e.to_string())]))?;
    }
    let text = serde_json::to_string_pretty(meta).map_err(|e| e.to_string())?;
    write_atomic(&path, text.as_bytes()).map_err(|e| trf("Can’t write metadata: {error}", &[("error", &e.to_string())]))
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
        meta.smart_folders.push(SmartFolder { name: "Open tasks".into(), query: "[ ] -#done".into() });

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

    #[test]
    fn meta_written_before_smart_folders_still_reads() {
        let dir = tempfile::tempdir().unwrap();
        let margin = dir.path().join(MARGIN_DIR);
        fs::create_dir_all(&margin).unwrap();
        fs::write(margin.join(META_FILE), r#"{"favorites":["a.md"],"side_w":250}"#).unwrap();
        let meta = read_meta(dir.path()).unwrap();
        assert_eq!(meta.favorites, vec!["a.md".to_string()]);
        assert_eq!(meta.side_w, 250);
        assert!(meta.smart_folders.is_empty());
    }

    #[test]
    fn damaged_meta_falls_back_to_defaults_and_keeps_a_copy() {
        let dir = tempfile::tempdir().unwrap();
        let margin = dir.path().join(MARGIN_DIR);
        fs::create_dir_all(&margin).unwrap();
        fs::write(margin.join(META_FILE), "{\"favorites\": [").unwrap();
        let meta = read_meta(dir.path()).unwrap();
        assert!(meta.favorites.is_empty());
        let kept = fs::read_dir(&margin).unwrap().filter_map(|e| e.ok())
            .any(|e| e.file_name().to_string_lossy().starts_with("meta.damaged-"));
        assert!(kept);
    }

    #[test]
    fn two_damaged_copies_in_the_same_millisecond_are_both_kept() {
        let dir = tempfile::tempdir().unwrap();
        let margin = dir.path().join(MARGIN_DIR);
        fs::create_dir_all(&margin).unwrap();
        for text in ["first {", "second {", "third {"] {
            fs::write(margin.join(META_FILE), text).unwrap();
            // Pretend each damaged copy was already set aside this very millisecond.
            let now = now_ms();
            for ms in [now, now + 1] {
                let taken = margin.join(format!("meta.damaged-{ms}.json"));
                if !taken.exists() {
                    fs::write(&taken, "earlier").unwrap();
                }
            }
            read_meta(dir.path()).unwrap();
        }
        let kept: Vec<String> = fs::read_dir(&margin).unwrap().filter_map(|e| e.ok())
            .filter(|e| e.file_name().to_string_lossy().starts_with("meta.damaged-"))
            .map(|e| fs::read_to_string(e.path()).unwrap())
            .collect();
        for text in ["first {", "second {", "third {"] {
            assert!(kept.iter().any(|k| k == text), "{text} was overwritten: {kept:?}");
        }
    }
}

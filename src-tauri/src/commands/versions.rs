//! Text snapshots under `.margin/versions/<percent-encoded rel>/<ms>.md`, newest 40 kept.
//! History follows a document through renames and moves (`move_history`).

use crate::i18n::trf;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use regex::Regex;
use serde::{Deserialize, Serialize};

use super::{MARGIN_DIR, now_ms, resolve};

pub const MAX_VERSIONS: usize = 40;
const WORD_PATTERN: &str = "[A-Za-z][A-Za-z’'-]*";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Version {
    pub ms: u64,
    pub words: u32,
}

pub fn count_words(text: &str) -> u32 {
    static WORD: OnceLock<Regex> = OnceLock::new();
    let re = WORD.get_or_init(|| Regex::new(WORD_PATTERN).expect("valid word regex"));
    re.find_iter(text).count() as u32
}

fn versions_root(root: &Path) -> PathBuf {
    root.join(MARGIN_DIR).join("versions")
}

/// Reversible folder name for a document id: `%` and `/` are percent-encoded,
/// so `a/b.md` and a root file literally named `a__b.md` never share history.
pub fn encode_key(rel: &str) -> String {
    rel.replace('%', "%25").replace('/', "%2F")
}

pub fn decode_key(key: &str) -> String {
    key.replace("%2F", "/").replace("%25", "%")
}

fn versions_dir(root: &Path, rel: &str) -> Result<PathBuf, String> {
    resolve(root, rel)?;
    let dir = versions_root(root).join(encode_key(rel));
    let legacy = versions_root(root).join(rel.replace('/', "__"));
    if !dir.exists() && rel.contains('/') && legacy.is_dir() {
        // Adopt history written by the first build, which joined segments with `__`.
        let _ = fs::rename(&legacy, &dir);
    }
    Ok(dir)
}

/// Moves the history of `old_rel` (a file, or every file inside a folder) to `new_rel`.
pub fn move_history(root: &Path, old_rel: &str, new_rel: &str) -> Result<(), String> {
    let base = versions_root(root);
    let Ok(entries) = fs::read_dir(&base) else { return Ok(()) };
    let prefix = format!("{old_rel}/");
    for entry in entries.filter_map(|e| e.ok()) {
        let key = decode_key(&entry.file_name().to_string_lossy());
        let moved = if key == old_rel {
            new_rel.to_string()
        } else if let Some(rest) = key.strip_prefix(&prefix) {
            format!("{new_rel}/{rest}")
        } else {
            continue;
        };
        fs::rename(entry.path(), base.join(encode_key(&moved)))
            .map_err(|e| format!("Can’t move version history: {e}"))?;
    }
    Ok(())
}

fn version_file(dir: &Path, ms: u64) -> PathBuf {
    dir.join(format!("{ms}.md"))
}

/// Milliseconds stored for a document, newest first.
fn stored_ms(dir: &Path) -> Result<Vec<u64>, String> {
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let entries = fs::read_dir(dir).map_err(|e| trf("Can’t read versions: {error}", &[("error", &e.to_string())]))?;
    let mut all: Vec<u64> = entries
        .filter_map(|e| e.ok())
        .filter_map(|e| e.path().file_stem()?.to_str()?.parse().ok())
        .collect();
    all.sort_unstable_by(|a, b| b.cmp(a));
    Ok(all)
}

pub fn snapshot(root: &Path, rel: &str, text: &str) -> Result<u64, String> {
    snapshot_at(root, rel, text, now_ms())
}

/// Writes a snapshot stamped `ms` (bumped if taken) and prunes beyond `MAX_VERSIONS`.
pub fn snapshot_at(root: &Path, rel: &str, text: &str, ms: u64) -> Result<u64, String> {
    let dir = versions_dir(root, rel)?;
    fs::create_dir_all(&dir).map_err(|e| trf("Can’t create versions folder: {error}", &[("error", &e.to_string())]))?;
    let ms = (ms..).find(|m| !version_file(&dir, *m).exists()).unwrap_or(ms);
    fs::write(version_file(&dir, ms), text).map_err(|e| trf("Can’t write version: {error}", &[("error", &e.to_string())]))?;
    for old in stored_ms(&dir)?.into_iter().skip(MAX_VERSIONS) {
        fs::remove_file(version_file(&dir, old)).map_err(|e| trf("Can’t prune version: {error}", &[("error", &e.to_string())]))?;
    }
    Ok(ms)
}

pub fn list_versions(root: &Path, rel: &str) -> Result<Vec<Version>, String> {
    let dir = versions_dir(root, rel)?;
    stored_ms(&dir)?
        .into_iter()
        .map(|ms| {
            let text = fs::read_to_string(version_file(&dir, ms)).map_err(|e| trf("Can’t read version: {error}", &[("error", &e.to_string())]))?;
            Ok(Version { ms, words: count_words(&text) })
        })
        .collect()
}

pub fn read_version(root: &Path, rel: &str, ms: u64) -> Result<String, String> {
    let path = version_file(&versions_dir(root, rel)?, ms);
    fs::read_to_string(&path).map_err(|e| trf("That version is gone: {error}", &[("error", &e.to_string())]))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions_capped_at_forty() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        for i in 0..45u64 {
            snapshot_at(root, "Docs/a.md", &format!("word {i}"), 1_000 + i).unwrap();
        }

        let list = list_versions(root, "Docs/a.md").unwrap();
        assert_eq!(list.len(), MAX_VERSIONS);
        assert_eq!(list[0].ms, 1_044);
        assert_eq!(list[0].words, 1);
        assert_eq!(read_version(root, "Docs/a.md", 1_044).unwrap(), "word 44");
        assert!(read_version(root, "Docs/a.md", 1_000).is_err());
    }

    #[test]
    fn counts_words_like_the_prototype() {
        assert_eq!(count_words("Don’t worry—it's fine, 123 go"), 5);
    }

    #[test]
    fn similar_names_keep_separate_histories() {
        let dir = tempfile::tempdir().unwrap();
        fs::create_dir_all(dir.path().join("a")).unwrap();
        snapshot_at(dir.path(), "a/b.md", "nested", 1).unwrap();
        snapshot_at(dir.path(), "a__b.md", "flat", 2).unwrap();
        assert_eq!(list_versions(dir.path(), "a/b.md").unwrap().len(), 1);
        assert_eq!(list_versions(dir.path(), "a__b.md").unwrap().len(), 1);
    }

    #[test]
    fn history_follows_renamed_files_and_folders() {
        let dir = tempfile::tempdir().unwrap();
        snapshot_at(dir.path(), "Drafts/x.md", "one", 1).unwrap();
        snapshot_at(dir.path(), "y.md", "two", 2).unwrap();
        move_history(dir.path(), "Drafts", "Final").unwrap();
        move_history(dir.path(), "y.md", "z.md").unwrap();
        assert_eq!(read_version(dir.path(), "Final/x.md", 1).unwrap(), "one");
        assert_eq!(read_version(dir.path(), "z.md", 2).unwrap(), "two");
        assert!(list_versions(dir.path(), "y.md").unwrap().is_empty());
    }
}

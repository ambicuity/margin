//! Text snapshots under `.margin/versions/<rel with / as __>/<ms>.md`, newest 40 kept.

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

fn versions_dir(root: &Path, rel: &str) -> Result<PathBuf, String> {
    resolve(root, rel)?;
    Ok(root.join(MARGIN_DIR).join("versions").join(rel.replace('/', "__")))
}

fn version_file(dir: &Path, ms: u64) -> PathBuf {
    dir.join(format!("{ms}.md"))
}

/// Milliseconds stored for a document, newest first.
fn stored_ms(dir: &Path) -> Result<Vec<u64>, String> {
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let entries = fs::read_dir(dir).map_err(|e| format!("Can’t read versions: {e}"))?;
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
    fs::create_dir_all(&dir).map_err(|e| format!("Can’t create versions folder: {e}"))?;
    let ms = (ms..).find(|m| !version_file(&dir, *m).exists()).unwrap_or(ms);
    fs::write(version_file(&dir, ms), text).map_err(|e| format!("Can’t write version: {e}"))?;
    for old in stored_ms(&dir)?.into_iter().skip(MAX_VERSIONS) {
        fs::remove_file(version_file(&dir, old)).map_err(|e| format!("Can’t prune version: {e}"))?;
    }
    Ok(ms)
}

pub fn list_versions(root: &Path, rel: &str) -> Result<Vec<Version>, String> {
    let dir = versions_dir(root, rel)?;
    stored_ms(&dir)?
        .into_iter()
        .map(|ms| {
            let text = fs::read_to_string(version_file(&dir, ms)).map_err(|e| format!("Can’t read version: {e}"))?;
            Ok(Version { ms, words: count_words(&text) })
        })
        .collect()
}

pub fn read_version(root: &Path, rel: &str, ms: u64) -> Result<String, String> {
    let path = version_file(&versions_dir(root, rel)?, ms);
    fs::read_to_string(&path).map_err(|e| format!("That version is gone: {e}"))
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
}

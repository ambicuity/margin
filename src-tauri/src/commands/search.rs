//! Case-insensitive substring search over `.md`, `.txt` and `.csv` files.

use crate::i18n::trf;
use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::tree::{rel_of, visible_entries};

const SNIPPET_CHARS: usize = 160;
const SEARCHABLE_EXTENSIONS: [&str; 3] = ["md", "txt", "csv"];

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Hit {
    pub rel: String,
    pub line: u32,
    pub snippet: String,
}

fn is_searchable(path: &Path) -> bool {
    path.is_file()
        && path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| SEARCHABLE_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
            .unwrap_or(false)
}

fn snippet(line: &str) -> String {
    line.trim().chars().take(SNIPPET_CHARS).collect()
}

fn hits_in(rel: &str, text: &str, needle: &str, remaining: usize) -> Vec<Hit> {
    text.lines()
        .enumerate()
        .filter(|(_, line)| line.to_lowercase().contains(needle))
        .take(remaining)
        .map(|(i, line)| Hit { rel: rel.to_string(), line: i as u32 + 1, snippet: snippet(line) })
        .collect()
}

pub fn search(root: &Path, query: &str, limit: usize) -> Result<Vec<Hit>, String> {
    let needle = query.trim().to_lowercase();
    if needle.is_empty() || limit == 0 {
        return Ok(Vec::new());
    }
    let mut hits: Vec<Hit> = Vec::new();
    for entry in visible_entries(root) {
        let entry = entry.map_err(|e| trf("Can’t read library: {error}", &[("error", &e.to_string())]))?;
        if !is_searchable(entry.path()) {
            continue;
        }
        let rel = rel_of(root, entry.path())?;
        let bytes = fs::read(entry.path()).map_err(|e| trf("Can’t read {file}: {error}", &[("file", &rel), ("error", &e.to_string())]))?;
        let text = String::from_utf8_lossy(&bytes);
        hits.extend(hits_in(&rel, &text, &needle, limit - hits.len()));
        if hits.len() >= limit {
            break;
        }
    }
    Ok(hits)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn finds_a_line_case_insensitively() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("Docs")).unwrap();
        fs::write(root.join("Docs/a.md"), "first\n  Hello World  \nlast").unwrap();
        fs::write(root.join("b.txt"), "no match").unwrap();
        fs::write(root.join("c.png"), "hello binary").unwrap();

        let hits = search(root, "hello", 10).unwrap();

        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].rel, "Docs/a.md");
        assert_eq!(hits[0].line, 2);
        assert_eq!(hits[0].snippet, "Hello World");
    }

    #[test]
    fn stops_at_limit_and_ignores_empty_query() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::write(root.join("a.md"), "x\nx\nx").unwrap();
        assert_eq!(search(root, "x", 2).unwrap().len(), 2);
        assert!(search(root, "  ", 2).unwrap().is_empty());
    }
}

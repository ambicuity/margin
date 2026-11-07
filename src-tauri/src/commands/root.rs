//! Library root selection, persisted as `root.txt` in the app config dir.

use crate::i18n::trf;
use std::fs;
use std::path::{Path, PathBuf};

use super::seed::seed;

const ROOT_FILE: &str = "root.txt";
const DEFAULT_FOLDER: &str = "Margin";

/// `~/Documents/Margin`, falling back to the home directory when Documents is unknown.
pub fn default_root() -> PathBuf {
    dirs::document_dir()
        .or_else(|| dirs::home_dir().map(|home| home.join("Documents")))
        .unwrap_or_else(|| PathBuf::from("."))
        .join(DEFAULT_FOLDER)
}

/// Returns the persisted root, or the default; creates and seeds it when empty.
pub fn load_root(config_dir: &Path) -> Result<PathBuf, String> {
    let stored = fs::read_to_string(config_dir.join(ROOT_FILE))
        .ok()
        .map(|s| PathBuf::from(s.trim()))
        .filter(|p| p.is_dir());
    let root = stored.unwrap_or_else(default_root);
    ensure_library(&root)?;
    Ok(root)
}

/// Validates `path`, persists it, and seeds it when it has no visible files.
pub fn set_root(config_dir: &Path, path: &str) -> Result<PathBuf, String> {
    let root = PathBuf::from(path.trim());
    if !root.is_dir() {
        return Err(trf("“{path}” is not a folder", &[("path", path)]));
    }
    ensure_library(&root)?;
    fs::create_dir_all(config_dir).map_err(|e| trf("Can’t create settings folder: {error}", &[("error", &e.to_string())]))?;
    fs::write(config_dir.join(ROOT_FILE), root.to_string_lossy().as_bytes())
        .map_err(|e| trf("Can’t remember library location: {error}", &[("error", &e.to_string())]))?;
    Ok(root)
}

fn ensure_library(root: &Path) -> Result<(), String> {
    fs::create_dir_all(root).map_err(|e| trf("Can’t create {folder}: {error}", &[("folder", &root.display().to_string()), ("error", &e.to_string())]))?;
    if is_visibly_empty(root)? {
        seed(root)?;
    }
    Ok(())
}

/// True when the folder holds nothing but dotfiles (e.g. `.DS_Store`, `.margin`).
fn is_visibly_empty(root: &Path) -> Result<bool, String> {
    let entries = fs::read_dir(root).map_err(|e| trf("Can’t read {folder}: {error}", &[("folder", &root.display().to_string()), ("error", &e.to_string())]))?;
    for entry in entries {
        let entry = entry.map_err(|e| trf("Can’t read {folder}: {error}", &[("folder", &root.display().to_string()), ("error", &e.to_string())]))?;
        if !entry.file_name().to_string_lossy().starts_with('.') {
            return Ok(false);
        }
    }
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn set_root_persists_and_seeds_empty_dir() {
        let config = tempfile::tempdir().unwrap();
        let lib = tempfile::tempdir().unwrap();

        let chosen = set_root(config.path(), lib.path().to_str().unwrap()).unwrap();

        assert_eq!(chosen, lib.path().to_path_buf());
        assert!(lib.path().join("Welcome.md").exists());
        assert_eq!(load_root(config.path()).unwrap(), lib.path().to_path_buf());
    }

    #[test]
    fn set_root_rejects_missing_dir() {
        let config = tempfile::tempdir().unwrap();
        assert!(set_root(config.path(), "/definitely/not/here").is_err());
    }
}

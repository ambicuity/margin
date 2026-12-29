//! Library root selection, persisted as `root.txt` in the app config dir.

use crate::i18n::trf;
use std::fs;
use std::path::{Path, PathBuf};

use super::atomic::write_atomic;
use super::seed::seed;

const ROOT_FILE: &str = "root.txt";
const DEFAULT_FOLDER: &str = "Margin";

/// `~/Documents/Margin` (in the Mac App Store build, inside the app's container), falling back to the home directory when Documents is unknown.
pub fn default_root() -> PathBuf {
    dirs::document_dir()
        .or_else(|| dirs::home_dir().map(|home| home.join("Documents")))
        .unwrap_or_else(|| PathBuf::from("."))
        .join(DEFAULT_FOLDER)
}

/// The remembered library, while its folder exists. In the sandbox it must also open: without
/// its bookmark (library_folder.rs) the folder is visible but shut, and Margin would be stuck on it.
fn stored_root(config_dir: &Path, sandboxed: bool) -> Option<PathBuf> {
    fs::read_to_string(config_dir.join(ROOT_FILE))
        .ok()
        .map(|s| PathBuf::from(s.trim()))
        .filter(|p| p.is_dir() && (!sandboxed || fs::read_dir(p).is_ok()))
}

/// Returns the persisted root, or the default; creates and seeds it when empty.
pub fn load_root(config_dir: &Path) -> Result<PathBuf, String> {
    let root = stored_root(config_dir, crate::library_folder::is_sandboxed()).unwrap_or_else(default_root);
    ensure_library(&root)?;
    Ok(root)
}

/// Validates `path`, persists it, and seeds it when it has no visible files.
pub fn set_root(config_dir: &Path, path: &str) -> Result<PathBuf, String> {
    set_root_after(config_dir, path, || Ok(()))
}

/// `set_root`, with a step that must succeed before the library changes (keeping its bookmark).
pub fn set_root_after(config_dir: &Path, path: &str, keep: impl FnOnce() -> Result<(), String>) -> Result<PathBuf, String> {
    let root = PathBuf::from(path.trim());
    if !root.is_dir() {
        return Err(trf("“{path}” is not a folder", &[("path", path)]));
    }
    ensure_library(&root)?;
    fs::create_dir_all(config_dir).map_err(|e| trf("Can’t create settings folder: {error}", &[("error", &e.to_string())]))?;
    keep()?;
    write_atomic(&config_dir.join(ROOT_FILE), root.to_string_lossy().as_bytes())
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

    #[cfg(unix)]
    #[test]
    fn a_sandboxed_app_leaves_a_library_it_may_no_longer_open() {
        use std::os::unix::fs::PermissionsExt;
        let config = tempfile::tempdir().unwrap();
        let lib = tempfile::tempdir().unwrap();
        fs::write(config.path().join(ROOT_FILE), lib.path().to_str().unwrap()).unwrap();
        fs::set_permissions(lib.path(), fs::Permissions::from_mode(0o000)).unwrap();

        let sandboxed = stored_root(config.path(), true);
        let ordinary = stored_root(config.path(), false);

        fs::set_permissions(lib.path(), fs::Permissions::from_mode(0o755)).unwrap();
        assert_eq!(sandboxed, None);
        // Outside the sandbox the error is shown instead: the folder's permissions are the user's to fix.
        assert_eq!(ordinary, Some(lib.path().to_path_buf()));
        assert_eq!(stored_root(config.path(), true), Some(lib.path().to_path_buf()));
    }

    #[test]
    fn a_library_that_cannot_be_kept_leaves_the_last_one_in_place() {
        let config = tempfile::tempdir().unwrap();
        let last = tempfile::tempdir().unwrap();
        let next = tempfile::tempdir().unwrap();
        set_root(config.path(), last.path().to_str().unwrap()).unwrap();

        let changed = set_root_after(config.path(), next.path().to_str().unwrap(), || Err("disk full".into()));

        assert_eq!(changed, Err("disk full".to_string()));
        assert_eq!(load_root(config.path()).unwrap(), last.path().to_path_buf());
    }

    #[test]
    fn set_root_rejects_missing_dir() {
        let config = tempfile::tempdir().unwrap();
        assert!(set_root(config.path(), "/definitely/not/here").is_err());
    }
}

//! Tauri command surface. Pure logic lives in the submodules and takes a
//! `root: &Path`; the `#[tauri::command]` wrappers here resolve the root and
//! delegate so every module stays unit-testable without Tauri.

pub mod archive;
pub mod atomic;
pub mod authors;
pub mod files;
pub mod meta;
pub mod root;
pub mod search;
pub mod seed;
pub mod templates;
pub mod trash;
pub mod tree;
pub mod versions;

use crate::i18n::{tr, trf};
use crate::lock::refuse_if_locked;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Manager};

use meta::Meta;
use search::Hit;
use trash::TrashEntry;
use tree::Node;
use versions::Version;

/// Hidden per-root folder holding meta, versions and trash.
pub const MARGIN_DIR: &str = ".margin";

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Joins a relative id onto the root. Rejects `..`, empty segments, the
/// private `.margin` folder, and symlinks that lead outside the root.
pub fn resolve(root: &Path, rel: &str) -> Result<PathBuf, String> {
    let rel = rel.trim_matches('/');
    if rel.is_empty() {
        return Ok(root.to_path_buf());
    }
    let is_bad = |part: &str| part.is_empty() || part == "." || part == "..";
    if rel.split('/').any(is_bad) || rel.split('/').next() == Some(MARGIN_DIR) {
        return Err(trf("Invalid path “{file}”", &[("file", rel)]));
    }
    let path = root.join(rel);
    if escapes_root(root, &path) {
        return Err(trf("“{file}” points outside the library", &[("file", rel)]));
    }
    Ok(path)
}

/// True when the deepest existing ancestor of `path` resolves outside `root`,
/// or when that can't be established (fails closed). A dangling symlink counts
/// as existing, so it can't be used to create a file outside the root.
pub(crate) fn escapes_root(root: &Path, path: &Path) -> bool {
    let Ok(root) = root.canonicalize() else { return true };
    let existing = path.ancestors().find(|p| fs::symlink_metadata(p).is_ok());
    match existing.map(Path::canonicalize) {
        Some(Ok(real)) => !real.starts_with(&root),
        _ => true,
    }
}

/// Re-checks `path` right before writing to it: a folder could have been
/// swapped for a symlink since `resolve` ran.
pub(crate) fn still_inside(root: &Path, path: &Path, rel: &str) -> Result<(), String> {
    if escapes_root(root, path) {
        return Err(trf("“{file}” points outside the library", &[("file", rel)]));
    }
    Ok(())
}

/// A free name next to `path` for keeping a damaged file aside:
/// `<stem>.<label>.<ext>`, then `<stem>.<label>-2.<ext>`, ... (never overwrites).
pub(crate) fn aside_path(path: &Path, label: &str) -> PathBuf {
    let stem = path.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    let ext = path.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
    let candidate = |n: u32| {
        let suffix = if n < 2 { String::new() } else { format!("-{n}") };
        path.with_file_name(format!("{stem}.{label}{suffix}{ext}"))
    };
    (1..u32::MAX)
        .map(candidate)
        .find(|p| fs::symlink_metadata(p).is_err())
        .unwrap_or_else(|| candidate(u32::MAX))
}

pub fn join_rel(parent: &str, name: &str) -> String {
    if parent.is_empty() { name.to_string() } else { format!("{parent}/{name}") }
}

pub fn parent_of(rel: &str) -> String {
    rel.rsplit_once('/').map(|(p, _)| p.to_string()).unwrap_or_default()
}

pub fn name_of(rel: &str) -> String {
    rel.rsplit('/').next().unwrap_or(rel).to_string()
}

/// A file or folder name: non-empty, no separators, not hidden.
pub fn valid_name(name: &str) -> Result<(), String> {
    let trimmed = name.trim();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        return Err(tr("Name can’t be empty"));
    }
    if name.contains('/') || name.contains('\\') || name.starts_with('.') {
        return Err(trf("“{name}” isn’t a valid name", &[("name", name)]));
    }
    Ok(())
}

fn config_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_config_dir().map_err(|e| trf("Can’t find settings folder: {error}", &[("error", &e.to_string())]))
}

pub(crate) fn current_root(app: &AppHandle) -> Result<PathBuf, String> {
    root::load_root(&config_dir(app)?)
}

fn to_string(path: PathBuf) -> String {
    path.to_string_lossy().into_owned()
}

#[tauri::command]
pub fn get_root(app: AppHandle) -> Result<String, String> {
    let root = current_root(&app)?;
    allow_images(&app, &root);
    crate::watch::watch(&app, &root);
    // On a phone, its own library (not a folder picked in Files, which a Mac may share) gets the phone's Welcome.
    let swap_for_phone = cfg!(mobile) && root == root::default_root();
    if let Err(err) = seed::refresh_unedited_samples(&root, swap_for_phone) {
        log::warn!("{err}");
    }
    Ok(to_string(root))
}

/// Lets the preview load images from the library, wherever the user keeps it.
fn allow_images(app: &AppHandle, root: &Path) {
    if let Err(err) = app.asset_protocol_scope().allow_directory(root, true) {
        log::warn!("Could not allow images from {}: {err}", root.display());
    }
}

#[tauri::command]
pub fn set_root(app: AppHandle, path: String) -> Result<String, String> {
    // Made first: a library the sandbox won't reopen at the next launch is refused now.
    let bookmark = crate::library_folder::bookmark_chosen(Path::new(path.trim()))?;
    let root = root::set_root_after(&config_dir(&app)?, &path, || match &bookmark {
        Some(bookmark) => crate::library_folder::keep_chosen(&app, bookmark),
        None => Ok(()),
    })?;
    allow_images(&app, &root);
    crate::watch::watch(&app, &root);
    Ok(to_string(root))
}

#[tauri::command]
pub fn list_tree(app: AppHandle) -> Result<Vec<Node>, String> {
    refuse_if_locked()?;
    tree::list_tree(&current_root(&app)?)
}

#[tauri::command]
pub fn read_file(app: AppHandle, rel: String) -> Result<String, String> {
    refuse_if_locked()?;
    files::read_file(&current_root(&app)?, &rel)
}

#[derive(serde::Serialize)]
pub struct Stamped {
    text: String,
    mtime_ms: u64,
}

#[tauri::command]
pub fn read_file_stamped(app: AppHandle, rel: String) -> Result<Stamped, String> {
    refuse_if_locked()?;
    let (text, mtime_ms) = files::read_file_stamped(&current_root(&app)?, &rel)?;
    Ok(Stamped { text, mtime_ms })
}

/// Modification time of a document, or None when it no longer exists.
#[tauri::command]
pub fn stat_file(app: AppHandle, rel: String) -> Result<Option<u64>, String> {
    refuse_if_locked()?;
    Ok(files::mtime_ms(&resolve(&current_root(&app)?, &rel)?))
}

#[tauri::command]
pub fn write_file(app: AppHandle, rel: String, text: String, expected_ms: Option<u64>) -> Result<u64, String> {
    refuse_if_locked()?;
    files::write_checked(&current_root(&app)?, &rel, &text, expected_ms)
}

#[tauri::command]
pub fn create_file(app: AppHandle, parent: String, name: String) -> Result<Node, String> {
    refuse_if_locked()?;
    files::create_file(&current_root(&app)?, &parent, &name)
}

#[tauri::command]
pub fn create_folder(app: AppHandle, parent: String, name: String) -> Result<Node, String> {
    refuse_if_locked()?;
    files::create_folder(&current_root(&app)?, &parent, &name)
}

#[tauri::command]
pub fn rename(app: AppHandle, rel: String, new_name: String) -> Result<Node, String> {
    refuse_if_locked()?;
    files::rename(&current_root(&app)?, &rel, &new_name)
}

#[tauri::command]
pub fn move_node(app: AppHandle, rel: String, new_parent: String) -> Result<Node, String> {
    refuse_if_locked()?;
    files::move_node(&current_root(&app)?, &rel, &new_parent)
}

#[tauri::command]
pub fn trash_node(app: AppHandle, rel: String) -> Result<TrashEntry, String> {
    refuse_if_locked()?;
    trash::trash_node(&current_root(&app)?, &rel)
}

#[tauri::command]
pub fn list_trash(app: AppHandle) -> Result<Vec<TrashEntry>, String> {
    refuse_if_locked()?;
    trash::list_trash(&current_root(&app)?)
}

#[tauri::command]
pub fn restore(app: AppHandle, tid: String) -> Result<Node, String> {
    refuse_if_locked()?;
    trash::restore(&current_root(&app)?, &tid)
}

#[tauri::command]
pub fn purge(app: AppHandle, tid: String) -> Result<(), String> {
    refuse_if_locked()?;
    trash::purge(&current_root(&app)?, &tid)
}

#[tauri::command]
pub fn empty_trash(app: AppHandle) -> Result<(), String> {
    refuse_if_locked()?;
    trash::empty_trash(&current_root(&app)?)
}

#[tauri::command]
pub fn snapshot(app: AppHandle, rel: String, text: String) -> Result<u64, String> {
    refuse_if_locked()?;
    versions::snapshot(&current_root(&app)?, &rel, &text)
}

#[tauri::command]
pub fn list_versions(app: AppHandle, rel: String) -> Result<Vec<Version>, String> {
    refuse_if_locked()?;
    versions::list_versions(&current_root(&app)?, &rel)
}

#[tauri::command]
pub fn read_version(app: AppHandle, rel: String, ms: u64) -> Result<String, String> {
    refuse_if_locked()?;
    versions::read_version(&current_root(&app)?, &rel, ms)
}

#[tauri::command]
pub fn read_meta(app: AppHandle) -> Result<Meta, String> {
    refuse_if_locked()?;
    meta::read_meta(&current_root(&app)?)
}

#[tauri::command]
pub fn write_meta(app: AppHandle, meta: Meta) -> Result<(), String> {
    refuse_if_locked()?;
    meta::write_meta(&current_root(&app)?, &meta)
}

#[tauri::command]
pub fn search(app: AppHandle, query: String, limit: usize) -> Result<Vec<Hit>, String> {
    refuse_if_locked()?;
    search::search(&current_root(&app)?, &query, limit)
}

#[tauri::command]
pub fn import_image(app: AppHandle, src_abs: String, parent: String) -> Result<String, String> {
    refuse_if_locked()?;
    files::import_image(&current_root(&app)?, &src_abs, &parent)
}

#[tauri::command]
pub fn save_bytes(abs_path: String, bytes: Vec<u8>) -> Result<(), String> {
    refuse_if_locked()?;
    files::save_bytes(&abs_path, &bytes)
}

/// Writes the whole library to a .zip at `dest` (the Mac's save panel); on
/// iPhone and iPad (`dest` none) it goes to the share sheet. Returns the file count.
#[tauri::command]
pub fn archive_library(app: AppHandle, window: tauri::WebviewWindow, name: String, dest: Option<String>) -> Result<usize, String> {
    refuse_if_locked()?;
    valid_name(&name)?;
    let root = current_root(&app)?;
    match dest {
        Some(dest) => archive::archive_to(&root, Path::new(&dest)),
        None => {
            let path = crate::share::stage(&std::env::temp_dir(), &name, &[])?;
            let count = archive::archive_to(&root, &path)?;
            crate::share::present_file(&window, &path)?;
            Ok(count)
        }
    }
}

/// Unpacks a library archive into a new "Restored …" folder; returns its library-relative name.
#[tauri::command]
pub fn restore_archive(app: AppHandle, path: String) -> Result<String, String> {
    refuse_if_locked()?;
    archive::restore(&current_root(&app)?, Path::new(&path))
}

#[tauri::command]
pub fn seed(app: AppHandle) -> Result<(), String> {
    refuse_if_locked()?;
    seed::seed(&current_root(&app)?)
}

/// Exits after the frontend has saved pending edits (see the custom Quit menu item).
#[tauri::command]
pub fn quit_app(app: AppHandle) {
    app.exit(0);
}


#[tauri::command]
pub fn read_authors(app: AppHandle, rel: String) -> Result<Option<String>, String> {
    refuse_if_locked()?;
    authors::read_authors(&current_root(&app)?, &rel)
}

#[tauri::command]
pub fn write_authors(app: AppHandle, rel: String, json: String) -> Result<(), String> {
    refuse_if_locked()?;
    authors::write_authors(&current_root(&app)?, &rel, &json)
}

#[tauri::command]
pub fn import_template(app: AppHandle, path: String) -> Result<String, String> {
    refuse_if_locked()?;
    templates::import_template(&current_root(&app)?, Path::new(&path))
}

#[tauri::command]
pub fn list_templates(app: AppHandle) -> Result<Vec<String>, String> {
    refuse_if_locked()?;
    templates::list_templates(&current_root(&app)?)
}

#[tauri::command]
pub fn read_template(app: AppHandle, name: String) -> Result<templates::TemplateFiles, String> {
    refuse_if_locked()?;
    templates::read_template(&current_root(&app)?, &name)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lock::test_support;

    /// Commands that never touch library content, so they work while locked.
    const UNGUARDED: &[&str] = &["get_root", "set_root", "quit_app"];

    #[test]
    fn a_data_command_refuses_while_locked_and_works_unlocked() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("export.pdf");
        let abs = path.to_string_lossy().into_owned();

        let _g = test_support::hold(true);
        assert_eq!(save_bytes(abs.clone(), b"pdf".to_vec()).unwrap_err(), "Margin is locked.");
        assert!(!path.exists());

        test_support::set_locked(false);
        save_bytes(abs, b"pdf".to_vec()).unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"pdf");
    }

    #[test]
    fn a_dangling_symlink_to_outside_counts_as_escaping() {
        let outside = tempfile::tempdir().unwrap();
        let dir = tempfile::tempdir().unwrap();
        let target = outside.path().join("new.md");
        std::os::unix::fs::symlink(&target, dir.path().join("ghost.md")).unwrap();
        assert!(resolve(dir.path(), "ghost.md").is_err());
        assert!(files::create_file(dir.path(), "", "ghost.md").map(|n| n.id).unwrap_or_default() != "ghost.md");
        assert!(!target.exists(), "nothing may be written outside the library");
    }

    #[test]
    fn an_unresolvable_root_fails_closed() {
        let dir = tempfile::tempdir().unwrap();
        let gone = dir.path().join("missing-root");
        assert!(escapes_root(&gone, &gone.join("a.md")));
        assert!(resolve(&gone, "a.md").is_err());
    }

    #[test]
    fn a_folder_swapped_for_a_symlink_is_caught_before_writing() {
        let outside = tempfile::tempdir().unwrap();
        let dir = tempfile::tempdir().unwrap();
        fs::create_dir(dir.path().join("Docs")).unwrap();
        let path = resolve(dir.path(), "Docs/a.md").unwrap();
        fs::remove_dir(dir.path().join("Docs")).unwrap();
        std::os::unix::fs::symlink(outside.path(), dir.path().join("Docs")).unwrap();
        assert!(still_inside(dir.path(), &path, "Docs/a.md").is_err());
    }

    #[test]
    fn aside_names_never_collide() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("meta.json");
        let first = aside_path(&path, "damaged-7");
        assert_eq!(first.file_name().unwrap(), "meta.damaged-7.json");
        fs::write(&first, "a").unwrap();
        let second = aside_path(&path, "damaged-7");
        assert_eq!(second.file_name().unwrap(), "meta.damaged-7-2.json");
    }

    /// Every command here except `UNGUARDED` starts with the lock check.
    #[test]
    fn every_data_command_checks_the_lock_first() {
        let source = include_str!("mod.rs");
        let mut checked = 0;
        for chunk in source.split("#[tauri::command]\n").skip(1) {
            let header = chunk.lines().next().unwrap_or_default();
            let name = header.trim_start_matches("pub ").trim_start_matches("async ").trim_start_matches("fn ");
            let name = name.split('(').next().unwrap_or_default();
            if UNGUARDED.contains(&name) {
                continue;
            }
            let first = chunk.lines().nth(1).unwrap_or_default().trim();
            assert_eq!(first, "refuse_if_locked()?;", "{name} must check the lock first");
            checked += 1;
        }
        // 28 data commands, plus archive_library and restore_archive.
        assert_eq!(checked, 30);
    }
}

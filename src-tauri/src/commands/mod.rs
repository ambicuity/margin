//! Tauri command surface. Pure logic lives in the submodules and takes a
//! `root: &Path`; the `#[tauri::command]` wrappers here resolve the root and
//! delegate so every module stays unit-testable without Tauri.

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

/// True when the deepest existing ancestor of `path` resolves outside `root`.
fn escapes_root(root: &Path, path: &Path) -> bool {
    let Ok(root) = root.canonicalize() else { return false };
    let existing = path.ancestors().find(|p| p.exists());
    match existing.map(Path::canonicalize) {
        Some(Ok(real)) => !real.starts_with(&root),
        _ => false,
    }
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
    if let Err(err) = seed::refresh_unedited_samples(&root) {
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
    let root = root::set_root(&config_dir(&app)?, &path)?;
    allow_images(&app, &root);
    crate::watch::watch(&app, &root);
    Ok(to_string(root))
}

#[tauri::command]
pub fn list_tree(app: AppHandle) -> Result<Vec<Node>, String> {
    tree::list_tree(&current_root(&app)?)
}

#[tauri::command]
pub fn read_file(app: AppHandle, rel: String) -> Result<String, String> {
    files::read_file(&current_root(&app)?, &rel)
}

#[derive(serde::Serialize)]
pub struct Stamped {
    text: String,
    mtime_ms: u64,
}

#[tauri::command]
pub fn read_file_stamped(app: AppHandle, rel: String) -> Result<Stamped, String> {
    let (text, mtime_ms) = files::read_file_stamped(&current_root(&app)?, &rel)?;
    Ok(Stamped { text, mtime_ms })
}

/// Modification time of a document, or None when it no longer exists.
#[tauri::command]
pub fn stat_file(app: AppHandle, rel: String) -> Result<Option<u64>, String> {
    Ok(files::mtime_ms(&resolve(&current_root(&app)?, &rel)?))
}

#[tauri::command]
pub fn write_file(app: AppHandle, rel: String, text: String, expected_ms: Option<u64>) -> Result<u64, String> {
    files::write_checked(&current_root(&app)?, &rel, &text, expected_ms)
}

#[tauri::command]
pub fn create_file(app: AppHandle, parent: String, name: String) -> Result<Node, String> {
    files::create_file(&current_root(&app)?, &parent, &name)
}

#[tauri::command]
pub fn create_folder(app: AppHandle, parent: String, name: String) -> Result<Node, String> {
    files::create_folder(&current_root(&app)?, &parent, &name)
}

#[tauri::command]
pub fn rename(app: AppHandle, rel: String, new_name: String) -> Result<Node, String> {
    files::rename(&current_root(&app)?, &rel, &new_name)
}

#[tauri::command]
pub fn move_node(app: AppHandle, rel: String, new_parent: String) -> Result<Node, String> {
    files::move_node(&current_root(&app)?, &rel, &new_parent)
}

#[tauri::command]
pub fn trash_node(app: AppHandle, rel: String) -> Result<TrashEntry, String> {
    trash::trash_node(&current_root(&app)?, &rel)
}

#[tauri::command]
pub fn list_trash(app: AppHandle) -> Result<Vec<TrashEntry>, String> {
    trash::list_trash(&current_root(&app)?)
}

#[tauri::command]
pub fn restore(app: AppHandle, tid: String) -> Result<Node, String> {
    trash::restore(&current_root(&app)?, &tid)
}

#[tauri::command]
pub fn purge(app: AppHandle, tid: String) -> Result<(), String> {
    trash::purge(&current_root(&app)?, &tid)
}

#[tauri::command]
pub fn empty_trash(app: AppHandle) -> Result<(), String> {
    trash::empty_trash(&current_root(&app)?)
}

#[tauri::command]
pub fn snapshot(app: AppHandle, rel: String, text: String) -> Result<u64, String> {
    versions::snapshot(&current_root(&app)?, &rel, &text)
}

#[tauri::command]
pub fn list_versions(app: AppHandle, rel: String) -> Result<Vec<Version>, String> {
    versions::list_versions(&current_root(&app)?, &rel)
}

#[tauri::command]
pub fn read_version(app: AppHandle, rel: String, ms: u64) -> Result<String, String> {
    versions::read_version(&current_root(&app)?, &rel, ms)
}

#[tauri::command]
pub fn read_meta(app: AppHandle) -> Result<Meta, String> {
    meta::read_meta(&current_root(&app)?)
}

#[tauri::command]
pub fn write_meta(app: AppHandle, meta: Meta) -> Result<(), String> {
    meta::write_meta(&current_root(&app)?, &meta)
}

#[tauri::command]
pub fn search(app: AppHandle, query: String, limit: usize) -> Result<Vec<Hit>, String> {
    search::search(&current_root(&app)?, &query, limit)
}

#[tauri::command]
pub fn import_image(app: AppHandle, src_abs: String, parent: String) -> Result<String, String> {
    files::import_image(&current_root(&app)?, &src_abs, &parent)
}

#[tauri::command]
pub fn save_bytes(abs_path: String, bytes: Vec<u8>) -> Result<(), String> {
    files::save_bytes(&abs_path, &bytes)
}

#[tauri::command]
pub fn seed(app: AppHandle) -> Result<(), String> {
    seed::seed(&current_root(&app)?)
}

/// Exits after the frontend has saved pending edits (see the custom Quit menu item).
#[tauri::command]
pub fn quit_app(app: AppHandle) {
    app.exit(0);
}


#[tauri::command]
pub fn read_authors(app: AppHandle, rel: String) -> Result<Option<String>, String> {
    authors::read_authors(&current_root(&app)?, &rel)
}

#[tauri::command]
pub fn write_authors(app: AppHandle, rel: String, json: String) -> Result<(), String> {
    authors::write_authors(&current_root(&app)?, &rel, &json)
}

#[tauri::command]
pub fn import_template(app: AppHandle, path: String) -> Result<String, String> {
    templates::import_template(&current_root(&app)?, Path::new(&path))
}

#[tauri::command]
pub fn list_templates(app: AppHandle) -> Result<Vec<String>, String> {
    templates::list_templates(&current_root(&app)?)
}

#[tauri::command]
pub fn read_template(app: AppHandle, name: String) -> Result<templates::TemplateFiles, String> {
    templates::read_template(&current_root(&app)?, &name)
}

//! File and folder operations inside the library root.

use crate::i18n::{tr, trf};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex, MutexGuard};
use std::time::UNIX_EPOCH;

use super::tree::{Node, node_for};
use super::atomic::write_atomic;
use super::authors::move_authors;
use super::versions::move_history;
use super::{join_rel, name_of, parent_of, resolve, still_inside, valid_name};

/// Largest export written through a save dialog.
pub(crate) const MAX_SAVE_BYTES: usize = 200 * 1024 * 1024;
/// Largest image copied into the library.
const MAX_IMAGE_BYTES: u64 = 50 * 1024 * 1024;
/// Image types Margin imports (as File ▸ Import and Insert Image offer them).
const IMAGE_EXTENSIONS: &[&str] = &["png", "jpg", "jpeg", "gif", "webp"];
/// Files whose last-known stamps are remembered; beyond this the memory starts over
/// (saves then fall back to the millisecond check alone).
const MAX_KNOWN_STAMPS: usize = 4096;

fn cycle_error() -> String {
    tr("Can’t move a folder into itself")
}

/// Save refused: the file was modified outside Margin since it was read.
pub const CHANGED_ON_DISK: &str = "changed-on-disk";
/// Save refused: the file was moved or deleted outside Margin since it was read.
pub const MISSING_ON_DISK: &str = "missing-on-disk";

/// Modification time in whole milliseconds, or None when the file is gone.
pub fn mtime_ms(path: &Path) -> Option<u64> {
    let modified = fs::metadata(path).ok()?.modified().ok()?;
    modified.duration_since(UNIX_EPOCH).ok().map(|d| d.as_millis() as u64)
}

/// What Margin last saw of a file it read or wrote: the millisecond stamp the
/// page holds, plus the full-precision time and length behind it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Seen {
    ms: u64,
    nanos: u128,
    len: u64,
}

fn seen_now(path: &Path) -> Option<Seen> {
    let meta = fs::metadata(path).ok()?;
    let since = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
    Some(Seen { ms: since.as_millis() as u64, nanos: since.as_nanos(), len: meta.len() })
}

fn known_stamps() -> MutexGuard<'static, HashMap<PathBuf, Seen>> {
    static KNOWN: LazyLock<Mutex<HashMap<PathBuf, Seen>>> = LazyLock::new(|| Mutex::new(HashMap::new()));
    KNOWN.lock().unwrap_or_else(|e| e.into_inner())
}

fn remember(path: &Path) {
    let Some(seen) = seen_now(path) else { return };
    let mut known = known_stamps();
    if known.len() >= MAX_KNOWN_STAMPS && !known.contains_key(path) {
        known.clear();
    }
    known.insert(path.to_path_buf(), seen);
}

/// Whether the file on disk differs from the one the page's `expected` stamp
/// names (None when it is gone). The same millisecond is not enough: when
/// Margin knows the full time and length behind that stamp, an outside write
/// within the same millisecond shows too.
fn changed_since(path: &Path, expected: u64) -> Option<bool> {
    let now = seen_now(path)?;
    if now.ms != expected {
        return Some(true);
    }
    let known = known_stamps().get(path).copied();
    Some(known.is_some_and(|k| k.ms == expected && k != now))
}

/// Reads a document as UTF-8. Other encodings are refused rather than decoded
/// lossily, because saving a lossy decode would destroy the original bytes.
pub fn read_file(root: &Path, rel: &str) -> Result<String, String> {
    let path = resolve(root, rel)?;
    let bytes = fs::read(&path).map_err(|e| trf("Can’t read {file}: {error}", &[("file", rel), ("error", &e.to_string())]))?;
    String::from_utf8(bytes).map_err(|_| {
        trf("“{name}” isn’t UTF-8 text, so Margin won’t open it (to avoid damaging it)", &[("name", &name_of(rel))])
    })
}

/// The text plus its modification time, for conflict-checked saves.
pub fn read_file_stamped(root: &Path, rel: &str) -> Result<(String, u64), String> {
    let text = read_file(root, rel)?;
    let path = resolve(root, rel)?;
    let stamp = mtime_ms(&path).unwrap_or(0);
    remember(&path);
    Ok((text, stamp))
}

/// Writes `text` unconditionally, creating missing parent folders (tests and fixtures).
#[cfg(test)]
pub fn write_file(root: &Path, rel: &str, text: &str) -> Result<u64, String> {
    write_checked(root, rel, text, None)
}

/// Writes `text` and returns the new modification time. With `expected_ms`,
/// refuses when the file changed on disk (`CHANGED_ON_DISK`) or vanished
/// (`MISSING_ON_DISK`) since Margin last read or wrote it.
pub fn write_checked(root: &Path, rel: &str, text: &str, expected_ms: Option<u64>) -> Result<u64, String> {
    let path = resolve(root, rel)?;
    if let Some(expected) = expected_ms {
        match changed_since(&path, expected) {
            None => return Err(MISSING_ON_DISK.to_string()),
            Some(true) => return Err(CHANGED_ON_DISK.to_string()),
            Some(false) => {}
        }
    }
    still_inside(root, &path, rel)?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| trf("Can’t create folder for {file}: {error}", &[("file", rel), ("error", &e.to_string())]))?;
    }
    still_inside(root, &path, rel)?;
    write_atomic(&path, text.as_bytes()).map_err(|e| trf("Can’t save {file}: {error}", &[("file", rel), ("error", &e.to_string())]))?;
    remember(&path);
    Ok(mtime_ms(&path).unwrap_or(0))
}

/// Returns `name` if free in `dir`, otherwise "Stem 2.ext", "Stem 3.ext", ...
/// A dangling symlink counts as taken, so a new file never lands where it points.
pub fn unique_name(dir: &Path, name: &str) -> String {
    let is_taken = |candidate: &str| fs::symlink_metadata(dir.join(candidate)).is_ok();
    if !is_taken(name) {
        return name.to_string();
    }
    let (stem, ext) = split_name(name);
    (2..)
        .map(|n| format!("{stem} {n}{ext}"))
        .find(|candidate| !is_taken(candidate))
        .unwrap_or_else(|| name.to_string())
}

fn split_name(name: &str) -> (&str, &str) {
    match name.rsplit_once('.') {
        Some((stem, _)) if !stem.is_empty() => (stem, &name[stem.len()..]),
        _ => (name, ""),
    }
}

fn existing_dir(root: &Path, rel: &str) -> Result<PathBuf, String> {
    let dir = resolve(root, rel)?;
    if !dir.is_dir() {
        return Err(trf("Folder “{file}” doesn’t exist", &[("file", rel)]));
    }
    Ok(dir)
}

pub fn create_file(root: &Path, parent: &str, name: &str) -> Result<Node, String> {
    valid_name(name)?;
    let dir = existing_dir(root, parent)?;
    let name = unique_name(&dir, name);
    // create_new never follows or replaces whatever appeared there meanwhile.
    fs::OpenOptions::new().write(true).create_new(true).open(dir.join(&name)).map_err(|e| trf("Can’t create {name}: {error}", &[("name", &name), ("error", &e.to_string())]))?;
    node_for(root, &join_rel(parent, &name))
}

pub fn create_folder(root: &Path, parent: &str, name: &str) -> Result<Node, String> {
    valid_name(name)?;
    let dir = existing_dir(root, parent)?;
    let name = unique_name(&dir, name);
    fs::create_dir(dir.join(&name)).map_err(|e| trf("Can’t create folder {name}: {error}", &[("name", &name), ("error", &e.to_string())]))?;
    node_for(root, &join_rel(parent, &name))
}

pub fn rename(root: &Path, rel: &str, new_name: &str) -> Result<Node, String> {
    valid_name(new_name)?;
    let src = resolve(root, rel)?;
    if name_of(rel) == new_name {
        return node_for(root, rel);
    }
    let parent = parent_of(rel);
    let dest = resolve(root, &join_rel(&parent, new_name))?;
    let is_case_change = name_of(rel).to_lowercase() == new_name.to_lowercase();
    if dest.exists() && !is_case_change {
        return Err(trf("“{name}” already exists", &[("name", new_name)]));
    }
    fs::rename(&src, &dest).map_err(|e| trf("Can’t rename {file}: {error}", &[("file", rel), ("error", &e.to_string())]))?;
    let new_rel = join_rel(&parent, new_name);
    keep_history(root, rel, &new_rel);
    node_for(root, &new_rel)
}

/// The document moved already; losing its history must not fail the rename.
fn keep_history(root: &Path, old_rel: &str, new_rel: &str) {
    if let Err(err) = move_history(root, old_rel, new_rel) {
        log::warn!("{err}");
    }
    if let Err(err) = move_authors(root, old_rel, new_rel) {
        log::warn!("{err}");
    }
}

pub fn move_node(root: &Path, rel: &str, new_parent: &str) -> Result<Node, String> {
    let src = resolve(root, rel)?;
    let new_parent = new_parent.trim_matches('/');
    if src.is_dir() && is_inside_or_same(new_parent, rel) {
        return Err(cycle_error());
    }
    if parent_of(rel) == new_parent {
        return node_for(root, rel);
    }
    let dir = existing_dir(root, new_parent)?;
    let name = unique_name(&dir, &name_of(rel));
    fs::rename(&src, dir.join(&name)).map_err(|e| trf("Can’t move {file}: {error}", &[("file", rel), ("error", &e.to_string())]))?;
    let new_rel = join_rel(new_parent, &name);
    keep_history(root, rel, &new_rel);
    node_for(root, &new_rel)
}

/// True when `path` is `folder` or inside it. The comparison ignores case, as
/// APFS does by default, so `A` can't be moved into `a/sub` either.
fn is_inside_or_same(path: &str, folder: &str) -> bool {
    let path = path.to_lowercase();
    let folder = folder.trim_matches('/').to_lowercase();
    path == folder || path.starts_with(&format!("{folder}/"))
}

/// Copies an image from anywhere on disk into `parent`, returning its relative path.
pub fn import_image(root: &Path, src_abs: &str, parent: &str) -> Result<String, String> {
    let src = Path::new(src_abs);
    let original = src
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| trf("{path} has no file name", &[("path", src_abs)]))?;
    let not_an_image = || trf("“{name}” isn’t an image Margin can import (PNG, JPEG, GIF or WebP)", &[("name", original)]);
    let is_image = src
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|ext| IMAGE_EXTENSIONS.iter().any(|known| known.eq_ignore_ascii_case(ext)));
    if !is_image {
        return Err(not_an_image());
    }
    let meta = fs::metadata(src).map_err(|e| trf("Can’t import {file}: {error}", &[("file", original), ("error", &e.to_string())]))?;
    if !meta.is_file() {
        return Err(not_an_image());
    }
    if meta.len() > MAX_IMAGE_BYTES {
        return Err(trf("“{name}” is too large to import (the limit is 50 MB)", &[("name", original)]));
    }
    let dir = existing_dir(root, parent)?;
    let name = unique_name(&dir, original);
    fs::copy(src, dir.join(&name)).map_err(|e| trf("Can’t import {file}: {error}", &[("file", original), ("error", &e.to_string())]))?;
    Ok(join_rel(parent, &name))
}

/// Writes export bytes to an absolute path chosen through a save dialog.
pub fn save_bytes(abs_path: &str, bytes: &[u8]) -> Result<(), String> {
    if bytes.len() > MAX_SAVE_BYTES {
        return Err(trf("Can’t save {path}: it is larger than 200 MB", &[("path", abs_path)]));
    }
    let path = Path::new(abs_path);
    let saved = write_atomic(path, bytes).or_else(|e| match e.kind() {
        // The Mac App Store sandbox opens the chosen file only, so nothing can be made beside it.
        std::io::ErrorKind::PermissionDenied => fs::write(path, bytes),
        _ => Err(e),
    });
    saved.map_err(|e| trf("Can’t save {path}: {error}", &[("path", abs_path), ("error", &e.to_string())]))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    /// The Mac App Store sandbox opens only the chosen file, not its folder.
    #[cfg(unix)]
    #[test]
    fn an_export_saves_where_no_file_can_be_made_beside_it() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("export.html");
        fs::write(&path, "a longer, older export").unwrap();
        fs::set_permissions(dir.path(), fs::Permissions::from_mode(0o555)).unwrap();

        let saved = save_bytes(path.to_str().unwrap(), b"new");

        fs::set_permissions(dir.path(), fs::Permissions::from_mode(0o755)).unwrap();
        saved.unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "new");
    }

    #[test]
    fn create_file_uniquifies_name() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();

        let first = create_file(root, "", "Untitled.md").unwrap();
        let second = create_file(root, "", "Untitled.md").unwrap();

        assert_eq!(first.id, "Untitled.md");
        assert_eq!(second.id, "Untitled 2.md");
        assert_eq!(second.name, "Untitled 2.md");
        assert!(root.join("Untitled 2.md").exists());
    }

    #[test]
    fn move_refuses_folder_into_itself() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("A/B")).unwrap();

        let err = move_node(root, "A", "A/B").unwrap_err();
        assert_eq!(err, "Can’t move a folder into itself");
        let err = move_node(root, "A", "A").unwrap_err();
        assert_eq!(err, "Can’t move a folder into itself");
    }

    #[test]
    fn move_and_rename_round_trip() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        create_folder(root, "", "Docs").unwrap();
        write_file(root, "a.md", "text").unwrap();

        let moved = move_node(root, "a.md", "Docs").unwrap();
        assert_eq!(moved.id, "Docs/a.md");
        let renamed = rename(root, "Docs/a.md", "b.md").unwrap();
        assert_eq!(renamed.id, "Docs/b.md");
        assert_eq!(read_file(root, "Docs/b.md").unwrap(), "text");
    }

    #[test]
    fn rejects_paths_escaping_root() {
        let dir = tempfile::tempdir().unwrap();
        assert!(read_file(dir.path(), "../etc/passwd").is_err());
        assert!(create_file(dir.path(), "", "../x.md").is_err());
    }

    #[test]
    fn case_only_rename_succeeds_on_a_case_insensitive_volume() {
        let dir = tempfile::tempdir().unwrap();
        write_file(dir.path(), "note.md", "x").unwrap();
        let renamed = rename(dir.path(), "note.md", "Note.md").unwrap();
        assert_eq!(renamed.id, "Note.md");
        assert_eq!(read_file(dir.path(), "Note.md").unwrap(), "x");
    }

    #[test]
    fn rejects_the_private_margin_folder() {
        let dir = tempfile::tempdir().unwrap();
        assert!(write_file(dir.path(), ".margin/meta.json", "{}").is_err());
        assert!(read_file(dir.path(), ".margin/trash/index.json").is_err());
    }

    #[test]
    fn rejects_symlinks_that_leave_the_root() {
        let outside = tempfile::tempdir().unwrap();
        fs::write(outside.path().join("secret.txt"), "private").unwrap();
        let dir = tempfile::tempdir().unwrap();
        std::os::unix::fs::symlink(outside.path(), dir.path().join("link")).unwrap();
        assert!(read_file(dir.path(), "link/secret.txt").is_err());
        assert!(write_file(dir.path(), "link/new.md", "x").is_err());
        assert!(!outside.path().join("new.md").exists());
    }

    #[test]
    fn checked_write_refuses_a_file_changed_outside_margin() {
        let dir = tempfile::tempdir().unwrap();
        let stamp = write_file(dir.path(), "a.md", "mine").unwrap();
        assert!(write_checked(dir.path(), "a.md", "mine 2", Some(stamp)).is_ok());
        let stamp = mtime_ms(&dir.path().join("a.md")).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(5));
        fs::write(dir.path().join("a.md"), "theirs").unwrap();
        assert_eq!(write_checked(dir.path(), "a.md", "mine 3", Some(stamp)).unwrap_err(), CHANGED_ON_DISK);
        assert_eq!(read_file(dir.path(), "a.md").unwrap(), "theirs");
    }

    #[test]
    fn checked_write_does_not_recreate_a_file_moved_outside_margin() {
        let dir = tempfile::tempdir().unwrap();
        let stamp = write_file(dir.path(), "a.md", "x").unwrap();
        fs::rename(dir.path().join("a.md"), dir.path().join("b.md")).unwrap();
        assert_eq!(write_checked(dir.path(), "a.md", "y", Some(stamp)).unwrap_err(), MISSING_ON_DISK);
        assert!(!dir.path().join("a.md").exists());
    }

    #[test]
    fn checked_write_sees_an_outside_write_in_the_same_millisecond() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.md");
        let stamp = write_file(dir.path(), "a.md", "mine").unwrap();
        let mine = fs::metadata(&path).unwrap().modified().unwrap();
        // Another app writes a longer text and the clock lands on the very same instant.
        fs::write(&path, "theirs!").unwrap();
        fs::File::options().write(true).open(&path).unwrap().set_modified(mine).unwrap();
        assert_eq!(mtime_ms(&path), Some(stamp));
        assert_eq!(write_checked(dir.path(), "a.md", "mine 2", Some(stamp)).unwrap_err(), CHANGED_ON_DISK);
        assert_eq!(read_file(dir.path(), "a.md").unwrap(), "theirs!");
    }

    #[test]
    fn checked_write_sees_a_same_length_write_a_nanosecond_apart() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.md");
        let stamp = write_file(dir.path(), "a.md", "mine").unwrap();
        let mine = fs::metadata(&path).unwrap().modified().unwrap();
        let nanos = mine.duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let step = std::time::Duration::from_nanos(1_000);
        // Stay inside the same millisecond as Margin's own save.
        let theirs = if nanos % 1_000_000 >= 1_000 { mine - step } else { mine + step };
        fs::write(&path, "them").unwrap();
        fs::File::options().write(true).open(&path).unwrap().set_modified(theirs).unwrap();
        assert_eq!(mtime_ms(&path), Some(stamp));
        assert_eq!(write_checked(dir.path(), "a.md", "mine 2", Some(stamp)).unwrap_err(), CHANGED_ON_DISK);
    }

    #[test]
    fn a_stamp_from_reading_still_allows_saving() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("a.md"), "outside").unwrap();
        let (_, stamp) = read_file_stamped(dir.path(), "a.md").unwrap();
        let next = write_checked(dir.path(), "a.md", "edited", Some(stamp)).unwrap();
        assert!(write_checked(dir.path(), "a.md", "edited again", Some(next)).is_ok());
    }

    #[test]
    fn move_refuses_a_folder_into_itself_in_another_case() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("A/sub")).unwrap();
        assert_eq!(move_node(root, "A", "a/sub").unwrap_err(), "Can’t move a folder into itself");
        assert_eq!(move_node(root, "A", "a").unwrap_err(), "Can’t move a folder into itself");
        assert!(is_inside_or_same("Été/x", "éTÉ"));
        assert!(!is_inside_or_same("ab/x", "a"));
    }

    #[test]
    fn import_image_accepts_only_images_within_the_size_limit() {
        let src = tempfile::tempdir().unwrap();
        let lib = tempfile::tempdir().unwrap();
        let png = src.path().join("pic.PNG");
        fs::write(&png, [0x89, b'P', b'N', b'G']).unwrap();
        assert_eq!(import_image(lib.path(), &png.to_string_lossy(), "").unwrap(), "pic.PNG");

        let script = src.path().join("evil.sh");
        fs::write(&script, "#!/bin/sh").unwrap();
        assert!(import_image(lib.path(), &script.to_string_lossy(), "").unwrap_err().contains("isn’t an image"));
        assert!(!lib.path().join("evil.sh").exists());

        let huge = src.path().join("huge.jpg");
        fs::File::create(&huge).unwrap().set_len(MAX_IMAGE_BYTES + 1).unwrap();
        assert!(import_image(lib.path(), &huge.to_string_lossy(), "").unwrap_err().contains("too large"));
        assert!(!lib.path().join("huge.jpg").exists());
    }

    #[test]
    fn save_bytes_refuses_an_oversized_export() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("big.pdf");
        let bytes = vec![0u8; MAX_SAVE_BYTES + 1];
        assert!(save_bytes(&path.to_string_lossy(), &bytes).unwrap_err().contains("200 MB"));
        assert!(!path.exists());
        save_bytes(&path.to_string_lossy(), b"ok").unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"ok");
    }

    #[test]
    fn create_file_never_writes_through_a_dangling_symlink() {
        let outside = tempfile::tempdir().unwrap();
        let dir = tempfile::tempdir().unwrap();
        let target = outside.path().join("planted.md");
        std::os::unix::fs::symlink(&target, dir.path().join("Untitled.md")).unwrap();
        let node = create_file(dir.path(), "", "Untitled.md").unwrap();
        assert_eq!(node.id, "Untitled 2.md");
        assert!(!target.exists());
    }

    #[test]
    fn refuses_to_open_non_utf8_text() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("latin1.md"), [0x63, 0x61, 0x66, 0xE9]).unwrap();
        let err = read_file(dir.path(), "latin1.md").unwrap_err();
        assert!(err.contains("isn’t UTF-8"));
        assert_eq!(fs::read(dir.path().join("latin1.md")).unwrap(), vec![0x63, 0x61, 0x66, 0xE9]);
    }

    #[test]
    fn rename_carries_version_history() {
        let dir = tempfile::tempdir().unwrap();
        write_file(dir.path(), "a.md", "x").unwrap();
        super::super::versions::snapshot_at(dir.path(), "a.md", "old", 7).unwrap();
        rename(dir.path(), "a.md", "b.md").unwrap();
        assert_eq!(super::super::versions::read_version(dir.path(), "b.md", 7).unwrap(), "old");
    }
}

//! Library archives: the whole library — documents, images, Margin's own data
//! (tags, favorites, version history) — in one .zip, for a backup or a move to
//! another device. Restoring never overwrites: the archive's documents arrive
//! in a new folder, "Restored <archive>", and nothing in it can climb out.

use std::fs::{self, File};
use std::io::{self, Read, Seek, Write};
use std::path::{Component, Path, PathBuf};

use walkdir::WalkDir;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::i18n::trf;

use super::files::unique_name;

/// Restoring stops past these: a hand-made or damaged archive can't fill the device.
const MAX_RESTORE_BYTES: u64 = 2 * 1024 * 1024 * 1024;
const MAX_RESTORE_ENTRIES: usize = 50_000;
/// Margin's own data: archived for a full backup, not restored into a subfolder (it belongs to a library root).
const META_DIR: &str = ".margin";

fn archive_error(e: impl ToString) -> String {
    trf("Couldn’t make the library archive: {error}", &[("error", &e.to_string())])
}

fn restore_error(e: impl ToString) -> String {
    trf("Couldn’t restore the archive: {error}", &[("error", &e.to_string())])
}

/// Writes every file under `root` into a zip; returns how many were added.
pub fn write_archive<W: Write + Seek>(root: &Path, out: W) -> Result<usize, String> {
    let mut zip = ZipWriter::new(out);
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated).large_file(true);
    let mut count = 0;
    // Symlinks are never followed: an archive holds the library, not what it points at.
    for entry in WalkDir::new(root).follow_links(false).sort_by_file_name() {
        let entry = entry.map_err(archive_error)?;
        if !entry.file_type().is_file() {
            continue;
        }
        let rel = entry.path().strip_prefix(root).map_err(archive_error)?;
        let name = rel.components().map(|c| c.as_os_str().to_string_lossy()).collect::<Vec<_>>().join("/");
        zip.start_file(name, options).map_err(archive_error)?;
        io::copy(&mut File::open(entry.path()).map_err(archive_error)?, &mut zip).map_err(archive_error)?;
        count += 1;
    }
    zip.finish().map_err(archive_error)?;
    Ok(count)
}

/// Writes the library archive to `dest` (a path the writer chose, or a temporary one to share).
pub fn archive_to(root: &Path, dest: &Path) -> Result<usize, String> {
    let file = File::create(dest).map_err(archive_error)?;
    write_archive(root, io::BufWriter::new(file))
}

/// A safe library-relative path for an archive entry: no absolute paths, no `..`, not Margin's data.
fn restorable(name: &Path) -> Option<PathBuf> {
    let mut out = PathBuf::new();
    for part in name.components() {
        match part {
            Component::Normal(p) => out.push(p),
            Component::CurDir => {}
            _ => return None,
        }
    }
    let first = out.components().next()?;
    (first.as_os_str() != META_DIR).then_some(out)
}

/// Unpacks the archive at `zip_path` into a new folder in `root`; returns its library-relative name.
pub fn restore(root: &Path, zip_path: &Path) -> Result<String, String> {
    let mut archive = ZipArchive::new(File::open(zip_path).map_err(restore_error)?).map_err(restore_error)?;
    if archive.len() > MAX_RESTORE_ENTRIES {
        return Err(restore_error(format!("{} files is more than a library archive holds", archive.len())));
    }
    let stem = zip_path.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_else(|| "Archive".into());
    let folder = unique_name(root, &format!("Restored {stem}"));
    let target = root.join(&folder);
    fs::create_dir_all(&target).map_err(restore_error)?;
    let mut total: u64 = 0;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(restore_error)?;
        if entry.is_dir() {
            continue;
        }
        let Some(rel) = entry.enclosed_name().and_then(|n| restorable(&n)) else { continue };
        total += entry.size();
        if total > MAX_RESTORE_BYTES {
            return Err(restore_error("the archive is larger than 2 GB"));
        }
        let dest = target.join(&rel);
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent).map_err(restore_error)?;
        }
        // create_new: never write through something that is already there.
        let mut out = fs::OpenOptions::new().write(true).create_new(true).open(&dest).map_err(restore_error)?;
        let mut limited = (&mut entry).take(MAX_RESTORE_BYTES);
        io::copy(&mut limited, &mut out).map_err(restore_error)?;
    }
    Ok(folder)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn library() -> tempfile::TempDir {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("Welcome.md"), "# Hello").unwrap();
        fs::create_dir_all(dir.path().join("Research/deep")).unwrap();
        fs::write(dir.path().join("Research/deep/Earth.md"), "Blue").unwrap();
        fs::create_dir_all(dir.path().join(".margin/history")).unwrap();
        fs::write(dir.path().join(".margin/meta.json"), "{}").unwrap();
        dir
    }

    #[test]
    fn an_archive_holds_every_file_and_restores_beside_the_library() {
        let lib = library();
        let out = tempfile::tempdir().unwrap();
        let zip_path = out.path().join("Margin Library.zip");
        assert_eq!(archive_to(lib.path(), &zip_path).unwrap(), 3);

        let other = tempfile::tempdir().unwrap();
        fs::write(other.path().join("Mine.md"), "kept").unwrap();
        let folder = restore(other.path(), &zip_path).unwrap();
        assert_eq!(folder, "Restored Margin Library");
        assert_eq!(fs::read_to_string(other.path().join("Restored Margin Library/Welcome.md")).unwrap(), "# Hello");
        assert_eq!(fs::read_to_string(other.path().join("Restored Margin Library/Research/deep/Earth.md")).unwrap(), "Blue");
        // Margin's data stays out of a subfolder; the existing library is untouched.
        assert!(!other.path().join("Restored Margin Library/.margin").exists());
        assert_eq!(fs::read_to_string(other.path().join("Mine.md")).unwrap(), "kept");
        // Restoring again never overwrites: a second folder.
        assert_eq!(restore(other.path(), &zip_path).unwrap(), "Restored Margin Library 2");
    }

    #[test]
    fn entries_that_climb_out_or_are_absolute_are_skipped() {
        let out = tempfile::tempdir().unwrap();
        let zip_path = out.path().join("evil.zip");
        let mut zip = ZipWriter::new(File::create(&zip_path).unwrap());
        for name in ["../escape.md", "/abs.md", "ok/fine.md", ".margin/meta.json"] {
            zip.start_file(name, SimpleFileOptions::default()).unwrap();
            zip.write_all(b"x").unwrap();
        }
        zip.finish().unwrap();
        let lib = tempfile::tempdir().unwrap();
        let folder = restore(lib.path(), &zip_path).unwrap();
        assert!(lib.path().join(&folder).join("ok/fine.md").exists());
        assert!(!lib.path().join("escape.md").exists());
        assert!(!out.path().join("escape.md").exists());
        assert!(!lib.path().join(&folder).join(".margin").exists());
    }

    #[test]
    fn a_file_that_is_not_a_zip_is_refused_with_a_reason() {
        let dir = tempfile::tempdir().unwrap();
        let bogus = dir.path().join("notes.zip");
        fs::write(&bogus, "not a zip").unwrap();
        let err = restore(dir.path(), &bogus).unwrap_err();
        assert!(err.starts_with("Couldn’t restore the archive"), "{err}");
    }
}

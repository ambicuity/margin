//! Crash-safe writes: write a sibling temp file, fsync it, then rename it over
//! the target. A crash leaves either the old file or the new one, never a
//! truncated one. The original creation date is carried over so "Created"
//! sorting survives saves.

use std::fs::{self, File};
use std::io::Write;
#[cfg(target_os = "macos")]
use std::fs::FileTimes;
#[cfg(target_os = "macos")]
use std::os::darwin::fs::FileTimesExt;
use std::path::{Path, PathBuf};

fn temp_path(path: &Path) -> PathBuf {
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    path.with_file_name(format!(".{name}.margin-saving"))
}

pub fn write_atomic(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let created = fs::metadata(path).and_then(|m| m.created()).ok();
    let tmp = temp_path(path);
    let result = (|| {
        let mut file = File::create(&tmp)?;
        file.write_all(bytes)?;
        #[cfg(target_os = "macos")]
        if let Some(created) = created {
            // Best effort: a filesystem without birth times still gets the save.
            let _ = file.set_times(FileTimes::new().set_created(created));
        }
        #[cfg(not(target_os = "macos"))]
        let _ = created;
        file.sync_all()?;
        fs::rename(&tmp, path)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn replaces_contents_and_leaves_no_temp_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.md");
        fs::write(&path, "old text that is longer").unwrap();
        write_atomic(&path, b"new").unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "new");
        let names: Vec<_> = fs::read_dir(dir.path()).unwrap().map(|e| e.unwrap().file_name()).collect();
        assert_eq!(names.len(), 1);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn keeps_the_original_creation_date() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.md");
        fs::write(&path, "one").unwrap();
        let before = fs::metadata(&path).unwrap().created().unwrap();
        std::thread::sleep(std::time::Duration::from_millis(20));
        write_atomic(&path, b"two").unwrap();
        assert_eq!(fs::metadata(&path).unwrap().created().unwrap(), before);
    }

    #[test]
    fn creates_a_missing_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("new.md");
        write_atomic(&path, b"hello").unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "hello");
    }
}

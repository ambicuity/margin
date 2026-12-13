//! Live library watching (roadmap #4). Changes made by other apps (iCloud, git,
//! other editors) are reported to the frontend as `library:changed` with the
//! changed paths, relative to the root; the frontend refreshes the list, the
//! open document (only if it has no unsaved edits) and the search index.
//!
//! Ignored: anything under a dot-named folder or file — `.margin/` (metadata,
//! versions, trash), Margin's own atomic-save temp files (`.name.margin-saving`)
//! and `.DS_Store`. Margin's own saves still produce events for the document
//! itself; the frontend sees the stamp it recorded and does nothing.

use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use notify_debouncer_mini::notify::{RecommendedWatcher, RecursiveMode};
use notify_debouncer_mini::{new_debouncer, DebounceEventResult, Debouncer};
use tauri::{AppHandle, Emitter, Manager};

const EVENT: &str = "library:changed";
const DEBOUNCE: Duration = Duration::from_millis(300);

/// The active watcher and the root it watches; one at a time.
#[derive(Default)]
pub struct LibraryWatcher(Mutex<Option<(PathBuf, Debouncer<RecommendedWatcher>)>>);

/// Starts watching `root`, replacing any watcher on another root. Watching the
/// same root again is a no-op. Failures are logged: focus-time refresh still works.
pub fn watch(app: &AppHandle, root: &Path) {
    let state = app.state::<LibraryWatcher>();
    let Ok(mut slot) = state.0.lock() else {
        log::warn!("library watcher state is poisoned");
        return;
    };
    if slot.as_ref().is_some_and(|(watched, _)| watched == root) {
        return;
    }
    *slot = None; // Stop the old watcher before starting the new one.
    match start(app.clone(), root.to_path_buf()) {
        Ok(debouncer) => *slot = Some((root.to_path_buf(), debouncer)),
        Err(err) => log::warn!("Could not watch {}: {err}", root.display()),
    }
}

fn start(app: AppHandle, root: PathBuf) -> Result<Debouncer<RecommendedWatcher>, String> {
    let watched_root = root.clone();
    let mut debouncer = new_debouncer(DEBOUNCE, move |result: DebounceEventResult| {
        if let Some(changed) = to_report(&watched_root, result)
            && let Err(err) = app.emit(EVENT, &changed)
        {
            log::warn!("could not report library changes: {err}");
        }
    })
    .map_err(|e| e.to_string())?;
    debouncer
        .watcher()
        .watch(&root, RecursiveMode::Recursive)
        .map_err(|e| e.to_string())?;
    Ok(debouncer)
}

/// What to tell the page about one batch, if anything. A watcher error (an
/// overflowed queue, a lost watch) means changes may have been missed: an empty
/// list then asks the page to refresh everything it shows.
fn to_report(root: &Path, result: DebounceEventResult) -> Option<Vec<String>> {
    match result {
        Ok(events) => {
            let changed = relevant_paths(root, events.iter().map(|e| e.path.as_path()));
            (!changed.is_empty()).then_some(changed)
        }
        Err(err) => {
            log::warn!("library watcher error, asking for a full refresh: {err}");
            Some(Vec::new())
        }
    }
}

/// Changed paths worth reporting, relative to `root`, sorted and de-duplicated.
fn relevant_paths<'a>(root: &Path, paths: impl Iterator<Item = &'a Path>) -> Vec<String> {
    let mut out: Vec<String> = paths
        .filter_map(|p| p.strip_prefix(root).ok())
        .filter(|rel| !rel.as_os_str().is_empty() && !is_hidden(rel))
        .map(|rel| rel.to_string_lossy().replace('\\', "/"))
        .collect();
    out.sort();
    out.dedup();
    out
}

fn is_hidden(rel: &Path) -> bool {
    rel.components().any(|c| matches!(c, Component::Normal(name) if name.to_string_lossy().starts_with('.')))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rel(root: &str, paths: &[&str]) -> Vec<String> {
        let owned: Vec<PathBuf> = paths.iter().map(PathBuf::from).collect();
        relevant_paths(Path::new(root), owned.iter().map(PathBuf::as_path))
    }

    #[test]
    fn reports_documents_and_folders_relative_to_the_root() {
        let got = rel("/lib", &["/lib/Notes/a.md", "/lib/b.md", "/lib/b.md", "/lib/Drafts"]);
        assert_eq!(got, vec!["Drafts", "Notes/a.md", "b.md"]);
    }

    #[test]
    fn ignores_metadata_temp_files_dotfiles_and_paths_outside_the_root() {
        let got = rel("/lib", &[
            "/lib/.margin/meta.json",
            "/lib/.margin/versions/a.md/1.txt",
            "/lib/Notes/.a.md.margin-saving",
            "/lib/.DS_Store",
            "/elsewhere/x.md",
            "/lib",
        ]);
        assert!(got.is_empty(), "{got:?}");
    }

    #[test]
    fn a_watcher_error_asks_for_a_full_refresh() {
        let error = notify_debouncer_mini::notify::Error::generic("event queue overflowed");
        assert_eq!(to_report(Path::new("/lib"), Err(error)), Some(Vec::new()));
        assert_eq!(to_report(Path::new("/lib"), Ok(Vec::new())), None);
    }

    #[test]
    fn notices_a_real_change_on_disk() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().canonicalize().unwrap();
        let (tx, rx) = std::sync::mpsc::channel();
        let mut debouncer = new_debouncer(Duration::from_millis(100), move |r: DebounceEventResult| {
            let _ = tx.send(r);
        })
        .unwrap();
        debouncer.watcher().watch(&root, RecursiveMode::Recursive).unwrap();
        std::thread::sleep(Duration::from_millis(300));
        std::fs::write(root.join("note.md"), "hello").unwrap();
        // FSEvents may first deliver a batch about the watched folder itself (filtered out),
        // so read batches until the file shows up or the deadline passes.
        let deadline = std::time::Instant::now() + Duration::from_secs(5);
        let mut seen: Vec<String> = Vec::new();
        while !seen.iter().any(|p| p == "note.md") {
            let left = deadline.saturating_duration_since(std::time::Instant::now());
            let events = rx.recv_timeout(left).unwrap_or_else(|_| panic!("note.md not reported; saw {seen:?}"));
            let events = events.expect("no watcher error");
            seen.extend(relevant_paths(&root, events.iter().map(|e| e.path.as_path())));
        }
    }
}

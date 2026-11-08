//! The link that launched Margin (or the last one it was opened with), for the
//! page, once per run of the app. The deep-link plugin keeps reporting that
//! link for as long as Margin runs, and the page reloads (switching libraries
//! reloads it): following it again each time made a new document each time.
//! The page's own storage can't track what was handled — on iOS it outlives
//! the app — so the record lives here, for exactly as long as the process.

use std::collections::HashSet;
use std::sync::Mutex;

use tauri_plugin_deep_link::DeepLinkExt;

static TAKEN: Mutex<Option<HashSet<String>>> = Mutex::new(None);

/// The links not handed out before in this run, now marked as handed out.
fn take(current: Vec<String>, taken: &mut HashSet<String>) -> Vec<String> {
    current.into_iter().filter(|url| taken.insert(url.clone())).collect()
}

#[tauri::command]
pub fn take_launch_links(app: tauri::AppHandle) -> Vec<String> {
    let current = match app.deep_link().get_current() {
        Ok(urls) => urls.unwrap_or_default().into_iter().map(|u| u.to_string()).collect(),
        Err(e) => {
            log::warn!("could not read the launch link: {e}");
            Vec::new()
        }
    };
    let mut guard = TAKEN.lock().unwrap_or_else(|e| e.into_inner());
    take(current, guard.get_or_insert_with(HashSet::new))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_link_is_handed_out_once_per_run() {
        let mut taken = HashSet::new();
        let link = || vec!["margin://new?title=Diary".to_string()];
        assert_eq!(take(link(), &mut taken), link());
        // The page reloads and asks again: already handled.
        assert!(take(link(), &mut taken).is_empty());
        // Another link is new.
        assert_eq!(take(vec!["margin://search?q=x".into()], &mut taken), vec!["margin://search?q=x".to_string()]);
    }
}

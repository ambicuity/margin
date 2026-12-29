//! A library anywhere in Files (iPhone, iPad): iCloud Drive, Dropbox, a USB
//! drive. iOS lets an app into a folder outside its own only through the
//! document picker, and only until it quits — unless it keeps a
//! security-scoped bookmark. Margin keeps one for the chosen library and opens
//! it again at every launch, before the page reads anything, following the
//! folder if it moved. This is how the Mac and iPhone share a library through
//! iCloud Drive without an iCloud container (which needs a paid membership).
//!
//! The Mac chooses folders with an ordinary open panel, so `pick_folder` just
//! says so there. The Mac App Store build is sandboxed and needs the same kind
//! of bookmark, made when the library is set (`bookmark_chosen`); the
//! direct-download build isn't, and keeps none.

use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

const BOOKMARK_FILE: &str = "library-bookmark.bin";

fn bookmark_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_config_dir().map(|d| d.join(BOOKMARK_FILE)).map_err(|e| e.to_string())
}

/// Whether this is the sandboxed Mac App Store build (macOS sets this for every sandboxed app).
pub fn is_sandboxed() -> bool {
    cfg!(target_os = "macos") && std::env::var_os("APP_SANDBOX_CONTAINER_ID").is_some()
}

/// A bookmark for a library folder just chosen in the open panel; None where none is needed.
pub fn bookmark_chosen(path: &Path) -> Result<Option<Vec<u8>>, String> {
    #[cfg(target_os = "macos")]
    if is_sandboxed() {
        return mac::bookmark(path, true).map(Some);
    }
    let _ = path;
    Ok(None)
}

/// Keeps the bookmark, so `restore` opens the library at the next launch.
pub fn keep_chosen(app: &AppHandle, bookmark: &[u8]) -> Result<(), String> {
    remember(&bookmark_path(app)?, bookmark)
}

/// Saves the bookmark for the chosen library (replacing the last one).
fn remember(file: &Path, bookmark: &[u8]) -> Result<(), String> {
    if let Some(dir) = file.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    crate::commands::atomic::write_atomic(file, bookmark).map_err(|e| e.to_string())
}

/// A bookmark follows its folder into the Trash, where emptying it would take new writing too.
#[cfg(any(target_os = "ios", target_os = "macos", test))]
fn is_in_trash(path: &Path) -> bool {
    path.components().any(|c| c.as_os_str() == ".Trash" || c.as_os_str() == ".Trashes")
}

/// Shows the folder picker; the chosen folder's path, or None when cancelled.
/// `keep`: it becomes the library, opened again at every launch; otherwise
/// (a template to import) it is open for this session only.
#[tauri::command]
pub async fn pick_folder(app: AppHandle, window: tauri::WebviewWindow, keep: bool) -> Result<Option<String>, String> {
    crate::lock::refuse_if_locked()?;
    let file = bookmark_path(&app)?;
    #[cfg(target_os = "ios")]
    {
        let picked = ios::pick(&window).await?;
        let Some((path, bookmark)) = picked else { return Ok(None) };
        if keep {
            remember(&file, &bookmark)?;
        }
        Ok(Some(path))
    }
    #[cfg(not(target_os = "ios"))]
    {
        let _ = (window, file, keep);
        Err(crate::i18n::tr("Choose the library folder in Settings ▸ Library."))
    }
}

/// At launch: reopens the bookmarked library folder (iOS, Mac App Store) and points
/// root.txt at where it is now. Nothing to do without a bookmark.
pub fn restore(app: &AppHandle) {
    if cfg!(target_os = "macos") && !is_sandboxed() {
        return;
    }
    let Ok(file) = bookmark_path(app) else { return };
    let Ok(bookmark) = std::fs::read(&file) else { return };
    #[cfg(target_os = "ios")]
    let reopened = ios::reopen(&bookmark);
    #[cfg(target_os = "macos")]
    let reopened = mac::reopen(&bookmark, true);
    #[cfg(any(target_os = "ios", target_os = "macos"))]
    match reopened {
        // Put back from the Trash, it opens again: the bookmark stays.
        Ok((path, _)) if is_in_trash(Path::new(&path)) => log::warn!("the library folder is in the Trash"),
        Ok((path, refreshed)) => {
            if let Some(Err(e)) = refreshed.map(|fresh| remember(&file, &fresh)) {
                log::warn!("could not refresh the library bookmark: {e}");
            }
            let config = app.path().app_config_dir().map_err(|e| e.to_string());
            if let Err(e) = config.and_then(|c| crate::commands::root::set_root(&c, &path)) {
                log::warn!("the bookmarked library can't be used: {e}");
            }
        }
        // The folder is gone or no longer shared: the library falls back to the app's own.
        Err(e) => log::warn!("could not reopen the library folder: {e}"),
    }
    #[cfg(not(any(target_os = "ios", target_os = "macos")))]
    let _ = bookmark;
}

#[cfg(target_os = "macos")]
mod mac {
    use std::path::Path;

    use objc2::runtime::Bool;
    use objc2_foundation::{NSData, NSString, NSURL, NSURLBookmarkCreationOptions, NSURLBookmarkResolutionOptions};

    /// `scoped`: reopenable by the sandboxed app at its next launch.
    pub fn bookmark(path: &Path, scoped: bool) -> Result<Vec<u8>, String> {
        let url = NSURL::fileURLWithPath_isDirectory(&NSString::from_str(&path.to_string_lossy()), true);
        bookmark_url(&url, scoped)
    }

    fn bookmark_url(url: &NSURL, scoped: bool) -> Result<Vec<u8>, String> {
        let options = if scoped { NSURLBookmarkCreationOptions::WithSecurityScope } else { NSURLBookmarkCreationOptions::empty() };
        url.bookmarkDataWithOptions_includingResourceValuesForKeys_relativeToURL_error(options, None, None)
            .map(|data| data.to_vec())
            .map_err(|e| e.localizedDescription().to_string())
    }

    /// The bookmarked folder, opened until Margin quits; a fresh bookmark when the old one went stale.
    pub fn reopen(bookmark: &[u8], scoped: bool) -> Result<(String, Option<Vec<u8>>), String> {
        let options = if scoped { NSURLBookmarkResolutionOptions::WithSecurityScope } else { NSURLBookmarkResolutionOptions::empty() };
        let mut stale = Bool::NO;
        // SAFETY: `stale` outlives the call; damaged data is reported as an error.
        let url = unsafe {
            NSURL::URLByResolvingBookmarkData_options_relativeToURL_bookmarkDataIsStale_error(&NSData::with_bytes(bookmark), options, None, &mut stale)
        }
        .map_err(|e| e.localizedDescription().to_string())?;
        // SAFETY: a URL resolved from the app's own bookmark.
        if scoped && !unsafe { url.startAccessingSecurityScopedResource() } {
            return Err(crate::i18n::tr("Margin wasn’t allowed into that folder."));
        }
        let path = url.path().map(|p| p.to_string()).ok_or_else(|| crate::i18n::tr("That folder has no path."))?;
        let refreshed = if stale.as_bool() { bookmark_url(&url, scoped).ok() } else { None };
        Ok((path, refreshed))
    }
}

#[cfg(target_os = "ios")]
mod ios {
    use std::cell::RefCell;

    use objc2::rc::Retained;
    use objc2::runtime::{NSObject, NSObjectProtocol};
    use objc2::{define_class, msg_send, DefinedClass, MainThreadMarker, MainThreadOnly};
    use objc2_foundation::{NSArray, NSData, NSURL, NSURLBookmarkCreationOptions, NSURLBookmarkResolutionOptions};
    use objc2_ui_kit::{UIDocumentPickerDelegate, UIDocumentPickerViewController};
    use objc2_uniform_type_identifiers::UTTypeFolder;
    use tokio::sync::oneshot;

    type Answer = Option<(String, Vec<u8>)>;

    pub struct Ivars {
        reply: RefCell<Option<oneshot::Sender<Result<Answer, String>>>>,
    }

    define_class!(
        // SAFETY: NSObject has no subclassing requirements; the delegate lives on the main thread.
        #[unsafe(super(NSObject))]
        #[thread_kind = MainThreadOnly]
        #[name = "MarginLibraryFolderPicker"]
        #[ivars = Ivars]
        pub struct Delegate;

        unsafe impl NSObjectProtocol for Delegate {}

        unsafe impl UIDocumentPickerDelegate for Delegate {
            #[unsafe(method(documentPicker:didPickDocumentsAtURLs:))]
            fn did_pick(&self, _picker: &UIDocumentPickerViewController, urls: &NSArray<NSURL>) {
                let answer = urls.firstObject().map(|url| keep(&url)).transpose().map(|a| a.flatten());
                self.answer(answer);
            }

            #[unsafe(method(documentPickerWasCancelled:))]
            fn cancelled(&self, _picker: &UIDocumentPickerViewController) {
                self.answer(Ok(None));
            }
        }
    );

    impl Delegate {
        fn new(mtm: MainThreadMarker, reply: oneshot::Sender<Result<Answer, String>>) -> Retained<Self> {
            let this = Self::alloc(mtm).set_ivars(Ivars { reply: RefCell::new(Some(reply)) });
            // SAFETY: NSObject's init on a freshly allocated instance.
            unsafe { msg_send![super(this), init] }
        }

        fn answer(&self, answer: Result<Answer, String>) {
            if let Some(reply) = self.ivars().reply.borrow_mut().take() {
                let _ = reply.send(answer);
            }
            // The picker only borrows its delegate: release the one we kept alive.
            KEEP.with(|k| k.borrow_mut().take());
        }
    }

    thread_local! {
        // The picker holds its delegate weakly; this keeps it alive until it answers.
        static KEEP: RefCell<Option<Retained<Delegate>>> = const { RefCell::new(None) };
    }

    /// Opens the folder for this session and makes a bookmark to open it at the next launch.
    fn keep(url: &NSURL) -> Result<Option<(String, Vec<u8>)>, String> {
        // SAFETY: a URL handed over by the document picker.
        if !unsafe { url.startAccessingSecurityScopedResource() } {
            return Err(crate::i18n::tr("Margin wasn’t allowed into that folder."));
        }
        let bookmark = url
            .bookmarkDataWithOptions_includingResourceValuesForKeys_relativeToURL_error(NSURLBookmarkCreationOptions::empty(), None, None)
            .map_err(|e| e.localizedDescription().to_string())?;
        let path = url.path().map(|p| p.to_string()).ok_or_else(|| crate::i18n::tr("That folder has no path."))?;
        Ok(Some((path, bookmark.to_vec())))
    }

    pub async fn pick(window: &tauri::WebviewWindow) -> Result<Answer, String> {
        let (tx, rx) = oneshot::channel();
        window
            .with_webview(move |webview| {
                let Some(mtm) = MainThreadMarker::new() else { return };
                // SAFETY: Tauri's live WKWebView and controller, on the main thread (with_webview).
                let Some(host) = (unsafe { crate::presenter::top_controller(webview.inner(), webview.view_controller()) }) else { return };
                // SAFETY: a framework constant, always present on iOS 14 and later.
                let types = NSArray::from_slice(&[unsafe { UTTypeFolder }]);
                // Opening (not copying): the library stays where it is, in iCloud Drive or wherever.
                let picker = UIDocumentPickerViewController::initForOpeningContentTypes(UIDocumentPickerViewController::alloc(mtm), &types);
                let delegate = Delegate::new(mtm, tx);
                picker.setDelegate(Some(objc2::runtime::ProtocolObject::from_ref(&*delegate)));
                KEEP.with(|k| *k.borrow_mut() = Some(delegate));
                host.presentViewController_animated_completion(&picker, true, None);
            })
            .map_err(|e| e.to_string())?;
        rx.await.map_err(|_| crate::i18n::tr("The folder picker closed without an answer."))?
    }

    /// The bookmarked folder, opened for this session; a fresh bookmark when the old one went stale.
    pub fn reopen(bookmark: &[u8]) -> Result<(String, Option<Vec<u8>>), String> {
        let data = NSData::with_bytes(bookmark);
        let mut stale = objc2::runtime::Bool::NO;
        // SAFETY: bookmark data Margin itself created; `stale` outlives the call.
        let url = unsafe {
            NSURL::URLByResolvingBookmarkData_options_relativeToURL_bookmarkDataIsStale_error(
                &data,
                NSURLBookmarkResolutionOptions::empty(),
                None,
                &mut stale,
            )
        }
        .map_err(|e| e.localizedDescription().to_string())?;
        // SAFETY: a URL resolved from the app's own bookmark.
        if !unsafe { url.startAccessingSecurityScopedResource() } {
            return Err(crate::i18n::tr("Margin wasn’t allowed into that folder."));
        }
        let path = url.path().map(|p| p.to_string()).ok_or_else(|| crate::i18n::tr("That folder has no path."))?;
        let refreshed = if stale.as_bool() {
            url.bookmarkDataWithOptions_includingResourceValuesForKeys_relativeToURL_error(NSURLBookmarkCreationOptions::empty(), None, None)
                .ok()
                .map(|d| d.to_vec())
        } else {
            None
        };
        Ok((path, refreshed))
    }
}

#[cfg(test)]
mod tests {
    use super::{is_in_trash, remember};
    use std::path::Path;

    #[test]
    fn a_library_in_the_trash_is_noticed() {
        assert!(is_in_trash(Path::new("/Users/me/.Trash/Writing")));
        assert!(is_in_trash(Path::new("/Volumes/USB/.Trashes/501/Writing")));
        assert!(!is_in_trash(Path::new("/Users/me/Documents/Trash/Writing")));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn a_bookmark_finds_its_folder_again_after_a_move() {
        let dir = tempfile::tempdir().unwrap();
        let old = dir.path().join("Writing");
        let new = dir.path().join("Moved");
        std::fs::create_dir(&old).unwrap();
        // Security scope exists only inside the sandbox (scripts/test-sandbox.sh runs this there too).
        let scoped = crate::library_folder::is_sandboxed();
        let bookmark = super::mac::bookmark(&old, scoped).unwrap();
        std::fs::rename(&old, &new).unwrap();

        let (path, _) = super::mac::reopen(&bookmark, scoped).unwrap();

        assert_eq!(std::path::Path::new(&path).canonicalize().unwrap(), new.canonicalize().unwrap());
    }

    /// scripts/test-sandbox.sh sets the variable: its tests must really be in the sandbox.
    #[cfg(target_os = "macos")]
    #[test]
    fn the_sandbox_is_noticed_and_holds_the_default_library() {
        let expected = std::env::var_os("MARGIN_EXPECT_SANDBOX").is_some();
        assert_eq!(super::is_sandboxed(), expected);
        let library = crate::commands::root::default_root();
        assert_eq!(library.to_string_lossy().contains("/Library/Containers/"), expected, "{}", library.display());
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn a_damaged_bookmark_is_an_error() {
        assert!(super::mac::reopen(b"not a bookmark", false).is_err());
    }

    #[test]
    fn remembering_replaces_the_last_bookmark() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("config").join("library-bookmark.bin");
        remember(&file, b"first").unwrap();
        remember(&file, b"second").unwrap();
        assert_eq!(std::fs::read(file).unwrap(), b"second");
    }
}

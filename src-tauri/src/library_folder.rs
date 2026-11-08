//! A library anywhere in Files (iPhone, iPad): iCloud Drive, Dropbox, a USB
//! drive. iOS lets an app into a folder outside its own only through the
//! document picker, and only until it quits — unless it keeps a
//! security-scoped bookmark. Margin keeps one for the chosen library and opens
//! it again at every launch, before the page reads anything, following the
//! folder if it moved. This is how the Mac and iPhone share a library through
//! iCloud Drive without an iCloud container (which needs a paid membership).
//!
//! The Mac chooses folders with an ordinary open panel (no bookmark needed for
//! a non-sandboxed app); there this command just says so.

use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

const BOOKMARK_FILE: &str = "library-bookmark.bin";

fn bookmark_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_config_dir().map(|d| d.join(BOOKMARK_FILE)).map_err(|e| e.to_string())
}

/// Saves the bookmark for the chosen library (replacing the last one).
#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
fn remember(file: &Path, bookmark: &[u8]) -> Result<(), String> {
    if let Some(dir) = file.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    std::fs::write(file, bookmark).map_err(|e| e.to_string())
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

/// At launch: reopens the bookmarked library folder (iOS) and points
/// root.txt at where it is now. Nothing to do without a bookmark.
pub fn restore(app: &AppHandle) {
    let Ok(file) = bookmark_path(app) else { return };
    let Ok(bookmark) = std::fs::read(&file) else { return };
    #[cfg(target_os = "ios")]
    match ios::reopen(&bookmark) {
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
    #[cfg(not(target_os = "ios"))]
    let _ = bookmark;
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
    use super::remember;

    #[test]
    fn remembering_replaces_the_last_bookmark() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("config").join("library-bookmark.bin");
        remember(&file, b"first").unwrap();
        remember(&file, b"second").unwrap();
        assert_eq!(std::fs::read(file).unwrap(), b"second");
    }
}

//! AppleScript: Margin's scripting dictionary (resources/Margin.sdef).
//!
//! `new document`, `open document` and `search for` become the same margin://
//! links the Shortcuts app uses, handled (and checked) by the page exactly like
//! those (src/app/urlLinks.ts). `front document path` and `front document text`
//! read the open document's saved file. macOS asks the writer before another
//! app may script Margin, so these need no token.

// AppleScript is the Mac's: on iOS only the page's front-document report remains.
#![cfg_attr(not(target_os = "macos"), allow(dead_code))]

use std::sync::{Mutex, OnceLock};

use tauri::{AppHandle, Emitter};

/// Event the main window turns into a margin:// link (src/app/urlLinks.ts).
pub const SCRIPT_LINK_EVENT: &str = "margin:script-link";

static APP: OnceLock<AppHandle> = OnceLock::new();
/// The open document, library-relative, as the page reports it.
static FRONT: Mutex<Option<String>> = Mutex::new(None);

fn query(pairs: &[(&str, &str)]) -> String {
    url::form_urlencoded::Serializer::new(String::new()).extend_pairs(pairs).finish()
}

/// The margin:// link for a scripting command, or None when it has nothing to act on.
pub fn link_for(command: &str, direct: Option<&str>, text: Option<&str>, title: Option<&str>) -> Option<String> {
    match command {
        "new" => {
            let mut pairs = vec![("text", text.unwrap_or(""))];
            if let Some(title) = title.filter(|t| !t.trim().is_empty()) {
                pairs.push(("title", title));
            }
            Some(format!("margin://new?{}", query(&pairs)))
        }
        "open" => direct.filter(|p| !p.trim().is_empty()).map(|p| format!("margin://open?{}", query(&[("path", p.trim())]))),
        "search" => direct.filter(|q| !q.trim().is_empty()).map(|q| format!("margin://search?{}", query(&[("q", q)]))),
        _ => None,
    }
}

/// The page tells the Rust side which document is open (for `front document …`).
#[tauri::command]
pub fn set_front_document(id: Option<String>) {
    *FRONT.lock().unwrap_or_else(|e| e.into_inner()) = id;
}

fn front_document() -> Option<String> {
    FRONT.lock().unwrap_or_else(|e| e.into_inner()).clone()
}

fn send_link(url: String) {
    if let Some(Err(err)) = APP.get().map(|app| app.emit_to("main", SCRIPT_LINK_EVENT, url)) {
        log::warn!("AppleScript command not delivered: {err}");
    }
}

fn front_text() -> Result<String, String> {
    crate::lock::refuse_if_locked()?;
    let app = APP.get().ok_or_else(|| crate::i18n::tr("Margin isn’t ready yet."))?;
    let id = front_document().ok_or_else(|| crate::i18n::tr("No document is open in Margin."))?;
    let root = crate::commands::current_root(app)?;
    crate::commands::files::read_file(&root, &id)
}

#[cfg(target_os = "macos")]
mod cocoa {
    use objc2::rc::Retained;
    use objc2::runtime::AnyObject;
    use objc2::{define_class, ClassType};
    use objc2_foundation::{NSScriptCommand, NSString};

    use super::{front_document, front_text, link_for, send_link};

    /// errAEEventFailed: shown by Script Editor with our message.
    const FAILED: isize = -10000;

    fn string_of(object: Option<Retained<AnyObject>>) -> Option<String> {
        object?.downcast::<NSString>().ok().map(|s| s.to_string())
    }

    fn argument(command: &NSScriptCommand, key: &str) -> Option<String> {
        let args = command.evaluatedArguments()?;
        string_of(args.objectForKey(&NSString::from_str(key)))
    }

    fn direct(command: &NSScriptCommand) -> Option<String> {
        string_of(command.directParameter())
    }

    fn fail(command: &NSScriptCommand, message: &str) {
        command.setScriptErrorNumber(FAILED);
        command.setScriptErrorString(Some(&NSString::from_str(message)));
    }

    fn text(value: String) -> Option<Retained<AnyObject>> {
        Some(Retained::into_super(Retained::into_super(NSString::from_str(&value))))
    }

    fn run_link(command: &NSScriptCommand, kind: &str) {
        let link = link_for(kind, direct(command).as_deref(), argument(command, "text").as_deref(), argument(command, "title").as_deref());
        match link {
            Some(url) => send_link(url),
            None => fail(command, &crate::i18n::tr("Say which document or words, for example: open document \"Welcome.md\".")),
        }
    }

    define_class!(
        #[unsafe(super(NSScriptCommand))]
        #[name = "MarginNewDocumentCommand"]
        pub struct NewDocument;
        impl NewDocument {
            #[unsafe(method_id(performDefaultImplementation))]
            fn perform(&self) -> Option<Retained<AnyObject>> {
                run_link(self, "new");
                None
            }
        }
    );

    define_class!(
        #[unsafe(super(NSScriptCommand))]
        #[name = "MarginOpenDocumentCommand"]
        pub struct OpenDocument;
        impl OpenDocument {
            #[unsafe(method_id(performDefaultImplementation))]
            fn perform(&self) -> Option<Retained<AnyObject>> {
                run_link(self, "open");
                None
            }
        }
    );

    define_class!(
        #[unsafe(super(NSScriptCommand))]
        #[name = "MarginSearchCommand"]
        pub struct Search;
        impl Search {
            #[unsafe(method_id(performDefaultImplementation))]
            fn perform(&self) -> Option<Retained<AnyObject>> {
                run_link(self, "search");
                None
            }
        }
    );

    define_class!(
        #[unsafe(super(NSScriptCommand))]
        #[name = "MarginFrontPathCommand"]
        pub struct FrontPath;
        impl FrontPath {
            #[unsafe(method_id(performDefaultImplementation))]
            fn perform(&self) -> Option<Retained<AnyObject>> {
                // Even the file name is private while Margin is locked.
                let front = crate::lock::refuse_if_locked()
                    .and_then(|()| front_document().ok_or_else(|| crate::i18n::tr("No document is open in Margin.")));
                match front {
                    Ok(id) => text(id),
                    Err(message) => {
                        fail(self, &message);
                        None
                    }
                }
            }
        }
    );

    define_class!(
        #[unsafe(super(NSScriptCommand))]
        #[name = "MarginFrontTextCommand"]
        pub struct FrontText;
        impl FrontText {
            #[unsafe(method_id(performDefaultImplementation))]
            fn perform(&self) -> Option<Retained<AnyObject>> {
                match front_text() {
                    Ok(value) => text(value),
                    Err(message) => {
                        fail(self, &message);
                        None
                    }
                }
            }
        }
    );

    /// Cocoa Scripting finds command classes by name, so they must exist before a script runs.
    pub fn register() {
        let _ = (NewDocument::class(), OpenDocument::class(), Search::class(), FrontPath::class(), FrontText::class());
    }
}

/// Call once at startup.
pub fn init(app: &AppHandle) {
    let _ = APP.set(app.clone());
    #[cfg(target_os = "macos")]
    cocoa::register();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn commands_become_the_same_links_shortcuts_use() {
        assert_eq!(link_for("new", None, Some("Hello world & more"), Some("Inbox")).unwrap(), "margin://new?text=Hello+world+%26+more&title=Inbox");
        assert_eq!(link_for("new", None, None, Some("  ")).unwrap(), "margin://new?text=");
        assert_eq!(link_for("open", Some(" Research/Earth.md "), None, None).unwrap(), "margin://open?path=Research%2FEarth.md");
        assert_eq!(link_for("search", Some("rabbit hole"), None, None).unwrap(), "margin://search?q=rabbit+hole");
        assert_eq!(link_for("open", Some(""), None, None), None);
        assert_eq!(link_for("delete", Some("x"), None, None), None);
    }

    #[test]
    fn the_front_document_follows_the_page() {
        set_front_document(Some("Research/Earth.md".into()));
        assert_eq!(front_document().as_deref(), Some("Research/Earth.md"));
        set_front_document(None);
        assert_eq!(front_document(), None);
    }
}

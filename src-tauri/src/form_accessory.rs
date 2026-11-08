//! iPhone and iPad: WebKit puts its own "form assistant" bar (▲ ▼ Done) above
//! the keyboard whenever text has focus. In a writing app it is noise, and it
//! covers Margin's own markup bar (src/features/document/KeyboardBar.tsx).
//! Native writing apps (Notes, iA Writer) have no such bar; this removes it by
//! giving WebKit's text view no input accessory view, the same way Capacitor's
//! Keyboard plugin does (`hideFormAccessoryBar`).

#[cfg(target_os = "ios")]
pub fn hide() {
    use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
    use objc2::sel;

    /// `-[WKContentView inputAccessoryView]`, replaced: no bar.
    extern "C-unwind" fn no_accessory_view(_this: *mut AnyObject, _cmd: Sel) -> *mut AnyObject {
        std::ptr::null_mut()
    }

    // WebKit's private text view; if a future iOS renames it, the bar simply stays.
    let Some(class) = AnyClass::get(c"WKContentView") else {
        log::warn!("WKContentView not found: the form accessory bar stays");
        return;
    };
    // SAFETY: the replacement has the getter's signature (id self, SEL _cmd) -> id,
    // matching the "@@:" type encoding, and returns nil, which UIKit allows.
    unsafe {
        let imp: Imp = std::mem::transmute::<extern "C-unwind" fn(*mut AnyObject, Sel) -> *mut AnyObject, Imp>(no_accessory_view);
        objc2::ffi::class_replaceMethod(class as *const AnyClass as *mut AnyClass, sel!(inputAccessoryView), imp, c"@@:".as_ptr());
    }
}

#[cfg(not(target_os = "ios"))]
pub fn hide() {}

//! App lock (Settings ▸ Privacy ▸ Lock Margin): while locked the window shows
//! only the lock screen, AppleScript can't read the text and Settings can't be
//! opened. The state lives here, not in the page: only a successful macOS
//! authentication (Touch ID, or the Mac's password as fallback) clears it.
//!
//! This keeps people at an unlocked Mac from reading your writing in Margin. It
//! does not encrypt anything: documents are ordinary files (FileVault protects
//! them on disk).

use std::sync::atomic::{AtomicBool, Ordering};

use crate::i18n::tr;

static LOCKED: AtomicBool = AtomicBool::new(false);
/// One authentication prompt at a time.
static PROMPTING: AtomicBool = AtomicBool::new(false);

pub fn is_locked() -> bool {
    LOCKED.load(Ordering::SeqCst)
}

/// The refusal for anything that would show text while Margin is locked.
pub fn refuse_if_locked() -> Result<(), String> {
    if is_locked() {
        Err(tr("Margin is locked."))
    } else {
        Ok(())
    }
}

/// What macOS answered: the owner, a cancel, or a failure with its message.
#[derive(Debug, PartialEq, Eq)]
pub enum Answer {
    Granted,
    Cancelled,
    Failed(String),
}

/// Applies an answer to the lock: only `Granted` unlocks.
fn settle(answer: Answer) -> Result<bool, String> {
    match answer {
        Answer::Granted => {
            LOCKED.store(false, Ordering::SeqCst);
            Ok(true)
        }
        Answer::Cancelled => Ok(false),
        Answer::Failed(message) => Err(message),
    }
}

/// Runs `ask` unless a prompt is already showing (then: not unlocked).
fn prompt_once(ask: impl FnOnce() -> Answer) -> Result<bool, String> {
    if !is_locked() {
        return Ok(true);
    }
    if PROMPTING.swap(true, Ordering::SeqCst) {
        return Ok(false);
    }
    let result = settle(ask());
    PROMPTING.store(false, Ordering::SeqCst);
    result
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LockInfo {
    locked: bool,
    /// macOS can authenticate the owner here (Touch ID or the Mac's password).
    available: bool,
    touch_id: bool,
    /// iPhone and iPad with Face ID.
    face_id: bool,
}

#[tauri::command]
pub fn app_lock_info() -> LockInfo {
    let (available, touch_id, face_id) = auth::capabilities();
    LockInfo { locked: is_locked(), available, touch_id, face_id }
}

/// Locks Margin now; the page hides everything but the lock screen.
#[tauri::command]
pub fn app_lock(app: tauri::AppHandle) {
    LOCKED.store(true, Ordering::SeqCst);
    crate::settings_window::close(&app);
}

/// Asks macOS for the owner; true when Margin is unlocked.
#[tauri::command]
pub async fn app_unlock(reason: String) -> Result<bool, String> {
    let reason: String = reason.chars().take(200).collect();
    tauri::async_runtime::spawn_blocking(move || prompt_once(|| auth::ask(&reason)))
        .await
        .map_err(|e| e.to_string())?
}

// LocalAuthentication is the same framework on the Mac (Touch ID or password)
// and on iPhone and iPad (Face ID, Touch ID or passcode).
#[cfg(any(target_os = "macos", target_os = "ios"))]
mod auth {
    use std::sync::{mpsc, Mutex};
    use std::time::Duration;

    use block2::RcBlock;
    use objc2::runtime::Bool;
    use objc2_foundation::{NSError, NSString};
    use objc2_local_authentication::{LABiometryType, LAContext, LAError, LAPolicy};

    use super::Answer;

    /// Longer than anyone takes to type a password; then the prompt counts as cancelled.
    const PROMPT_TIMEOUT: Duration = Duration::from_secs(300);

    /// (owner authentication available, Touch ID, Face ID).
    pub fn capabilities() -> (bool, bool, bool) {
        // SAFETY: a fresh LAContext, used on this thread only.
        unsafe {
            let context = LAContext::new();
            let available = context.canEvaluatePolicy_error(LAPolicy::DeviceOwnerAuthentication).is_ok();
            let biometrics = context.canEvaluatePolicy_error(LAPolicy::DeviceOwnerAuthenticationWithBiometrics).is_ok();
            let kind = context.biometryType();
            (available, biometrics && kind == LABiometryType::TouchID, biometrics && kind == LABiometryType::FaceID)
        }
    }

    fn is_cancel(code: isize) -> bool {
        [LAError::UserCancel, LAError::SystemCancel, LAError::AppCancel, LAError::UserFallback]
            .iter()
            .any(|c| c.0 == code)
    }

    pub fn ask(reason: &str) -> Answer {
        let (tx, rx) = mpsc::channel::<Answer>();
        let tx = Mutex::new(Some(tx));
        // SAFETY: the context lives on this thread until the reply arrives (or times
        // out); the reply block only sends a value over a channel.
        unsafe {
            let context = LAContext::new();
            let reply = RcBlock::new(move |granted: Bool, error: *mut NSError| {
                let answer = if granted.as_bool() {
                    Answer::Granted
                } else if let Some(error) = error.as_ref() {
                    if is_cancel(error.code()) {
                        Answer::Cancelled
                    } else {
                        Answer::Failed(error.localizedDescription().to_string())
                    }
                } else {
                    Answer::Cancelled
                };
                if let Some(tx) = tx.lock().unwrap_or_else(|e| e.into_inner()).take() {
                    let _ = tx.send(answer);
                }
            });
            context.evaluatePolicy_localizedReason_reply(LAPolicy::DeviceOwnerAuthentication, &NSString::from_str(reason), &reply);
            let answer = rx.recv_timeout(PROMPT_TIMEOUT).unwrap_or(Answer::Cancelled);
            context.invalidate();
            answer
        }
    }
}

#[cfg(not(any(target_os = "macos", target_os = "ios")))]
mod auth {
    use super::Answer;

    pub fn capabilities() -> (bool, bool, bool) {
        (false, false, false)
    }

    pub fn ask(_reason: &str) -> Answer {
        Answer::Failed(crate::i18n::tr("Locking needs macOS."))
    }
}

/// The lock is one process-wide flag: tests that touch it, here or in other
/// modules, take turns through this guard.
#[cfg(test)]
pub(crate) mod test_support {
    use super::{Ordering, LOCKED, PROMPTING};
    use std::sync::{Mutex, MutexGuard};

    static SERIAL: Mutex<()> = Mutex::new(());

    /// Holds the lock state for one test, starting `locked` or not.
    pub(crate) fn hold(locked: bool) -> MutexGuard<'static, ()> {
        let guard = SERIAL.lock().unwrap_or_else(|e| e.into_inner());
        set_locked(locked);
        PROMPTING.store(false, Ordering::SeqCst);
        guard
    }

    pub(crate) fn set_locked(locked: bool) {
        LOCKED.store(locked, Ordering::SeqCst);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn locked() -> std::sync::MutexGuard<'static, ()> {
        test_support::hold(true)
    }

    #[test]
    fn only_the_owner_unlocks() {
        let _g = locked();
        assert_eq!(prompt_once(|| Answer::Cancelled), Ok(false));
        assert!(is_locked());
        assert_eq!(prompt_once(|| Answer::Failed("Too many attempts".into())), Err("Too many attempts".into()));
        assert!(is_locked());
        assert_eq!(prompt_once(|| Answer::Granted), Ok(true));
        assert!(!is_locked());
    }

    #[test]
    fn a_second_prompt_while_one_shows_does_nothing() {
        let _g = locked();
        PROMPTING.store(true, Ordering::SeqCst);
        assert_eq!(prompt_once(|| Answer::Granted), Ok(false));
        assert!(is_locked(), "the second request must not unlock");
        PROMPTING.store(false, Ordering::SeqCst);
        LOCKED.store(false, Ordering::SeqCst);
    }

    #[test]
    fn reading_text_is_refused_while_locked() {
        let _g = locked();
        assert!(refuse_if_locked().is_err());
        LOCKED.store(false, Ordering::SeqCst);
        assert!(refuse_if_locked().is_ok());
    }

    #[test]
    fn unlocked_already_needs_no_prompt() {
        let _g = locked();
        LOCKED.store(false, Ordering::SeqCst);
        assert_eq!(prompt_once(|| panic!("no prompt when unlocked")), Ok(true));
    }
}

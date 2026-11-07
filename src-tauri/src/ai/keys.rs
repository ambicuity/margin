//! API keys live in the macOS Keychain, never in settings files or the page.

use crate::i18n::{tr, trf};

const SERVICE: &str = "app.margin.ai";
const MAX_KEY_LEN: usize = 500;

fn entry(account: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, account).map_err(|e| trf("The Keychain isn’t available: {error}", &[("error", &e.to_string())]))
}

/// A key as pasted: trimmed, and plausible (no spaces or control characters).
pub fn clean_key(raw: &str) -> Result<String, String> {
    let key = raw.trim();
    if key.len() > MAX_KEY_LEN || key.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err(tr("That doesn’t look like an API key"));
    }
    Ok(key.to_string())
}

/// Stores the key, or removes it when `key` is empty.
pub fn store(account: &str, key: &str) -> Result<(), String> {
    let key = clean_key(key)?;
    let entry = entry(account)?;
    if key.is_empty() {
        return match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(trf("Couldn’t remove the key from the Keychain: {error}", &[("error", &e.to_string())])),
        };
    }
    entry.set_password(&key).map_err(|e| trf("Couldn’t save the key in the Keychain: {error}", &[("error", &e.to_string())]))
}

/// The stored key, if any.
pub fn load(account: &str) -> Result<Option<String>, String> {
    match entry(account)?.get_password() {
        Ok(key) => Ok(Some(key)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(trf("Couldn’t read the key from the Keychain: {error}", &[("error", &e.to_string())])),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keys_are_trimmed_and_checked() {
        assert_eq!(clean_key("  sk-abc \n").unwrap(), "sk-abc");
        assert_eq!(clean_key("").unwrap(), "");
        assert!(clean_key("sk abc").is_err());
        assert!(clean_key(&"x".repeat(501)).is_err());
    }
}

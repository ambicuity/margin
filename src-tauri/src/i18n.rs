//! Interface language for the native menus, from the same catalogues the page
//! uses (src/i18n/*.json: English text → translation). The language follows
//! the Mac's preferred languages for Margin (System Settings ▸ Language &
//! Region, including the per-app choice) and is handed to every page.

use std::collections::HashMap;
use std::sync::OnceLock;

const SUPPORTED: [&str; 5] = ["en", "de", "fr", "es", "it"];

fn catalogue_json(locale: &str) -> Option<&'static str> {
    match locale {
        "de" => Some(include_str!("../../src/i18n/de.json")),
        "fr" => Some(include_str!("../../src/i18n/fr.json")),
        "es" => Some(include_str!("../../src/i18n/es.json")),
        "it" => Some(include_str!("../../src/i18n/it.json")),
        _ => None,
    }
}

/// The first preferred language Margin speaks, else English.
pub fn pick(preferred: &[String]) -> &'static str {
    preferred
        .iter()
        .filter_map(|tag| tag.split(['-', '_']).next())
        .map(str::to_ascii_lowercase)
        .find_map(|base| SUPPORTED.iter().copied().find(|s| *s == base))
        .unwrap_or("en")
}

#[cfg(target_os = "macos")]
fn preferred_languages() -> Vec<String> {
    objc2_foundation::NSLocale::preferredLanguages().iter().map(|s| s.to_string()).collect()
}

#[cfg(not(target_os = "macos"))]
fn preferred_languages() -> Vec<String> {
    Vec::new()
}

struct State {
    locale: &'static str,
    entries: HashMap<String, String>,
}

static STATE: OnceLock<State> = OnceLock::new();

fn state() -> &'static State {
    STATE.get_or_init(|| {
        let locale = pick(&preferred_languages());
        let entries = catalogue_json(locale)
            .and_then(|json| serde_json::from_str(json).ok())
            .unwrap_or_default();
        State { locale, entries }
    })
}

pub fn locale() -> &'static str {
    state().locale
}

/// The English text in the interface language (English when not translated).
pub fn tr(text: &str) -> String {
    state().entries.get(text).cloned().unwrap_or_else(|| text.to_string())
}

/// `tr` with `{name}` placeholders filled in: `trf("Couldn’t open {file}", &[("file", name)])`.
pub fn trf(text: &str, vars: &[(&str, &str)]) -> String {
    vars.iter().fold(tr(text), |out, (name, value)| out.replace(&format!("{{{name}}}"), value))
}

/// Hands the language to every page before it loads (src/i18n/index.ts).
pub fn plugin<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("margin-locale")
        .js_init_script(format!("window.__MARGIN_LOCALE__ = {:?};", locale()))
        .build()
}

/// Opens where Margin's language is chosen: on the Mac System Settings ▸
/// General ▸ Language & Region; on iPhone and iPad Margin's own page in the
/// Settings app (Language appears there because Margin declares its localizations).
#[tauri::command]
pub fn open_language_settings() -> Result<(), String> {
    #[cfg(target_os = "ios")]
    {
        use objc2::MainThreadMarker;
        use objc2_foundation::{NSDictionary, NSURL};
        use objc2_ui_kit::{UIApplication, UIApplicationOpenSettingsURLString};
        let mtm = MainThreadMarker::new().ok_or_else(|| tr("Margin isn’t ready yet."))?;
        // SAFETY: a framework constant.
        let url = NSURL::URLWithString(unsafe { UIApplicationOpenSettingsURLString }).ok_or_else(|| tr("Margin isn’t ready yet."))?;
        // SAFETY: empty options and no completion handler are allowed.
        unsafe { UIApplication::sharedApplication(mtm).openURL_options_completionHandler(&url, &NSDictionary::new(), None) };
        Ok(())
    }
    #[cfg(not(target_os = "ios"))]
    {
        std::process::Command::new("open")
            .arg("x-apple.systempreferences:com.apple.Localization-Settings.extension")
            .spawn()
            .map(|_| ())
            .map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_the_first_supported_language() {
        let v = |xs: &[&str]| xs.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(pick(&v(&["de-DE", "en-US"])), "de");
        assert_eq!(pick(&v(&["ja-JP", "fr_CA"])), "fr");
        assert_eq!(pick(&v(&["ja"])), "en");
        assert_eq!(pick(&[]), "en");
    }

    #[test]
    fn placeholders_are_filled() {
        assert_eq!(trf("Couldn’t open {file} ({code})", &[("file", "a.md"), ("code", "2")]), "Couldn’t open a.md (2)");
    }

    #[test]
    fn every_catalogue_is_valid_json() {
        for locale in ["de", "fr", "es", "it"] {
            let parsed: Result<HashMap<String, String>, _> = serde_json::from_str(catalogue_json(locale).unwrap());
            assert!(parsed.is_ok(), "{locale}.json");
        }
    }
}

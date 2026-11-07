//! Spelling and grammar with macOS's own checker (NSSpellChecker, as in TextEdit
//! and Pages). The page sends the paragraphs on screen; this answers with the
//! ranges to underline, and on request the suggestions for one word. Learned
//! words go to the Mac's user dictionary, like in any Mac app; ignored words
//! last until Margin quits.
//!
//! WebKit's own spell checking in the editor marked nothing (it only checks
//! words as they are typed, and CodeMirror's redraws drop its marks), so Margin
//! checks the text itself and draws the underlines (editor/extensions/textCheck.ts).

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

/// Paragraphs per request, and characters per paragraph: a request stays quick.
const MAX_ITEMS: usize = 400;
const MAX_CHARS: usize = 20_000;
/// Marks per paragraph: a paragraph of gibberish doesn't flood the editor.
const MAX_ISSUES: usize = 200;
const MAX_WORD: usize = 100;

#[derive(Debug, Deserialize)]
pub struct CheckItem {
    text: String,
    /// "en", "de", …; none lets macOS decide.
    language: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Issue {
    /// UTF-16 offsets into the paragraph, as JavaScript strings count.
    pub from: usize,
    pub to: usize,
    pub kind: &'static str,
    /// For grammar: what is wrong, in the Mac's words.
    pub message: Option<String>,
    /// For grammar: the replacements macOS offers.
    pub corrections: Vec<String>,
}

/// Keeps issues inside the paragraph and in order; drops empty and overlapping ones.
fn tidy(mut issues: Vec<Issue>, len: usize) -> Vec<Issue> {
    issues.retain(|i| i.from < i.to && i.to <= len);
    issues.sort_by_key(|i| (i.from, i.to));
    let mut out: Vec<Issue> = Vec::with_capacity(issues.len());
    for issue in issues {
        if out.last().is_some_and(|last| issue.from < last.to) {
            continue;
        }
        out.push(issue);
        if out.len() == MAX_ISSUES {
            break;
        }
    }
    out
}

fn valid_language(language: Option<String>) -> Option<String> {
    language.filter(|l| !l.is_empty() && l.len() <= 16 && l.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-'))
}

/// Runs `job` on the main thread (AppKit's spell checker wants it) and waits for it.
async fn on_main<T: Send + 'static>(app: &AppHandle, job: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.run_on_main_thread(move || {
        let _ = tx.send(job());
    })
    .map_err(|e| e.to_string())?;
    rx.await.map_err(|e| e.to_string())
}

/// The issues in each paragraph, in order.
#[tauri::command]
pub async fn check_texts(app: AppHandle, items: Vec<CheckItem>, grammar: bool) -> Result<Vec<Vec<Issue>>, String> {
    crate::lock::refuse_if_locked()?;
    let items: Vec<CheckItem> = items.into_iter().take(MAX_ITEMS).collect();
    on_main(&app, move || {
        items
            .into_iter()
            .map(|item| {
                if item.text.chars().count() > MAX_CHARS {
                    return Vec::new();
                }
                let len = item.text.encode_utf16().count();
                tidy(mac::check(&item.text, valid_language(item.language).as_deref(), grammar), len)
            })
            .collect()
    })
    .await
}

/// What macOS suggests for a misspelled word.
#[tauri::command]
pub async fn spelling_guesses(app: AppHandle, word: String, language: Option<String>) -> Result<Vec<String>, String> {
    if word.is_empty() || word.chars().count() > MAX_WORD {
        return Ok(Vec::new());
    }
    on_main(&app, move || mac::guesses(&word, valid_language(language).as_deref())).await
}

/// Learn Spelling: the word joins the Mac's user dictionary.
#[tauri::command]
pub async fn learn_word(app: AppHandle, word: String) -> Result<(), String> {
    if word.is_empty() || word.chars().count() > MAX_WORD {
        return Ok(());
    }
    on_main(&app, move || mac::learn(&word)).await
}

/// Ignore Spelling: not marked again until Margin quits.
#[tauri::command]
pub async fn ignore_word(app: AppHandle, word: String) -> Result<(), String> {
    if word.is_empty() || word.chars().count() > MAX_WORD {
        return Ok(());
    }
    on_main(&app, move || mac::ignore(&word)).await
}

#[cfg(target_os = "macos")]
mod mac {
    use std::sync::OnceLock;

    use objc2::rc::Retained;
    use objc2::runtime::AnyObject;
    use objc2_app_kit::NSSpellChecker;
    use objc2_foundation::{NSArray, NSDictionary, NSNotFound, NSRange, NSString, NSValue};

    use super::Issue;

    /// One spell "document" for all of Margin, so ignored words apply everywhere.
    fn tag() -> isize {
        static TAG: OnceLock<isize> = OnceLock::new();
        *TAG.get_or_init(NSSpellChecker::uniqueSpellDocumentTag)
    }

    fn found(range: NSRange) -> bool {
        range.location != NSNotFound as usize && range.length > 0
    }

    fn spelling(checker: &NSSpellChecker, text: &NSString, language: Option<&NSString>, out: &mut Vec<Issue>) {
        let len = text.length();
        let mut start = 0usize;
        while start < len {
            // SAFETY: a null word count is allowed.
            let range = unsafe {
                checker.checkSpellingOfString_startingAt_language_wrap_inSpellDocumentWithTag_wordCount(
                    text, start as isize, language, false, tag(), std::ptr::null_mut(),
                )
            };
            if !found(range) || range.location < start {
                break;
            }
            out.push(Issue { from: range.location, to: range.location + range.length, kind: "spelling", message: None, corrections: Vec::new() });
            start = range.location + range.length;
        }
    }

    fn strings(value: Option<Retained<AnyObject>>) -> Vec<String> {
        value
            .and_then(|v| v.downcast::<NSArray>().ok())
            .map(|list| list.iter().filter_map(|s| s.downcast::<NSString>().ok()).map(|s| s.to_string()).collect())
            .unwrap_or_default()
    }

    fn grammar(checker: &NSSpellChecker, text: &NSString, language: Option<&NSString>, out: &mut Vec<Issue>) {
        let len = text.length();
        let mut start = 0usize;
        while start < len {
            let mut details: Option<Retained<NSArray<NSDictionary<NSString, AnyObject>>>> = None;
            // SAFETY: `details` receives an array of dictionaries, as declared.
            let sentence = unsafe {
                checker.checkGrammarOfString_startingAt_language_wrap_inSpellDocumentWithTag_details(
                    text, start as isize, language, false, tag(), Some(&mut details),
                )
            };
            if !found(sentence) || sentence.location < start {
                break;
            }
            for detail in details.iter().flat_map(|d| d.iter()) {
                let Some(range) = detail
                    .objectForKey(&NSString::from_str("NSGrammarRange"))
                    .and_then(|v| v.downcast::<NSValue>().ok())
                    .and_then(|v| v.get_range())
                else {
                    continue;
                };
                // Detail ranges count from the start of the sentence.
                let from = sentence.location + range.location;
                let message = detail
                    .objectForKey(&NSString::from_str("NSGrammarUserDescription"))
                    .and_then(|v| v.downcast::<NSString>().ok())
                    .map(|s| s.to_string());
                let corrections = strings(detail.objectForKey(&NSString::from_str("NSGrammarCorrections")));
                out.push(Issue { from, to: from + range.length, kind: "grammar", message, corrections });
            }
            start = sentence.location + sentence.length;
        }
    }

    pub fn check(text: &str, language: Option<&str>, with_grammar: bool) -> Vec<Issue> {
        let checker = NSSpellChecker::sharedSpellChecker();
        let text = NSString::from_str(text);
        let language = language.map(NSString::from_str);
        let mut out = Vec::new();
        spelling(&checker, &text, language.as_deref(), &mut out);
        if with_grammar {
            grammar(&checker, &text, language.as_deref(), &mut out);
        }
        out
    }

    pub fn guesses(word: &str, language: Option<&str>) -> Vec<String> {
        let checker = NSSpellChecker::sharedSpellChecker();
        let text = NSString::from_str(word);
        let language = language.map(NSString::from_str);
        checker
            .guessesForWordRange_inString_language_inSpellDocumentWithTag(NSRange::new(0, text.length()), &text, language.as_deref(), tag())
            .map(|list| list.iter().map(|s| s.to_string()).take(8).collect())
            .unwrap_or_default()
    }

    pub fn learn(word: &str) {
        NSSpellChecker::sharedSpellChecker().learnWord(&NSString::from_str(word));
    }

    pub fn ignore(word: &str) {
        NSSpellChecker::sharedSpellChecker().ignoreWord_inSpellDocumentWithTag(&NSString::from_str(word), tag());
    }
}

#[cfg(not(target_os = "macos"))]
mod mac {
    use super::Issue;
    pub fn check(_text: &str, _language: Option<&str>, _grammar: bool) -> Vec<Issue> {
        Vec::new()
    }
    pub fn guesses(_word: &str, _language: Option<&str>) -> Vec<String> {
        Vec::new()
    }
    pub fn learn(_word: &str) {}
    pub fn ignore(_word: &str) {}
}

#[cfg(test)]
mod tests {
    use super::*;

    fn spelling(from: usize, to: usize) -> Issue {
        Issue { from, to, kind: "spelling", message: None, corrections: Vec::new() }
    }

    #[test]
    fn tidy_keeps_issues_inside_in_order_without_overlaps() {
        let out = tidy(vec![spelling(10, 14), spelling(0, 4), spelling(2, 6), spelling(20, 40), spelling(5, 5)], 30);
        assert_eq!(out, vec![spelling(0, 4), spelling(10, 14)]);
    }

    #[test]
    fn only_plain_language_codes_reach_macos() {
        assert_eq!(valid_language(Some("en".into())), Some("en".into()));
        assert_eq!(valid_language(Some("pt_BR".into())), Some("pt_BR".into()));
        assert_eq!(valid_language(Some("".into())), None);
        assert_eq!(valid_language(Some("en; rm -rf".into())), None);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn macos_finds_misspellings_in_english_and_german() {
        let text = "This sentance has a mispelled word.";
        let found: Vec<&str> = mac::check(text, Some("en"), false)
            .iter()
            .map(|i| &text[i.from..i.to])
            .collect();
        assert_eq!(found, vec!["sentance", "mispelled"]);
        let german = "Ich habe einen Fehller gemacht.";
        let found: Vec<&str> = mac::check(german, Some("de"), false).iter().map(|i| &german[i.from..i.to]).collect();
        assert_eq!(found, vec!["Fehller"]);
        assert!(mac::guesses("sentance", Some("en")).iter().any(|g| g == "sentence"));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn macos_grammar_marks_an_agreement_error() {
        let text = "She have three cats.";
        let issues = mac::check(text, Some("en"), true);
        let grammar: Vec<&Issue> = issues.iter().filter(|i| i.kind == "grammar").collect();
        assert!(!grammar.is_empty(), "{issues:?}");
        assert!(text[grammar[0].from..grammar[0].to].contains("have"), "{issues:?}");
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn grammar_ranges_point_at_the_words_in_a_later_sentence() {
        let text = "The day was long and quiet. He go to school every morning.";
        let issues = mac::check(text, Some("en"), true);
        let grammar: Vec<&str> = issues.iter().filter(|i| i.kind == "grammar").map(|i| &text[i.from..i.to]).collect();
        assert!(grammar.iter().any(|g| g.contains("go")), "{grammar:?} in {issues:?}");
    }
}

//! Seeds a fresh root with the prototype's welcome library. The strings below
//! are copied verbatim from `Margin v2.dc.html` (`TXT`).

use crate::i18n::trf;
use std::fs;

use super::atomic::write_atomic;
use std::path::Path;

const WELCOME: &str = r####"# Welcome to Margin

Margin is a quiet place to write. Plain text in, beautiful pages out. Everything lives on this Mac, as ordinary files in your library folder.

## Focus
Press ⌘D to dim everything but the sentence you are writing. The Focus menu has Paragraph and Typewriter too. ⇧⌘↩ hides everything but your text.

## Start
Don’t worry about format. Write plain text first, then press ⌘R to see it typeset. Choose Split in the preview bar to write and read side by side.

## Organize
Folders, Recents and hashtags live in the sidebar; write a tag like #draft anywhere in a file. Drag a file onto a folder to move it, or onto Favorites to pin it. Click the title above to rename, tag or move this file.

## Write
⌘B bold, ⌘I italic, ⌘K link: press again to remove. Lists keep going when you press Return; press Return on an empty item to end the list. Tab indents, ⇧Tab outdents, ⌥↑ and ⌥↓ move lines.

- [x] Try a task list
- [ ] Click a box in preview to tick it

1. Numbered lists count for you
2. Brackets and quotes close themselves

> Select a word and type * to make it italic.

## Search
Press ⌘F to jump between headings or find any word in the document. ⇧⌘P searches commands, documents and text everywhere.

## Clean
The Focus menu checks your style (⌥⇧⌘D: fillers, clichés, redundancies, your own words) and colors parts of speech (⇧⌘D). Hide Authors (⇧⌘A) fades text you pasted, leaving only your own words.

## Shape
Pick a template in the preview bar, then export from the File menu: HTML, Markdown, Word, or PDF (⌘P).

## Embed
Put a file name on its own line to embed it: an image, a table, another document. See [[Content blocks]].

#guide"####;

/// The Welcome document on iPhone and iPad: what to tap, not which keys to press.
const WELCOME_IOS: &str = r####"# Welcome to Margin

Margin is a quiet place to write. Plain text in, beautiful pages out. Everything lives on this iPhone, as ordinary files you can also open in the Files app. To share one library with your Mac, choose a folder on iCloud Drive in Settings ▸ Library.

## Focus
Tap the View button at the bottom to dim everything but the sentence or paragraph you are writing, or to keep the line you are writing in the middle of the screen.

## Start
Don’t worry about format. Write plain text first, then tap ▶ at the top to see it typeset. Tap it again to go back to your text.

## Organize
Places, Recents and hashtags are on the first screen; write a tag like #draft anywhere in a file. Touch and hold a document for its menu, or swipe it left to move it to the Trash. Tap the title above to rename, tag or move this file.

## Write
The bar above the keyboard has headings, bold, italic, lists, tasks, links, quotes and code: tap again to remove. Lists keep going when you press return; press return on an empty item to end the list.

- [x] Try a task list
- [ ] Tap a box in preview to tick it

1. Numbered lists count for you
2. Brackets and quotes close themselves

> Select a word and type * to make it italic.

## Search
Tap the magnifying glass to search every document, or to find and replace in this one. The ••• button has every other command.

## Clean
The View menu also checks your style (fillers, clichés, redundancies, your own words) and colors parts of speech.

## Shape
Pick a template in the preview, then tap Share to export HTML, Markdown, Word or PDF: save it to Files, send it with AirDrop, or print it.

## Embed
Put a file name on its own line to embed it: an image, a table, another document. See [[Content blocks]].

#guide"####;

/// The Welcome for the device Margin runs on.
const fn welcome(mobile: bool) -> &'static str {
    if mobile {
        WELCOME_IOS
    } else {
        WELCOME
    }
}

const BLOCKS: &str = r####"# Content blocks

Write a file name on its own line, starting with a slash, and the preview pulls it in.

/margin.png

/Elements.csv

/Earth.md

Tables can also be written inline:

| Chapter | Title | Words |
|---|---|---|
| 1 | Down the Rabbit-Hole | 2,183 |
| 2 | The Pool of Tears | 2,091 |
| 3 | A Caucus-Race | 1,654 |

Links work too: [Project Gutenberg](https://www.gutenberg.org/ebooks/11).

#guide"####;

const TYPO: &str = r####"# Typography is the interface

Most of what we read on a screen is text. Getting the type right is not decoration; it is the work itself.

A good page is quiet. It gets out of the way so the words can do their job."####;

const A11: &str = r####"# Down the Rabbit-Hole

Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, “and what is the use of a book,” thought Alice “without pictures or conversations?”

So she was considering in her own mind (as well as she could, for the hot day made her feel very sleepy and stupid), whether the pleasure of making a daisy-chain would be worth the trouble of getting up and picking the daisies, when suddenly a [[1.2 The white rabbit]] with pink eyes ran close by her.

#alice"####;

const A12: &str = r####"# The White Rabbit

There was nothing so *very* remarkable in that; nor did Alice think it so *very* much out of the way to hear the Rabbit say to itself, “Oh dear! Oh dear! I shall be late!”

But when the Rabbit actually took a watch out of its waistcoat-pocket, and looked at it, and then hurried on, Alice started to her feet.

#alice"####;

const A13: &str = r####"# Down, Down, Down

The rabbit-hole went straight on like a tunnel for some way, and then dipped suddenly down, so suddenly that Alice had not a moment to think about stopping herself before she found herself falling down a very deep well.

Down, down, down. Would the fall *never* come to an end? “I must actually be getting somewhere near the so-called centre of the [[Earth]]. Let me see: that would be four thousand miles down, I think,” (for, you see, Alice had learnt several things of this sort in her lessons in the schoolroom, and though this was not a *very* good opportunity for showing off her knowledge, as there was no one to listen to her, still it was good practice to say it over) “yes, that’s about the right distance, but then I wonder what Latitude or Longitude I’ve got to?”

Presently she began again. “I wonder if I shall fall right *through* the earth! How funny it’ll seem to come out among the people that walk with their heads downward!”

#alice #draft"####;

const A21: &str = r####"# The Pool of Tears

“Curiouser and curiouser!” cried Alice (she was so much surprised, that for the moment she quite forgot how to speak good English); “now I’m opening out like the largest telescope that ever was! Good-bye, feet!”

#alice"####;

const EARTH: &str = r####"# Earth

The distance to the centre of the earth is roughly four thousand miles. Alice was not far off.

See also [[Research Chemistry]].

#research"####;

const CHEM: &str = r####"# Research Chemistry

Notes on the elements that make up the crust:

- Oxygen
- Silicon
- Aluminium
- Iron

Full table in /Elements.csv. Back to [[Earth]].

#research"####;

const CSV: &str = r####"Element,Symbol,Share of crust
Oxygen,O,46.1%
Silicon,Si,28.2%
Aluminium,Al,8.2%
Iron,Fe,5.6%"####;

const READING: &str = r####"# Reading list

- *Alice’s Adventures in Wonderland*, Lewis Carroll
- *Through the Looking-Glass*, Lewis Carroll
- *The Elements of Typographic Style*, Robert Bringhurst

#reading"####;

const LETTER: &str = r####"# Letter to the editor

Dear editor,

I am writing to say that the falling scene runs long. Consider cutting the part about Latitude.

#draft"####;

const IDEAS: &str = r####"Ideas

A story told entirely in footnotes.
A map of a city that only exists at night.
A rabbit who is always early."####;

/// Folders from the prototype's `seed()`: `mac` is the root itself,
/// `documents` is `Documents/`, `desktop` is `Desktop/`.
const FOLDERS: [&str; 5] = ["Alice in Wonderland", "Research", "Documents", "Documents/Drafts", "Desktop"];

const FILES: [(&str, &str); 13] = [
    ("Welcome.md", WELCOME),
    ("Content blocks.md", BLOCKS),
    ("Typography is the interface.md", TYPO),
    ("Alice in Wonderland/1.1 Down the rabbit hole.md", A11),
    ("Alice in Wonderland/1.2 The white rabbit.md", A12),
    ("Alice in Wonderland/1.3 Down down down.md", A13),
    ("Alice in Wonderland/2.1 Pool of tears.md", A21),
    ("Research/Earth.md", EARTH),
    ("Research/Research Chemistry.md", CHEM),
    ("Research/Elements.csv", CSV),
    ("Documents/Reading list.md", READING),
    ("Documents/Drafts/Letter to the editor.md", LETTER),
    ("Desktop/Ideas.txt", IDEAS),
];

/// Earlier versions of sample documents, by FNV-1a 64 fingerprint of their exact text.
/// A sample still identical to one of these was never edited, so it is safe to bring up to date.
const PREVIOUS_SAMPLES: &[(&str, u64)] = &[
    ("Welcome.md", 0xc515_6c72_330e_eb52),
    ("Content blocks.md", 0xaae7_5a67_6ea6_45dd),
    ("Alice in Wonderland/1.3 Down down down.md", 0x1a72_30a8_9f2f_e221),
];

fn fingerprint(bytes: &[u8]) -> u64 {
    bytes.iter().fold(0xcbf2_9ce4_8422_2325, |h, b| (h ^ u64::from(*b)).wrapping_mul(0x0100_0000_01b3))
}

/// The current text of a sample, for this device.
fn sample_text(rel: &str, mobile: bool) -> Option<&'static str> {
    if rel == "Welcome.md" {
        return Some(welcome(mobile));
    }
    FILES.iter().find(|(r, _)| *r == rel).map(|(_, text)| *text)
}

/// A sample the user never edited: identical to an earlier version — or, in the phone's own
/// library, to the Mac's Welcome (shortcuts and "this Mac"), which the phone has its own of.
fn is_unedited_old(rel: &str, bytes: &[u8], swap_for_phone: bool) -> bool {
    let fp = fingerprint(bytes);
    PREVIOUS_SAMPLES.iter().any(|(r, old)| *r == rel && *old == fp)
        || (swap_for_phone && rel == "Welcome.md" && bytes == WELCOME.as_bytes())
}

/// Replaces samples the user never edited with their current text (old shortcuts,
/// a missing image). Anything that differs from a known earlier version is left alone.
/// `swap_for_phone`: this is the iPhone's own library (never a folder shared with a Mac),
/// so a Welcome still exactly as the Mac's becomes the phone's.
pub fn refresh_unedited_samples(root: &Path, swap_for_phone: bool) -> Result<usize, String> {
    let mut updated = 0;
    for (rel, _) in PREVIOUS_SAMPLES {
        let path = root.join(rel);
        let Ok(bytes) = fs::read(&path) else { continue };
        if !is_unedited_old(rel, &bytes, swap_for_phone) {
            continue;
        }
        let Some(text) = sample_text(rel, swap_for_phone) else { continue };
        if bytes == text.as_bytes() {
            continue;
        }
        write_atomic(&path, text.as_bytes()).map_err(|e| format!("Can’t update {rel}: {e}"))?;
        updated += 1;
    }
    let image = root.join(SAMPLE_IMAGE);
    if updated > 0 && !image.exists() {
        fs::write(&image, SAMPLE_IMAGE_BYTES).map_err(|e| trf("Can’t write {file}: {error}", &[("file", SAMPLE_IMAGE), ("error", &e.to_string())]))?;
    }
    Ok(updated)
}

/// The image the "Content blocks" sample embeds with `/margin.png`.
const SAMPLE_IMAGE: &str = "margin.png";
const SAMPLE_IMAGE_BYTES: &[u8] = include_bytes!("../../icons/128x128@2x.png");

/// Writes the welcome library into `root`; existing files are left untouched.
pub fn seed(root: &Path) -> Result<(), String> {
    seed_for(root, cfg!(mobile))
}

/// `seed`, for a phone (`mobile`) or a Mac.
fn seed_for(root: &Path, mobile: bool) -> Result<(), String> {
    for folder in FOLDERS {
        fs::create_dir_all(root.join(folder)).map_err(|e| trf("Can’t create {folder}: {error}", &[("folder", folder), ("error", &e.to_string())]))?;
    }
    for (rel, _) in FILES {
        let path = root.join(rel);
        if path.exists() {
            continue;
        }
        let text = sample_text(rel, mobile).unwrap_or_default();
        fs::write(&path, text).map_err(|e| trf("Can’t write {file}: {error}", &[("file", rel), ("error", &e.to_string())]))?;
    }
    let image = root.join(SAMPLE_IMAGE);
    if !image.exists() {
        fs::write(&image, SAMPLE_IMAGE_BYTES).map_err(|e| trf("Can’t write {file}: {error}", &[("file", SAMPLE_IMAGE), ("error", &e.to_string())]))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seed_creates_welcome_library() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();

        seed(root).unwrap();

        assert!(root.join("Welcome.md").exists());
        assert!(root.join("margin.png").exists(), "the image Content blocks embeds is seeded");
        assert!(root.join("Research/Elements.csv").exists());
        assert!(root.join("Documents/Drafts/Letter to the editor.md").exists());
        assert!(root.join("Desktop/Ideas.txt").exists());
        let welcome = std::fs::read_to_string(root.join("Welcome.md")).unwrap();
        assert!(welcome.starts_with("# Welcome to Margin"));
        assert!(welcome.contains("Press ⌘D"));
        assert!(!welcome.contains("⌘J") && !welcome.contains("⌘E"), "no stale shortcuts");
    }

    #[test]
    fn refreshes_only_samples_the_user_never_edited() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let original = include_str!("../../tests/fixtures/welcome-v0.md");
        fs::write(root.join("Welcome.md"), original).unwrap();
        fs::write(root.join("Content blocks.md"), "My own notes now.").unwrap();

        assert_eq!(refresh_unedited_samples(root, false).unwrap(), 1);

        let welcome = fs::read_to_string(root.join("Welcome.md")).unwrap();
        assert!(welcome.contains("⇧⌘↩"), "old Welcome replaced by the current one");
        assert_eq!(fs::read_to_string(root.join("Content blocks.md")).unwrap(), "My own notes now.");
        assert_eq!(refresh_unedited_samples(root, false).unwrap(), 0, "runs once");
    }

    #[test]
    fn a_phone_gets_a_welcome_without_mac_shortcuts() {
        let dir = tempfile::tempdir().unwrap();
        seed_for(dir.path(), true).unwrap();
        let welcome = fs::read_to_string(dir.path().join("Welcome.md")).unwrap();
        assert!(welcome.starts_with("# Welcome to Margin"));
        assert!(!welcome.contains('⌘') && !welcome.contains("this Mac"), "no Mac keys or wording on a phone");
        assert!(welcome.contains("this iPhone"));
    }

    #[test]
    fn the_phones_own_library_trades_an_unread_mac_welcome_for_the_phones() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::write(root.join("Welcome.md"), WELCOME).unwrap();
        // A folder shared with a Mac keeps the Mac's Welcome.
        assert_eq!(refresh_unedited_samples(root, false).unwrap(), 0);
        assert_eq!(fs::read_to_string(root.join("Welcome.md")).unwrap(), WELCOME);
        // The phone's own library gets the phone's.
        assert_eq!(refresh_unedited_samples(root, true).unwrap(), 1);
        assert_eq!(fs::read_to_string(root.join("Welcome.md")).unwrap(), WELCOME_IOS);
        // An edited Welcome is never touched.
        fs::write(root.join("Welcome.md"), "My notes").unwrap();
        assert_eq!(refresh_unedited_samples(root, true).unwrap(), 0);
    }
}

//! Seeds a fresh root with the prototype's welcome library. The strings below
//! are copied verbatim from `Margin v2.dc.html` (`TXT`).

use std::fs;
use std::path::Path;

const WELCOME: &str = r####"# Welcome to Margin

Margin is a quiet place to write. Plain text in, beautiful pages out. Everything lives on this Mac: On My Mac, Documents and Desktop.

## Focus
Press ⌘D to dim everything but the sentence you are writing. Pick Paragraph in the view menu to widen the light.

## Start
Don’t worry about format. Write plain text first, then press ⌘R to see it typeset. Choose Split in the preview bar to write and read side by side.

## Organize
Folders, Recents and hashtags live in the sidebar; write a tag like #draft anywhere in a file. Drag a file onto a folder to move it, or onto Favorites to pin it. Click the title above to rename, tag or move this file.

## Write
Lists keep going when you press Return; press Return on an empty item to end the list. Tab indents, ⇧Tab outdents, ⌥↑ and ⌥↓ move lines.

- [x] Try a task list
- [ ] Click a box in preview to tick it

1. Numbered lists count for you
2. Brackets and quotes close themselves

> Select a word and type * to make it italic.

## Search
Press ⌘F to jump between headings or find any word in the document.

## Clean
Turn on Style check (⌘K) to strike fillers and flag repeated words. Syntax (⌘J) colors adjectives, nouns, adverbs, verbs and conjunctions.

## Shape
Pick a template in the preview bar, then export to HTML, Markdown, Word or PDF (⌘E).

## Embed
Put a file name on its own line to embed it: an image, a table, another document. See [[Content blocks]].

#guide"####;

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

/// The image the "Content blocks" sample embeds with `/margin.png`.
const SAMPLE_IMAGE: &str = "margin.png";
const SAMPLE_IMAGE_BYTES: &[u8] = include_bytes!("../../icons/128x128@2x.png");

/// Writes the welcome library into `root`; existing files are left untouched.
pub fn seed(root: &Path) -> Result<(), String> {
    for folder in FOLDERS {
        fs::create_dir_all(root.join(folder)).map_err(|e| format!("Can’t create {folder}: {e}"))?;
    }
    for (rel, text) in FILES {
        let path = root.join(rel);
        if path.exists() {
            continue;
        }
        fs::write(&path, text).map_err(|e| format!("Can’t write {rel}: {e}"))?;
    }
    let image = root.join(SAMPLE_IMAGE);
    if !image.exists() {
        fs::write(&image, SAMPLE_IMAGE_BYTES).map_err(|e| format!("Can’t write {SAMPLE_IMAGE}: {e}"))?;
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
    }
}

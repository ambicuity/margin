// Seed files for a fresh library. Strings are copied verbatim from the
// prototype (Margin v2.dc.html, const TXT). Keys are paths relative to root.

export const WELCOME_LIBRARY: Record<string, string> = {
  "Welcome.md":
    "# Welcome to Margin\n\nMargin is a quiet place to write. Plain text in, beautiful pages out. Everything lives on this Mac: On My Mac, Documents and Desktop.\n\n## Focus\nPress ⌘D to dim everything but the sentence you are writing. Pick Paragraph in the view menu to widen the light.\n\n## Start\nDon’t worry about format. Write plain text first, then press ⌘R to see it typeset. Choose Split in the preview bar to write and read side by side.\n\n## Organize\nFolders, Recents and hashtags live in the sidebar; write a tag like #draft anywhere in a file. Drag a file onto a folder to move it, or onto Favorites to pin it. Click the title above to rename, tag or move this file.\n\n## Write\nLists keep going when you press Return; press Return on an empty item to end the list. Tab indents, ⇧Tab outdents, ⌥↑ and ⌥↓ move lines.\n\n- [x] Try a task list\n- [ ] Click a box in preview to tick it\n\n1. Numbered lists count for you\n2. Brackets and quotes close themselves\n\n> Select a word and type * to make it italic.\n\n## Search\nPress ⌘F to jump between headings or find any word in the document.\n\n## Clean\nTurn on Style check (⌘K) to strike fillers and flag repeated words. Syntax (⌘J) colors adjectives, nouns, adverbs, verbs and conjunctions.\n\n## Shape\nPick a template in the preview bar, then export to HTML, Markdown, Word or PDF (⌘E).\n\n## Embed\nPut a file name on its own line to embed it: an image, a table, another document. See [[Content blocks]].\n\n#guide",
  "Content blocks.md":
    "# Content blocks\n\nWrite a file name on its own line, starting with a slash, and the preview pulls it in.\n\n/alice.jpg\n\n/Elements.csv\n\n/Earth.md\n\nTables can also be written inline:\n\n| Chapter | Title | Words |\n|---|---|---|\n| 1 | Down the Rabbit-Hole | 2,183 |\n| 2 | The Pool of Tears | 2,091 |\n| 3 | A Caucus-Race | 1,654 |\n\nLinks work too: [Project Gutenberg](https://www.gutenberg.org/ebooks/11).\n\n#guide",
  "Typography is the interface.md":
    "# Typography is the interface\n\nMost of what we read on a screen is text. Getting the type right is not decoration; it is the work itself.\n\nA good page is quiet. It gets out of the way so the words can do their job.",
  "Alice in Wonderland/1.1 Down the rabbit hole.md":
    "# Down the Rabbit-Hole\n\nAlice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, “and what is the use of a book,” thought Alice “without pictures or conversations?”\n\nSo she was considering in her own mind (as well as she could, for the hot day made her feel very sleepy and stupid), whether the pleasure of making a daisy-chain would be worth the trouble of getting up and picking the daisies, when suddenly a [[1.2 The white rabbit]] with pink eyes ran close by her.\n\n#alice",
  "Alice in Wonderland/1.2 The white rabbit.md":
    "# The White Rabbit\n\nThere was nothing so *very* remarkable in that; nor did Alice think it so *very* much out of the way to hear the Rabbit say to itself, “Oh dear! Oh dear! I shall be late!”\n\nBut when the Rabbit actually took a watch out of its waistcoat-pocket, and looked at it, and then hurried on, Alice started to her feet.\n\n#alice",
  "Alice in Wonderland/1.3 Down down down.md":
    "# Down, Down, Down\n\nThe rabbit-hole went straight on like a tunnel for some way, and then dipped suddenly down, so suddenly that Alice had not a moment to think about stopping herself before she found herself falling down a very deep well.\n\n/alice.jpg\n\nDown, down, down. Would the fall *never* come to an end? “I must actually be getting somewhere near the so-called centre of the [[Earth]]. Let me see: that would be four thousand miles down, I think,” (for, you see, Alice had learnt several things of this sort in her lessons in the schoolroom, and though this was not a *very* good opportunity for showing off her knowledge, as there was no one to listen to her, still it was good practice to say it over) “yes, that’s about the right distance, but then I wonder what Latitude or Longitude I’ve got to?”\n\nPresently she began again. “I wonder if I shall fall right *through* the earth! How funny it’ll seem to come out among the people that walk with their heads downward!”\n\n#alice #draft",
  "Alice in Wonderland/2.1 Pool of tears.md":
    "# The Pool of Tears\n\n“Curiouser and curiouser!” cried Alice (she was so much surprised, that for the moment she quite forgot how to speak good English); “now I’m opening out like the largest telescope that ever was! Good-bye, feet!”\n\n#alice",
  "Research/Earth.md":
    "# Earth\n\nThe distance to the centre of the earth is roughly four thousand miles. Alice was not far off.\n\nSee also [[Research Chemistry]].\n\n#research",
  "Research/Research Chemistry.md":
    "# Research Chemistry\n\nNotes on the elements that make up the crust:\n\n- Oxygen\n- Silicon\n- Aluminium\n- Iron\n\nFull table in /Elements.csv. Back to [[Earth]].\n\n#research",
  "Research/Elements.csv":
    "Element,Symbol,Share of crust\nOxygen,O,46.1%\nSilicon,Si,28.2%\nAluminium,Al,8.2%\nIron,Fe,5.6%",
  "Documents/Reading list.md":
    "# Reading list\n\n- *Alice’s Adventures in Wonderland*, Lewis Carroll\n- *Through the Looking-Glass*, Lewis Carroll\n- *The Elements of Typographic Style*, Robert Bringhurst\n\n#reading",
  "Documents/Drafts/Letter to the editor.md":
    "# Letter to the editor\n\nDear editor,\n\nI am writing to say that the falling scene runs long. Consider cutting the part about Latitude.\n\n#draft",
  "Desktop/Ideas.txt":
    "Ideas\n\nA story told entirely in footnotes.\nA map of a city that only exists at night.\nA rabbit who is always early.",
};

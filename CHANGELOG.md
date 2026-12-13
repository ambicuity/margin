# Changelog

Notable changes to Margin. Versions follow [Semantic Versioning](https://semver.org);
the format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.3.0] — 2026-12-13

### Added

- **Margin, native**: numbered equations (`align`, `equation`, `\tag`, `\nonumber`) and `array` in display maths; on iPhone and iPad, files dropped or pasted on the text come in — pictures where the caret is, documents into the folder.
- **Margin, native**: matrices, cases and aligned equations in display maths, with brackets that grow; inline maths (`$E = mc^2$`) written out as text everywhere; HTML tables shown as tables; inline code in the preview set in the mono face.
- **Margin, native**: display maths (`$$ … $$`) typeset natively in the preview and the PDF — fractions, roots, sums, integrals, limits, Greek; HTML typed in a document (`<b>`, `<sub>`, `<a href>`, `<img>`, `<kbd>`…) read as what it means; front matter left out of the preview and exports.
- **Margin, native**: the Mac app takes this app's keyboard shortcuts (Heading 1–3 ⌥⌘1 2 3, lists ⇧⌘8 7 9, Sidebar and Library ⌘1 ⌘2, Outline ⌘3, Focus Mode ⌘D, Dark Mode ⇧⌘L and the rest; Print stays ⌘P and the Assistant ⌃⌘J); Settings ▸ AI shows the thinking levels a model offers; a fold button beside the heading under the pointer; display maths kept as a block of TeX.
- **Margin, native (phase 12)**: Split Preview that follows the editor, the preview as PDF pages, footnotes, links to headings, library pictures written as Markdown images, CSV blocks with quoted cells, clickable links in exported PDFs, a fixed language for Style Check and spelling, Hide Authors (⇧⌘A), and on the Mac this app's settings carried over once.
- **Margin, native (phase 11)**: tabs (⌘T, ⌘W, ⌃Tab) and section folding (⌥⌘← →), and fixes from a review — a document that isn't UTF-8 text is no longer opened and damaged, renaming or trashing a document with unsaved writing no longer brings the old file back, a damaged zip no longer crashes an import, and a locked Margin no longer takes typing.
- **Margin, native (phase 10)**: a title menu (rename, move, tags, word goal, favorite), the open document as the Mac window title, the Mac's accent colour (Multicolor keeps Margin's amber), `[[` suggestions on iPhone and iPad, and authorship marks that survive Undo and Redo.
- **Margin, native (phase 9)**: snippets (Tab after an abbreviation), lists and quotes that continue on Return, smart tables (Tab between cells, Return adds a row, Format Table, Insert Table, Divider) and table formulas in the preview and exports, an outline that marks the current section and moves sections, `[[` document suggestions and a right-click AI menu on the Mac, Mark Selection As in the Edit menu, and a bar for favoriting or trashing several documents at once.
- **Margin, native (phase 8)**: the command palette (⇧⌘P) and Open Quickly (⌘O), Back and Forward (⌘[ ⌘]), Statistics (⌘4), wikilinks you can click and "Linked from", Copy as HTML and as Rich Text, Listen, Smart Quotes, Distraction Free, and on iOS Undo and Redo on the markup bar and a haptic tap for the Trash. The Format menu and the markup bar's VoiceOver labels now follow the writer's language.
- **Margin, native (phase 7)**: import Markdown, text, CSV, images, Word (.docx, on iPhone and iPad too), RTF, and on the Mac Word 97 and OpenDocument — from File ▸ Import… or by dropping files on the list; insert, drop or paste images into a document; export and restore library archives (interchangeable with this app's); choose the library folder, including one in iCloud Drive on iOS; the sample library and Restore Sample Documents; on iOS, other apps' changes appear while Margin is open.
- **Margin, native (phase 6)**: AppleScript in the native Mac app, with this app's dictionary term for term; File ▸ Save, View ▸ Bigger / Smaller / Actual Size; Delete Immediately asks first; ⌘Q saves a change still waiting to autosave. A parity review (`docs/superpowers/specs/2026-11-08-native-parity.md`) lists what the native apps still lack and plans it as phases 7–9; this app stays the shipping one until then.
- **Margin, native (phase 5)**: the native apps lock with Touch ID, Face ID or the password (at opening, on leaving, or after minutes away; ⌃⌘L on the Mac); speak 12 languages, with each language's plural forms; offer 13 Shortcuts actions (Siri and Spotlight too), including Delete to Margin's Trash and Set Favorite; answer iOS quick actions; and open margin:// links read exactly as this app reads them, including keyed writes for automation. AppleScript comes with phase 6.
- **Margin, native (phase 4)**: the assistant in the native apps (every action of this app's, streaming, Replace or Insert After, marked AI; the same services, prompts and Keychain keys), Style Check with this app's lists in five languages, syntax highlight from Apple's on-device language analysis, authorship (Reference, AI, Human; Hide Authors) kept in the same `.margin` files, and the system's spelling and grammar.
- **Margin, native (phase 3)**: the six templates for the preview and every export; PDF typeset natively (title page, header, page numbers, A4 or Letter), Word (.docx) written natively so it works on iPhone too, standalone HTML, Markdown, and printing through the system's print panel and sheet — with images, CSV tables and embedded documents.
- **Margin, native (phase 2)**: focus mode (sentence or paragraph) and typewriter mode, the system's Find and Replace, the outline, word goals, favorites, smart folders (this app's search language) and version history in the native apps — kept in the same `.margin` files as this app, following documents through renames and moves. On the Mac, changes made outside Margin appear as they happen.
- **Margin, native (phase 1)**: SwiftUI apps for macOS 26 and for iPhone and iPad (iOS 26) in `native/`, with the system's own Liquid Glass — toolbars, sidebar, the iPhone's bottom search and compose bar, the keyboard's markup bar, sheets and the prominent actions are drawn by macOS and iOS. Places, the document list (search, sort, swipe to the Trash, rename, move, share), the Trash, a TextKit 2 editor with Markdown styling and autosave, word count, a native preview (lists with tickable tasks, tables, code, quotes, images, CSV and document embeds), Format menu (Mac) and Settings. They open the same library as this app: MarginKit, their Swift core, reads and writes the same files and `.margin` formats, checked by tests. This app stays the shipping one until the native apps reach parity (see `native/README.md`).
- **Margin in Japanese, Korean, Russian, Portuguese (Brazil and Portugal) and Chinese (Simplified and Traditional)**, beside English, German, French, Spanish and Italian — 12 languages, on the Mac and on iOS. Counts use each language's own plural forms (Russian's three, one in Japanese, Korean and Chinese); Portuguese and Chinese follow the region and script the system asks for. Translations have not yet been reviewed by native speakers.
- **Shortcuts and Siri (iOS)**: New Document, Open Document, Search Margin, Get Text of Document and Add Text to Document (the last two without opening Margin — for a diary or a log); New Document and Search are ready-made in the Shortcuts app and Spotlight.
- **Home-screen quick actions (iOS)**: touch and hold Margin's icon for New Document or Search — whether Margin is running or not.
- **Liquid Glass on iPhone (iOS 26 design)**: the bars float over the text as glass — a chevron-only Back button, the document's title with its word count and reading time beneath it, a prominent tinted Preview button, the bottom tools grouped in one glass capsule and the markup keys in another above the keyboard; the text fades and blurs under the bars as it scrolls (the scroll edge effect). Settings is an opaque sheet with concentric corners. Reduce Transparency turns the glass solid; Increase Contrast gives it a firm edge. The Mac is unchanged.
- **Liquid Glass everywhere on iOS**: menus and popovers, search, the command palette, version history, the assistant and toasts are glass panels (denser, so their text stays legible); the lock screen's button is tinted glass. The document's top edge effect appears only once text has scrolled under the bar. Text on glass meets WCAG AA in light, dark and Reduce Transparency (checked by a test).
- **iPad, dressed for iOS 26**: a titled sidebar instead of the Mac's window-button gap, iOS type sizes, 44 pt targets, glass toolbar buttons with the droplet press, and iOS's More menu and compose button in the document list.
- **A Liquid Glass app icon**: the icon is now layered (page, spine, mark) in Icon Composer's format, so iOS 26 lights it as glass and offers it in Dark, Tinted and Clear; older iOS gets an icon rendered from the same layers.
- **Scan Text (iPhone and iPad)**: a key on the markup bar types text from the camera at the caret (iOS's Live Text camera input).
- **Six more Shortcuts actions**: Save Text as Document, Rename, Move, Duplicate, Get Link to Document and Find Documents — 11 in all. They never replace another document; Delete and Favorite stay in the app, where Margin's Trash and favorites live.
- **iPhone Settings work like iOS Settings**: each choice (Appearance, Editor font, Line width, Preview template, Language, Sort, Thinking) is a row with its current value and a chevron that opens a page of options with a checkmark, and ‹ Settings to go back; Text size uses iOS's − | + stepper. The Mac keeps its segmented controls.
- **A Welcome for iPhone**: the phone's own library gets a guide that says what to tap — View, ▶, Share, the markup bar, touch and hold, swipe — instead of ⌘ shortcuts and "this Mac". A Welcome you have edited, and libraries in Files that a Mac may share, are never changed.
- **Glass buttons answer the finger (iOS 26)**: touch a glass button and it swells like a droplet, lifts, and lights up where your finger is, then settles back with a small spring; an item inside a glass toolbar group pops out as its own bubble. Reduce Motion keeps the light without the movement.
- **iPhone lists look and read like iOS**: Places, Documents and Settings are inset grouped lists (rounded cards on a grouped background) with iOS type sizes (17 pt body, 34 pt large titles). Large titles scroll with the content and the bar shows the title in small type once they have gone; rows end in disclosure chevrons and keep no stale selection; documents show their titles without “.md”. New Document is a compose button beside the search field, as in Notes, and New Folder and the sort order are in a “…” menu; Back names the folder it returns to. Settings uses full-width segmented controls.

- **Margin for iPhone and iPad (in progress, runs in the iOS Simulator)**: the same engine as the Mac — library, editor, preview, assistant, versions, lock — in one window. On a phone the panels become screens, as in Notes: Places → Documents → Document, with labelled back buttons, a large title, Settings and Commands buttons, 44 pt touch targets and a bottom toolbar (View, Share, Search, word count); the preview fills the screen. Wider screens keep the Mac's columns. The library lives in the app's own folder, visible in the Files app. Not on iOS yet: PDF export, printing, .doc/.rtf/.odt import, grammar (spelling comes later), the menu bar and AppleScript.
  - **Typing on a phone**: no keyboard at launch; the text ends above the keyboard and keeps the caret in view; a markup bar above the keyboard (heading, bold, italic, list, task, link, quote, code, undo, redo, hide keyboard) replaces iOS's ▲▼ Done bar.
  - **Touch**: swipe a document left to show Trash (the row follows the finger; a long swipe arms it, with a haptic); touch and hold anything for its menu.
  - **Spelling** with the iPhone's own checker; **haptics** for menus and swipes; **Face ID** (or Touch ID, or the passcode) for the lock.
  - **Share sheet** for exports (Save to Files, AirDrop, Mail…); **PDF and printing** through the system print sheet, A4 or US Letter by region.
  - **A library anywhere in Files** — iCloud Drive, Dropbox, On My iPhone — chosen in Settings ▸ Library and reopened at every launch, so the Mac and iPhone can share one library through iCloud Drive.
  - **Library archives**: File ▸ Export Library Archive… / Restore Library Archive… (on the Mac too) — the whole library as one .zip; restoring adds a "Restored …" folder and never overwrites.
  - **margin:// links** open Margin on iOS too; Settings fill the screen on a phone; menus fit on narrow screens; iPhone wording (passcode, this device) instead of the Mac's.

- Swipe left with two fingers on a document in the library list to show a red Trash button, as in Mail: a short swipe opens it; past the button the row resists, and only a long swipe arms the Trash (a darker “Release to Trash” button and a trackpad tick). Momentum after a flick never trashes a document. Scrolling the list never opens a row; clicking elsewhere closes it.

- Lock Margin with Touch ID (or the Mac's password): Settings ▸ Privacy, at opening, on switching away or after minutes away, and Margin ▸ Lock Margin (⌃⌘L). While locked nothing is shown or reachable — commands, Settings, AppleScript text and links wait. The lock state lives in the app, not the page; it is a privacy screen, not encryption (FileVault protects files on disk).

- Text snippets: abbreviations in Settings ▸ Snippets turn into their text with Tab (or from ⇧⌘P), with `{date}`, `{time}` and `{cursor}`.

- Section folding: fold a heading's section from the ⌄ beside it or View ▸ Fold Section (⌥⌘←), Unfold Section (⌥⌘→), Fold All / Unfold All Sections (⌥⇧⌘← / ⌥⇧⌘→). Arrow-key shortcuts now work and show as arrows in menus.

- Right-click selected text ▸ **AI ›**: Rewrite, Improve Clarity, Make Concise, Make Formal, Paraphrase, Proofread, Simplify and the four tones, previewed in the assistant before anything changes. Context menus can now have submenus, and the row under the pointer is the one highlighted.

- **AppleScript**: `new document`, `open document`, `search for`, `front document
  path` and `front document text`, through the same checks as margin:// links.
- **Ollama Cloud**, and automatic **models and thinking levels** for the assistant:
  models load on their own, newest first, and each model's thinking levels
  (with its default) come from the service (Anthropic, Ollama).
- **Margin in German, French, Spanish and Italian**: menus, settings, messages and
  dates follow the language chosen for Margin in macOS (System Settings ▸ Language
  & Region, also per app). Translations have not yet been reviewed by native
  speakers.
- **Shortcuts gallery** (user guide): Diary, Quick Capture, Read Later, Meeting
  Note and Dictated Note recipes; **Copy Diary Link** in Settings ▸ Automation
  copies a ready write link with your token.
- **Assistant (⌘J)** with your own AI service: Anthropic (Claude), OpenAI, Gemini,
  OpenRouter, Ollama, LM Studio or any OpenAI-compatible endpoint. Proofread,
  Shorten, Simplify, Change Tone, Translate, Continue, Summarize or any
  instruction; answers stream in, are previewed, and are marked as AI when
  accepted. Keys live in the Keychain. **Listen** (⌥⌘L) reads aloud;
  **Show Writing Tools** opens Apple's on-device Writing Tools.
- **Templates Book, Report and Docs** with their own layout, not just a font, in
  the preview, PDF, HTML and Word. **PDF title page, header and page numbers**
  (Settings ▸ PDF), laid out for the Mac's paper size. Word export follows each
  template's fonts.
- **IBM Plex Sans and Serif** as editor fonts, keeping the same characters per
  line as the monospace fonts; Chinese, Japanese and Korean fall back to the
  Mac's PingFang, Hiragino and Apple SD Gothic Neo.
- **`margin://write`** appends, prepends or replaces text in a library document
  (for Shortcuts such as a diary), guarded by a token from the new Settings ▸
  Automation; an open document changes through the editor, so ⌘Z undoes it.
- **Search language** in the library filter: `"phrases"`, `-exclusions`, `OR`,
  `name:`, `#tag`, `NEAR(a, b, n)` and `[ ]` / `[x]` tasks. **Saved searches** become
  Smart Folders in the sidebar, stored with the library.
- **Style Check patterns**: custom entries can be `/regular expressions/`, and
  `-exceptions` silence any mark they cover (`-very well`).
- **Word import**: File ▸ Import… and drag-and-drop convert .docx, .doc, RTF
  and .odt to Markdown, with a .docx's images saved beside the new document.
- **Smart tables**: Tab / ⇧Tab move between cells and align the table, Return
  adds a row, Format Table (⌥⌘T), and `=SUM(above)`-style formulas (SUM,
  AVERAGE, COUNT, MIN, MAX) computed in the preview and exports.
- **Custom templates**: Add Template… in the preview bar copies a folder of CSS
  (or an iA Writer .iatemplate's CSS) into the library; it styles the preview,
  PDF and HTML export, scoped so it can never restyle the app.
- **margin:// links** for Shortcuts and other apps: `new` (with text and title),
  `open` (a library path) and `search`. Links can't change existing documents.
- **Copy as HTML** (⌥⌘C) and **Copy as Rich Text** (⌥⇧⌘C): the selection, or the
  whole document, as HTML source or as formatted text for Mail, Notes or Docs.
- **Style Check and Show Syntax in German, French, Spanish and Italian**, as well
  as English. The language is detected per document, or set in Settings ▸
  Writing ▸ Language, and also guides spelling suggestions.
- **Outline** (⌘3): headings by level, the current section highlighted, click
  to jump, drag or ⌥↑/⌥↓ to move a section with its subsections.
- **Statistics** (⌘4): words, characters, sentences, paragraphs and reading
  time for the document and the current selection.
- A drop indicator shows where a dragged image will go; Margin comes forward
  after a drop.

### Fixed

- **A tap right after a long press (iPhone) no longer goes missing**: when iOS sent no click for the hold, the next tap on any button was swallowed.
- **A margin:// link to the document already open** now shows it on a phone, instead of leaving you on the documents list.
- **Saving**: an edit made while a save was still being written is no longer lost; two saves of the same document no longer overlap (which could leave a “(conflict)” copy on a slow disk). Moving a document to the Trash stops if its last edits couldn't be saved. Authorship marks that couldn't be saved are retried, and Quit and switching libraries wait for them.
- **Search** finds documents that were renamed, moved, trashed or put back without being opened.
- **Export, file drops and image imports** say what went wrong (“Couldn’t export…”, “Couldn’t import…”, “…isn’t an image Margin can show”) instead of failing silently.
- **Preview** keeps the last good page when a render fails, and never shows a render of the document you just left. Opening documents quickly one after another ends on the last one chosen.
- **Listen** stops cleanly when the voice fails.
- **Lock**: while Margin is locked the app itself refuses every file, search, export, print, AI and spelling request, not just the window. Pending edits are saved before locking and written after unlocking; outside changes made while locked are picked up on unlocking; locking at opening shows the lock screen before the library loads.
- **Library safety**: Trash entries and restored items can't point outside the library; writes never follow a symlink that leads outside it, even one swapped in during a save; a save is refused if another app changed the file within the same millisecond; moving a folder into itself is refused whatever the letter case; moving a document onto one with history merges both histories (newest 40 kept); damaged index and metadata files are set aside under names that never overwrite an earlier copy; a file-watcher error triggers a full refresh.
- **Limits**: exports over 200 MB, image imports over 50 MB or of other kinds, and more than 50 template stylesheets (2 MB) are refused with a message.
- **Preview** shows a content block (`/Notes.md`) inside a quote or list item, as copy and export already did.
- **Fold All Sections** with the caret on a sub-heading keeps the fold closed and puts the caret on the top heading.
- **Spelling**: right-clicking the word you're still typing (not yet underlined) no longer offers corrections for it.
- **Renaming**: a title with a dot in it (“Chapter 1.2”) stays a Markdown document instead of losing its `.md`; a leading dot no longer makes the file hidden.
- **AI thinking level**: the level you choose in Settings ▸ AI ▸ Thinking now stays your choice. Switching to a model that doesn't offer it uses the nearest level it does offer (Medium becomes Low, not the model's default of High or Max), and coming back restores your level. A model without levels no longer erases it.
- **Preview bar** (Web/PDF, template, Split/Full): one clean capsule instead of boxes inside a pill; the text fades out above it instead of running underneath; in Split it compacts to fit the pane (Full used to be cut off).
- **margin:// links** (Shortcuts, AppleScript): one link no longer makes two documents in development builds, and the last link is no longer followed again whenever the page reloads (switching libraries reloads it) — each made a duplicate document.
- **Menus** opened near the edge of a narrow window now slide inside it instead of starting off screen.
- **margin:// links that launch Margin** (it wasn't running) are no longer lost on iOS, and the same Shortcut link run again later works every time (the link a run was launched with is handed to the page once per run).

- Wide tables no longer stick out past the text, or get cut off in the PDF view and printed PDFs (the last columns used to be missing): on screen they scroll sideways inside the text column, with a fading edge while columns are hidden; on paper they are scaled down to fit the page (not below 60%). Exported HTML scrolls them too.

- Security: KaTeX (maths in the preview and HTML export) upgraded from 0.16.47 to 0.19.1 for advisory GHSA-238p-pmpm-9mq7; an npm override keeps rehype-katex and remark-math on the same version. Maths renders exactly as before; `npm audit --omit=dev` reports no vulnerabilities.

- Preview: table columns keep their alignment (`:-:`, `--:`), in exported HTML too. Links to a heading and footnote marks scroll to their target; `mailto:` and `tel:` links open. HTML in a document keeps its words (a block of HTML used to vanish) and safe tags like `<u>`, `<sub>`, `<kbd>`, `<mark>`; scripts and handlers are still removed. In Dark Mode the PDF view's paper draws its task boxes light. Split opens level with the editor at the top and bottom.
- A link to a heading (`[see](#tables)`) no longer creates a #tables tag, and the library list's preview line reads as plain text (no `~~`, backticks, link addresses or task boxes).

- Swipe-to-Trash asks “Move “…” to the Trash?” before moving anything (a native alert; Cancel slides the row back). Empty Trash and Delete Immediately, which delete for good, now ask first too — they used to delete without a word.

- Spelling now works: WebKit's own checker marked nothing in the app (not even typed words). Margin now asks macOS's checker (as TextEdit does) about the paragraphs on screen and draws dotted red underlines, plus green ones for grammar (new: Edit ▸ Check Grammar). Each paragraph is checked in its own language with Auto; right-click shows the Mac's suggestions, Learn Spelling and Ignore Spelling. Code, links, URLs, tags and content blocks are never marked; headings and tables get no grammar marks. Spelling and grammar are on by default.

- A content block whose file isn't in the library now says “/file not found in library” in the interface language, in the preview and in exports (it was English-only, and missing from exports).

- A hidden sidebar or library list can be shown again from a button at the start of the document toolbar (as well as ⌘1 / ⌘2); before, nothing on screen brought it back.

- Focus: a paragraph with line breaks is lit as a whole, a sentence that runs over a line break stays lit on both lines, and a selection keeps every sentence it touches lit. Typewriter mode no longer scrolls the text when you click.
- Show Syntax no longer colours heading signs, list and quote markers or #tags.

- Assistant: a stopped or cut-short answer can be inserted or copied, never replace your text; switching AI service no longer shows the previous service’s thinking levels or key status; streamed answers survive a missing final line or a stream that closes early.
- Listen no longer reads `snake_case` or `2 * 3` as emphasis, and stopping one reading never ends the next.
- Word export (Book): code, quotes, rules and table cells are no longer justified and indented. Paged PDF uses the paper size, starts each sheet at its top margin and keeps a continuing paragraph’s indent.
- Importing Word tables keeps cells with several paragraphs, lists or a pipe on one row; old .doc/.rtf/.odt files convert in the background and stop after a minute.
- Search: `NEAR(a, a)` needs two occurrences and `""` is ignored; Style Check refuses patterns that could freeze Margin and accepts `/pattern/i`; `margin://` links run one at a time and `open` finds documents without `.md`.

- Assistant: translations no longer rename [[link targets]] or #tags (they broke
  links and tag lists), answers add no links or content blocks of their own, and
  Shorten really shortens. An answer that still changes a link, tag, content
  block or URL is flagged before Replace. Found by running every action on every
  library document (`scripts/ai-eval.ts`).
- Listen no longer reads content-block paths, table pipes or tag signs aloud.
- AI: a saved key is checked with the service (Ollama Cloud lists models without
  one, so a wrong key looked fine); Ollama's error reasons are shown; a model
  with a single thinking level shows no choice; an empty document or an empty
  answer is explained instead of silently doing nothing.
- PDF with a header or page numbers printed a blank page after every page on
  printers with a margin (found on device).
- Undoing a paste over selected text left a Reference mark on the restored
  text.
- Menus opened from controls near the bottom of the window (the preview's
  template picker) ran off the window edge; they now open upwards.
- Style Check missed words with accents or in other scripts (*café*, *größeres*);
  words are now found in any language.
- CSV content blocks: quoted cells with commas or line breaks, and semicolon or
  tab separated files, are read correctly.
- Dropped images went to the top of the document instead of where they were
  dropped, and changes from outside the editor moved the cursor to the top.

## [0.2.0] — 2026-11-06

A design pass against Apple's Human Interface Guidelines, deeper macOS
integration, and live library watching. Design documents are in
`docs/design/`.

### Added

- **Settings in its own window** (⌘,): non-modal, changes apply at once, closes
  with ⌘W. Changes stay in step with the main window both ways.
- **Live library watching**: files created, edited or deleted by other apps
  (Finder, iCloud, git, other editors) show up within a moment while Margin is
  in front.
- **Split preview follows the editor** as you scroll or type.
- **Follows your Mac**: Appearance defaults to System; the accent colour follows
  System Settings unless it is set to Multicolor (contrast kept for every
  colour); Reduce Transparency, Increase Contrast and Reduce Motion are honoured.
- **Focus menu** options are indented under their switches.
- **Panel dividers** settle on their default width with a trackpad tap.
- **Command palette** icons for each menu; Back/Forward buttons name the
  document they go to.
- Designed empty states for Trash, empty folders, tags, searches and Version
  History; "Start writing…" in an empty document.

### Changed

- One design system: shared colour, type, spacing, radius, elevation and motion
  values throughout, with a test that keeps hard-coded values out.
- A quieter look: no decorative gradient, one icon colour, the accent used only
  to mark what is current, tinted selections instead of solid orange.
- Gentle motion for popovers, sheets and the palette.
- The ⇧⌘P Commands hint fades while you type.
- Segmented controls work with the arrow keys and are a single Tab stop.
- The sort control is hidden in Trash and Recents, where it did nothing.

### Fixed

- Undo now restores who wrote the text (AI, Reference) and undoes re-marking.
- A damaged or missing trash index is rebuilt, so trashed items can always be
  put back.
- Text typed while Margin was reloading a document changed elsewhere could be
  replaced; it is now kept and saved beside the other version.
- Shortcuts pressed while Settings was in front acted on the hidden main window
  (⌘W could close a tab out of sight).
- Contrast fixes for secondary text, switches and grouped settings in both
  appearances; WebKit's blue focus ring replaced with Margin's.

## [0.1.0] — 2026-11-05

First native macOS version, ported from the Margin design prototype: plain
Markdown files in a folder you choose, a CodeMirror editor with Focus, Typewriter,
syntax highlighting, style check and authorship, live preview with three
templates, HTML/Markdown/Word/PDF export, version history, trash, tabs, hashtags,
wikilinks and content blocks, a native menu bar and command palette, crash-safe
saves, and typing that stays responsive at 100,000 words. Works fully offline.

[0.3.0]: https://github.com/ambicuity/margin/releases/tag/v0.3.0
[0.2.0]: #020--2026-11-06
[0.1.0]: #010--2026-11-05

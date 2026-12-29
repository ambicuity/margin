# Margin, native (SwiftUI)

Margin for macOS 26 and for iPhone and iPad (iOS 26), written natively in SwiftUI with the
system's own **Liquid Glass**: toolbars, sidebars, the iPhone's bottom bar and search field,
the keyboard's markup bar, sheets, menus and the prominent actions are drawn by the system.

The Tauri app (the rest of this repository) stays the shipping app until the native one
reaches parity. Both open the same library: plain files, plus the same `.margin` formats.

## Layout

| Path | What |
|---|---|
| `MarginKit/` | Swift package, Foundation only: the library on disk (tree, atomic saves, rename, move, Trash, `meta.json`), Markdown (blocks for the preview, highlighting and formatting commands for the editor), word counts, excerpts, hashtags, search. |
| `App/Shared/` | SwiftUI shared by both apps: models (`LibraryModel`, `DocumentModel`), the split view, sidebar, document list, Trash, editor screen, native preview, Settings form, editor styling. |
| `App/macOS/` | The Mac app: window, Settings window, menu commands (File, Format, View), `NSTextView` editor. |
| `App/iOS/` | The iPhone and iPad app: scene, `UITextView` editor with the markup bar (a system `UIToolbar`). |
| `UITests/` | XCUITest, run in the iOS Simulator. |
| `project.yml` | XcodeGen project (targets `MarginMac`, `MarginiOS`, `MarginiOSUITests`). The `.xcodeproj` is generated, not committed. |

Fonts are the Tauri app's (`src/assets/fonts`, WOFF2, read by Core Text); the icon is the
layered Liquid Glass icon (`src-tauri/gen/apple/AppIcon.icon`).

## Build and run

```sh
brew install xcodegen            # once
cd native && xcodegen generate   # after adding or removing files
open MarginNative.xcodeproj      # or build from the command line:
xcodebuild -project MarginNative.xcodeproj -scheme MarginMac -destination 'platform=macOS,arch=arm64' build
xcodebuild -project MarginNative.xcodeproj -scheme MarginiOS -destination 'platform=iOS Simulator,name=iPhone 17 Pro' CODE_SIGNING_ALLOWED=NO build
```

Needs Xcode 26 (macOS 26 / iOS 26 SDKs). The Mac build is signed to run locally and not
sandboxed in development; the iOS build runs in the Simulator without signing (a device needs
a team).

### Release

`scripts/release-ios.sh` archives the iPhone and iPad app and exports it for App Store Connect
(`--upload` sends it); the script says what it needs. The version is `MARKETING_VERSION` in
`project.yml`; every upload needs a new `BUILD_NUMBER`. `App/Shared/PrivacyInfo.xcprivacy`
declares the system APIs that need a reason: update it when code starts using another one.

### Launch arguments (development, tests, demos)

| Argument | Effect |
|---|---|
| `-MarginLibraryPath <folder>` | Use this folder as the library (default: `~/Documents/Margin` on the Mac — the Tauri app's library — and the app's own `Documents/Margin` on iOS). Tests always pass a scratch folder. |
| `-MarginOpen <path>` | Open this document at launch (library-relative, e.g. `Research/Earth.md`). |
| `-MarginPreview YES` | Open documents in the preview. Lives in the argument domain only; never saved. |
| `-focusMode sentence` / `paragraph`, `-typewriter YES` | Start with focus or typewriter mode on (the settings' own keys, in the argument domain: not saved). Any setting works this way, e.g. `-appLock launch`, `-automationToken X`, `-template book`. |
| `-MarginLink <url>` | Handle this margin:// link once the library has loaded, as if another app had opened it (UI tests use it instead of the system's "Open in?" prompt). |
| `-AppleLanguages '(de)' -AppleLocale de_DE` | Run in another language (the system's own arguments). |
| `-MarginImport <file>` | Import that file at launch, through File ▸ Import…'s own path (UI tests; the Files panel can't be driven). |
| `-MarginNoticeSeconds <n>` | Keep notices ("Added to …") up for n seconds instead of 3 (UI tests). |
| `-MarginScriptTest <file>` | Debug builds, Mac: run that AppleScript inside Margin once the library has loaded and write the result (or error) to `<file>.result` — no Automation permission needed. |
| `-MarginAutosaveSeconds <n>` | Hold the autosave back n seconds (UI tests: a rename must save what is being written first). |
| `-MarginStartUnlocked YES` | Debug builds: start unlocked though `-appLock` is set, to test locking while Margin is in use (the Simulator has no passcode to unlock with). |
| `-MarginFoldAll YES`, `-MarginOpenInTab <path>` | Open with every section folded; open a second document in a tab (screenshots). |
| `-ApplePersistenceIgnoreState YES` | Mac: open a window even if the last run was killed with none (the system's own argument; screenshots use it). |

## Tests

```sh
sh scripts/native-check.sh        # everything below
sh scripts/native-check.sh --ui   # …plus the iOS UI tests in the Simulator
```

- MarginKit's tests (Swift Testing), run through `xcodebuild test` so its String Catalog is
  compiled as in the apps (plain `swift test` copies `.xcstrings` uncompiled, so one test — the
  English "1 word" plural — fails there): file operations in scratch folders, the Tauri
  app's JSON shapes (Trash index, `meta.json`) read and written both ways, Markdown blocks,
  highlighting (UTF-16 ranges), formatting commands, word counts, excerpts, hashtags, search;
  exports read back as a reader would: the PDF through PDFKit (pages, title page, header,
  "n of N", nothing lost across pages), the .docx through `unzip` and an XML parser (every
  part well-formed; styles, links and images wired), the HTML's structure and escaping;
  margin:// links read as the Tauri app reads them (its own cases) and the lock's timing; every
  String Catalog complete in all 11 languages, with each language's plural forms and the
  English placeholders.
- Builds of both apps.
- iOS UI tests (`MarginiOSUITests`, 40): a new library gets a Welcome; write a document, see it
  in the preview and find it saved; swipe to the Trash and put back; favorites and a saved
  search kept in `meta.json`; a word goal; the outline; restoring a version written in the
  Tauri app's layout; the system find navigator; Export offers every format and opens the
  system's Save sheet; the assistant end to end against a stand-in service
  (`scripts/mock-ai-server.py`, started by `--ui`): proofread, replace, and the answer saved and
  marked AI; margin:// links — a write with the right key adds to a diary and opens it, a wrong
  key changes nothing, a new-document link creates it, and links wait while Margin is locked, a link Margin can't read is said, new documents go to the top of the library; Delete Immediately asks first; a Word document imported with its image; the sample documents restored beside the writer's own. They run inside the
  Simulator. There are no Mac UI tests: they would take over the pointer of the Mac they run
  on; the Mac app is covered by the shared code's tests, its build, and screenshots.

## What phase 1 does

Places (the library and its folders, Recents, Trash, #tags) · the document list (folders,
documents with date and excerpt, search, sort, swipe to the Trash, context menu: rename,
move, share, Show in Finder) · the Trash (put back, delete, empty) · the editor (TextKit 2,
Markdown styling with faint markup, the column kept to the line width, undo, system spelling
and Writing Tools; Format menu on the Mac, markup bar above the keyboard on iOS) · autosave ·
word count and reading time · the native preview (headings, lists with tickable tasks,
quotes, code, tables, rules, content blocks: images, CSV, other documents) · share ·
Settings (appearance, editor font, text size, line width, sort).

## What phase 2 adds

Focus mode (sentence or paragraph; everything else dims, following the caret) and typewriter
mode (the line being written stays in the middle) · the system's Find and Replace (the Mac's
find bar, ⌘F / ⌥⌘F; iOS's find navigator, in the editor's bottom bar) · the outline (an
inspector on the Mac, a sheet on iPhone; choose a heading to jump to it) · word goals
("120 of 500 words · 24%") · favorites · smart folders (save a search; the Tauri app's search
language: "phrases", -words, OR, name:, #tags, NEAR(a, b, n), [ ] / [x]) · version history
(kept as you write, at most every two minutes; see and restore, keeping what was there) ·
on the Mac, changes made outside Margin appear as they happen (FSEvents), including in an open
document with nothing unsaved. Favorites, goals, smart folders and versions are in the same
`.margin` files the Tauri app uses, and follow documents through renames and moves.

## What phase 3 adds

The six templates (Modern, Classic, Manuscript, Book, Report, Docs — the Tauri app's) for the
preview and every export · **PDF** typeset natively with Core Text (no web view): pages split
line by line, headings kept with what follows, quotes and code boxed across pages, images
scaled to fit, and an optional title page, header and "3 of 12" page numbers (Settings ▸
Preview and Export); A4 or US Letter by region · **Word** (.docx) written by MarginKit itself
(so it works on iPhone): headings, Book's indented paragraphs, lists and tasks, quotes, code,
tables, links and images · **HTML**, standalone, images inlined · Markdown · **Print**, through
the Mac's print panel and iOS's print sheet (the PDF's pages) · content blocks in every export
(images, CSV tables, other documents). Exports go through the system's own Save dialog.

## What phase 4 adds

**The assistant** (✨, ⌃⌘J): Proofread, Shorten, Simplify, Rewrite, Improve Clarity, Make
Concise, Make Formal, Paraphrase, Change Tone, Translate, Continue Writing, Summarize and Ask, on
the selection or the whole document; the answer streams in at the top of the panel (an
inspector on the Mac and iPad, a sheet on iPhone) and goes in only when the writer chooses
Replace or Insert After — never over text that changed meanwhile — marked AI. The services,
request shapes, prompts and safety rules are the Tauri app's (Anthropic's Messages API with its
pinned version, effort and refusal fallbacks; OpenAI-compatible services; Ollama), ported from
its Rust and TypeScript and checked against them: no redirects, https only except to this
device, keys in the Keychain under the same service and accounts as the Tauri app, error text
scrubbed of anything key-like. Default model: Claude Opus 5.5. · **Style Check** (fillers,
clichés, redundancies, your own words, /regular expressions/ and -exceptions; the Tauri app's
own lists in five languages, the document's language detected) · **Syntax highlight** (parts
of speech from Apple's NaturalLanguage, on the device; the Tauri app's colours) ·
**Authorship**: pasted and dropped text is Reference, the assistant's is AI, typing is Human;
Mark Selection As; View ▸ Hide Authors fades any of them; kept in the Tauri app's
`.margin/authors/` sidecars, following renames · **the system's spelling**, and grammar on the
Mac (Settings ▸ Writing).

## What phase 5 adds

**App lock** (Settings ▸ Privacy: at opening, on leaving, or after 5, 15 or 60 minutes away;
Margin ▸ Lock Margin, ⌃⌘L, on the Mac): Touch ID, Face ID or the device's password, through
LocalAuthentication; while locked an opaque screen covers everything. It hides, it doesn't
encrypt. · **12 languages**: English, German, French, Spanish, Italian, Japanese, Korean,
Russian, Portuguese (Brazil and Portugal), Chinese (Simplified and Traditional) — the apps,
MarginKit's messages and template names, the Shortcuts phrases and iOS's permission text, with
each language's plural forms ("24 слова"). · **Shortcuts, Siri and Spotlight** (App Intents,
13 actions): New Document, Open, Search (these open Margin), Get Text, Add Text, Save Text
(the earlier text is kept as a version first), Rename, Move, Duplicate, Delete (to Margin's
Trash, after asking), Set Favorite, Get Link and Find Documents (these work without opening
it). · **Quick actions** on the iOS icon: New Document, Search. · **margin:// links**, read
exactly as the Tauri app reads them: `new` (text, title), `open` (path), `search` (q), and
`write` (path, text, mode replace/append/prepend; needs the key from Settings ▸ Automation,
compared in constant time). A write creates a document only inside an existing folder.

Not yet: AppleScript (phase 6). Both apps claim `margin://`, so with the Tauri and native apps
installed side by side the system picks one (iOS asks "Open in 'Margin'?").

## What phase 6 adds

**AppleScript** (Mac): the Tauri app's dictionary (`App/macOS/Margin.sdef`, `Scripting.swift`) —

```applescript
tell application "Margin"
    new document with text "Milk, eggs" titled "Groceries"
    open document "Research/Earth.md"
    search for "rabbit hole"
    set p to front document path
    set t to front document text
end tell
```

(While both apps are installed, name the native one by id:
`tell application id "engineer.riteshrana.margin.native"`.) File ▸ Save (⌘S); View ▸ Bigger,
Smaller, Actual Size (⌘= ⌘- ⌘0); ⌘Q saves first; Delete Immediately asks.

## What phase 7 adds

**Import** (File ▸ Import… on the Mac, "…" in the document list on iOS, or drop files on the
list): Markdown, text and CSV come in as they are, images too; **Word (.docx) on every device**,
read by MarginKit itself (headings, bold, italic, links, lists, tables, quotes, code, and its
images saved beside it as content blocks); **RTF** everywhere and **Word 97 (.doc) and
OpenDocument (.odt)** on the Mac, through the system's text engine. Nothing is ever overwritten.
· **Images in a document**: Format ▸ Insert Image…, Insert Photo… (iPhone and iPad), images
dropped (Mac) or pasted (both) on the text — saved beside the document under a name free in the
whole library, written as `/name` on its own line. · **Library archives** (Export / Restore
Library Archive…): the whole library in one .zip, the Tauri app's format both ways; restoring
goes into a new "Restored …" folder and nothing in an archive can climb out of it. · **Choose the
library folder** (Settings ▸ Library ▸ Change…): any folder — on iOS one in Files or iCloud
Drive, so a Mac and an iPhone can share a library — kept by a bookmark; Use Default Folder goes
back. · **The sample library** (the Tauri app's: Content blocks, Alice in Wonderland, Research
with a CSV and an image…) in a new library, and Restore Sample Documents. · On iOS, changes other
apps make to the library appear while Margin is open (a file presenter).

## What phase 8 adds

**The command palette** (⇧⌘P; Commands on the iPhone's first screen): every menu command,
documents and words in them, ranked as the Tauri app ranks them; **Open Quickly** (⌘O),
documents only · **Back and Forward** (⌘[ ⌘], Go menu) through the documents opened ·
**Statistics** (⌘4: words, characters with and without spaces, sentences, paragraphs, reading
time, for the document and the selection) · **[[Wikilinks]]**: click one in the editor (Mac) or
the preview to open its document; **Linked from** shows the documents that link here ·
**Copy as HTML** and **Copy as Rich Text** (⌥⇧⌘C) · **Listen**, the system's voices in the
text's language · **Smart Quotes** (Edit menu and palette; on by default, as in the Tauri app) ·
**Distraction Free** (⇧⌘↩: only the page, full screen on the Mac) · Undo and Redo on the iOS
markup bar, a tap of the Taptic Engine when something goes to the Trash, and on the Mac a click
below the text puts the caret at its end. The Format menu, palette and markup bar's VoiceOver
labels are now in the writer's language (they were English).

## What phase 9 adds

**Snippets** (Settings ▸ Snippets): type an abbreviation and press Tab for its text, or choose
it in the palette; {date}, {time} and {cursor} are filled in · **Lists continue**: Return after
`- item` starts the next one (numbers count up, a ticked task starts unticked, quotes carry on);
Return on an empty item ends the list · **Smart tables**: Tab and Shift-Tab tidy a pipe table and
select the next or previous cell (Tab in the last cell adds a row), Return adds a row (or leaves
the table from an empty last row), Format ▸ Insert Table, Format Table, Divider ·
**Table formulas**: `=SUM(above)`, AVERAGE, COUNT, MIN, MAX over `above` or `left` show their
results in the preview and every export · **The outline** marks the section the caret is in and
moves a section with its subsections — drag a heading, its context menu, or ⌥↑ ⌥↓ ·
**[[ suggestions** on the Mac: typing `[[` offers the library's documents (the system's
completion list) and closes the link · **Right-click ▸ AI** on the Mac: the assistant's actions on
the selection; **Mark Selection As** in the right-click and Edit menus · **Several documents at
once**: ⌘-click on the Mac, Select Documents on iOS; a glass bar favorites or trashes them all.

## What phase 10 adds

**The title menu** (click the window title on the Mac, tap the title on iPhone and iPad): Rename,
Move To, Tags, Word Goal, Favorites — the Tauri app's title popover · on the Mac **the window
title is the open document**, its folder beneath · **the Mac's accent colour**: with a chosen
accent (System Settings ▸ Appearance) Margin takes its hue at Margin's own lightness, with
Multicolor it keeps its amber, and it follows a change at once · **`[[` suggestions on iPhone and
iPad**: the bar above the keyboard offers matching documents and closes the link ·
**authorship through Undo and Redo**: undone and redone text keeps who wrote it (it used to come
back as typing).

## What phase 11 adds

**Tabs**, the Tauri app's: opening a document takes the active tab's place; New Tab (⌘T, the + on
the strip, or Open in New Tab on a document) adds one; ⌘W closes a tab, ⌃Tab and ⌃⇧Tab go round;
the strip shows with two or more · **Section folding**: View ▸ Fold Section, Unfold Section, Fold
All Sections, Unfold All Sections (⌥⌘← →, ⌥⇧⌘← →; View ▸ Sections on iPhone and iPad), a
"⋯ 12 lines" marker that opens the section, and a caret that steps over what is folded · **safer
files**: a document that isn't UTF-8 text (or can't be read) is not opened, so it can't be saved
over; a rename, move or Trash saves what is being written first; another app's change to a
document with unsaved edits is kept as a version; damaged zips are refused, not crashed on.

## What phase 12 adds

**Split Preview** (the Mac, iPad at full width): editor and preview side by side, the preview
following the editor · **Preview ▸ PDF**: the pages of the export itself · **footnotes**
(`[^note]`), **links to headings** (`[up](#the-title)`), library pictures as `![alt](path)`, HTML
comments hidden, `<br>` · **CSV blocks** with quoted cells, `;` or tabs · **PDF links** can be
clicked · Settings ▸ Writing ▸ **Language**, Appearance ▸ **Interface language**, View ▸ **Hide
Authors** (⇧⌘A) · on the Mac, **the Tauri app's settings** are carried over once.

## Languages

Strings are written in English in the code (SwiftUI's `Text("…")`, `String(localized:)`,
MarginKit's `.kit("…")`) and translated in String Catalogs (`.xcstrings`): the app's
(`App/Shared/Localizable.xcstrings`), MarginKit's, the Shortcuts phrases
(`App/Shared/AppShortcuts.xcstrings`) and iOS's Info.plist (`App/iOS/InfoPlist.xcstrings`).
Small changes: edit them in Xcode. A round of new strings:

1. Export the keys, per scheme (a project-wide export fails with "Multiple commands produce"):
   `xcodebuild -exportLocalizations -project MarginNative.xcodeproj -scheme MarginiOS
   -localizationPath <work>/export -exportLanguage de -destination 'generic/platform=iOS'`
   (and `MarginMac` with `generic/platform=macOS`).
2. Translate into `<work>/out/<lang>.json` (`{"strings": {key: text}, "plurals": {key: {category:
   text}}}`), with `<work>/groups.json` listing every key by catalog.
3. `python3 scripts/native-catalogs.py <work>` writes the four catalogs (plural keys, fixed
   symbols and reviewed corrections are in the script).
4. A few new strings the Tauri app already translates: `python3 scripts/native-catalogs.py
   --add-from-tauri app "Key" "Native key::Tauri key"` (its `{name}` becomes `%@`).
5. `sh scripts/native-check.sh`: `CatalogTests` fails on any missing language, plural form or
   placeholder. After a catalog goes from empty to full, build clean once (Xcode's incremental
   build kept MarginKit's bundle without its `.lproj` folders).

The translations were made for this project and match the Tauri app's wording where it had the
same string; they have not been reviewed by native speakers yet.

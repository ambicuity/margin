# Margin, native (SwiftUI)

Margin for macOS 26 and for iPhone and iPad (iOS 26), written natively in SwiftUI with the
system's own **Liquid Glass**: toolbars, sidebars, the iPhone's bottom bar and search field,
the keyboard's markup bar, sheets, menus and the prominent actions are drawn by the system.
The design and the phases are in
[`docs/superpowers/specs/2026-11-08-native-swiftui-design.md`](../docs/superpowers/specs/2026-11-08-native-swiftui-design.md).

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

### Launch arguments (development, tests, demos)

| Argument | Effect |
|---|---|
| `-MarginLibraryPath <folder>` | Use this folder as the library (default: `~/Documents/Margin` on the Mac — the Tauri app's library — and the app's own `Documents/Margin` on iOS). Tests always pass a scratch folder. |
| `-MarginOpen <path>` | Open this document at launch (library-relative, e.g. `Research/Earth.md`). |
| `-MarginPreview YES` | Open documents in the preview. Lives in the argument domain only; never saved. |
| `-focusMode sentence` / `paragraph`, `-typewriter YES` | Start with focus or typewriter mode on (the settings' own keys, in the argument domain: not saved). |

## Tests

```sh
sh scripts/native-check.sh        # everything below
sh scripts/native-check.sh --ui   # …plus the iOS UI tests in the Simulator
```

- `swift test` in `MarginKit` (Swift Testing): file operations in scratch folders, the Tauri
  app's JSON shapes (Trash index, `meta.json`) read and written both ways, Markdown blocks,
  highlighting (UTF-16 ranges), formatting commands, word counts, excerpts, hashtags, search;
  exports read back as a reader would: the PDF through PDFKit (pages, title page, header,
  "n of N", nothing lost across pages), the .docx through `unzip` and an XML parser (every
  part well-formed; styles, links and images wired), the HTML's structure and escaping.
- Builds of both apps.
- iOS UI tests (`MarginiOSUITests`, 11): a new library gets a Welcome; write a document, see it
  in the preview and find it saved; swipe to the Trash and put back; favorites and a saved
  search kept in `meta.json`; a word goal; the outline; restoring a version written in the
  Tauri app's layout; the system find navigator; Export offers every format and opens the
  system's Save sheet; the assistant end to end against a stand-in service
  (`scripts/mock-ai-server.py`, started by `--ui`): proofread, replace, and the answer saved and
  marked AI. They run inside the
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

Next phases (lock, 12 languages, Shortcuts, quick actions, margin:// links) are listed in the
design document.

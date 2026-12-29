# Margin

A quiet, offline-first Markdown writing app for macOS. Documents are plain `.md`
files in a folder you choose (default `~/Documents/Margin`). No account, no
server, no telemetry. The only network calls are the optional AI assistant's, to
the service you set up yourself.

![Margin: library, sidebar and editor](screenshots/01-library-editor.png)

**[Download for macOS](https://github.com/ambicuity/margin/releases/latest)**: one universal build for Apple silicon and Intel, macOS 13 or later.
It isn't notarized, so on first launch use System Settings ▸ Privacy & Security ▸ **Open Anyway**.

## Screenshots

| | |
|---|---|
| ![Split preview](screenshots/02-split-preview.png) **Split preview**: write and read the typeset page side by side. | ![PDF preview](screenshots/03-pdf-preview.png) **PDF preview**: see the page exactly as it will export. |
| ![Focus mode](screenshots/04-focus-mode.png) **Focus mode**: dims everything but the current sentence or paragraph. | ![Show Syntax](screenshots/05-syntax-highlight.png) **Show Syntax**: colours nouns, verbs, adjectives, adverbs and conjunctions. |
| ![Style check](screenshots/06-style-check.png) **Style check**: flags fillers, clichés and redundancies. | ![Command palette](screenshots/07-command-palette.png) **Command palette** (⇧⌘P): every command and document in one place. |
| ![Outline](screenshots/08-outline.png) **Outline**: jump to or rearrange sections. | ![Statistics](screenshots/09-statistics.png) **Statistics**: words, characters, sentences, reading time. |
| ![Search](screenshots/10-search.png) **Find and replace** with in-context matches. | ![Version history](screenshots/11-version-history.png) **Version history**: browse and restore earlier snapshots. |
| ![Settings](screenshots/12-settings.png) **Settings**: appearance, fonts, line width, preview template, language. | ![Light mode](screenshots/13-light-hashtags-wikilinks.png) **Light mode**, hashtags and `[[wikilinks]]`. |
| ![Content blocks](screenshots/14-content-blocks-preview.png) **Content blocks**: embed images, CSV tables and other documents with a `/path` line. | |

## Stack

Tauri 2 shell (Rust) · React 18 + TypeScript · CodeMirror 6 · unified/remark ·
Zustand · Vitest · Playwright.

## Develop

```bash
npm install
npm run tauri dev      # native window with the real filesystem backend
npm run dev            # browser only, in-memory mock backend
npm test               # unit and component tests
npm run test:coverage
npx playwright test    # offline smoke test against the dev server
cargo test --manifest-path src-tauri/Cargo.toml
```

## Support and privacy

Questions and problems: [GitHub Issues](https://github.com/ambicuity/margin/issues).
What Margin does with your data: [Privacy Policy](PRIVACY.md).

## Contributing

See [AGENTS.md](AGENTS.md) for conventions, commands and project layout.

## Build the app

```bash
rustup target add x86_64-apple-darwin                  # once, for Intel support
npm run tauri build -- --target universal-apple-darwin
# → src-tauri/target/universal-apple-darwin/release/bundle/macos/Margin.app (+ .dmg)
codesign --verify --deep --strict src-tauri/target/universal-apple-darwin/release/bundle/macos/Margin.app
```

The bundle is ad-hoc signed (`signingIdentity: "-"`), runs on macOS 13+, and is
not notarized. To share it with other Macs, `sh scripts/release-mac.sh` signs it with
a Developer ID and notarizes it (the script says which credentials it needs).

`sh scripts/release-mac-appstore.sh` builds the Mac App Store version. It is sandboxed: it opens only
the folders and files you pick, and its library starts in the app's own container
(`~/Library/Containers/engineer.riteshrana.margin/Data/Documents/Margin`) until you choose another
in Settings. `sh scripts/test-sandbox.sh` runs the Rust tests inside that sandbox.

If the bundler fails with `xattr: option -r not recognized`, a Homebrew `xattr`
is shadowing Apple's; run the build with `PATH="/usr/bin:$PATH"`.

Smoke tests run on WebKit (the engine behind the app's WKWebView) and Chromium:
`npx playwright install webkit chromium` once.

## Layout

- `src/lib/` pure engines: `text`, `markdown`, `style`, `export`, `backend` bridge
- `src/stores/` Zustand stores: settings, library, editor, view
- `src/editor/` CodeMirror editor and extensions (focus, typewriter, POS, style check, wikilinks)
- `src/features/` UI by feature: shell, sidebar, library, document, preview, search, palette, settings, history, menus, toast, export
- `src-tauri/src/commands/` filesystem, trash, versions, metadata, search, seed
- `src-tauri/src/menu.rs` native menu bar built from `src/features/palette/commandIds.json`
- `native/` SwiftUI app for macOS 26 and iOS 26 (see [native/README.md](native/README.md))

## Library on disk

```
<root>/
  Welcome.md …           your documents and folders
  .margin/meta.json      favorites, tags, word goals, tabs, last location
  .margin/versions/      text snapshots, newest 40 per document
  .margin/trash/         deleted items until you empty the trash
```

## Fonts

Bundled in `src/assets/fonts/` (Latin subsets, via Fontsource), all under the
SIL Open Font License 1.1: IBM Plex Mono, Sans and Serif (© IBM Corp.), JetBrains Mono (© JetBrains), Courier Prime
(© Quote-Unquote Apps) and Source Serif 4 (© Adobe). Each family's licence is beside
it (`*-OFL.txt`) and ships inside the apps.

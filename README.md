# Margin

A quiet, offline-first Markdown writing app for macOS. Documents are plain `.md`
files in a folder you choose (default `~/Documents/Margin`). No account, no
server, no network calls.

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

## User guide

Every feature is documented in [docs/user-guide](docs/user-guide/README.md).
Open work, known gaps and release tasks are tracked in [docs/roadmap.md](docs/roadmap.md).
The keyboard shortcut page is generated from the menu definitions:
`npm run docs:shortcuts` (a test fails if it is out of date).

## Build the app

```bash
rustup target add x86_64-apple-darwin                  # once, for Intel support
npm run tauri build -- --target universal-apple-darwin
# → src-tauri/target/universal-apple-darwin/release/bundle/macos/Margin.app (+ .dmg)
codesign --verify --deep --strict src-tauri/target/universal-apple-darwin/release/bundle/macos/Margin.app
```

The bundle is ad-hoc signed (`signingIdentity: "-"`), runs on macOS 13+, and is
not notarized. To share it with other Macs, sign with a Developer ID and notarize.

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
- `docs/superpowers/` design spec and implementation plan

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
SIL Open Font License 1.1: IBM Plex Mono, Sans and Serif (© IBM Corp.,
licence in `IBM-Plex-OFL.txt`), JetBrains Mono (© JetBrains), Courier Prime
(© Quote-Unquote Apps) and Source Serif 4 (© Adobe).

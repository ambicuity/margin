# AGENTS.md

Margin: an offline-first Markdown writing app for macOS. Documents are plain `.md` files in a
user-chosen folder (default `~/Documents/Margin`). No account, no server, no network calls
(except the optional AI assistant, to a service the user configures).

## Two apps, one library

- **Tauri app** (shipping): Tauri 2 (Rust) + React 18 + TypeScript + CodeMirror 6 + Zustand.
- **Native app** (`native/`): SwiftUI for macOS 26 / iOS 26, working toward parity. See `native/README.md`.

Both read and write the same on-disk format; never change one side's format without the other.

## Commands

```bash
npm install
npm run dev                 # browser, in-memory mock backend
npm run tauri dev           # real app, real filesystem
npm run lint                # tsc --noEmit
npm test                    # Vitest (unit + component)
npx playwright test         # E2E, WebKit + Chromium (speed tests run locally only, not on CI)
cargo test --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
sh scripts/test-sandbox.sh  # the Rust tests inside the Mac App Store sandbox
npm run test:native         # SwiftPM tests for native/MarginKit
PATH="/usr/bin:$PATH" npm run tauri build -- --bundles app
```

CI (`.github/workflows/ci.yml`) runs the type check, Vitest, Rust tests and clippy, Playwright
(without the speed tests) and the app bundle build on macOS. Keep it green.

## Where things live

| Path | What |
|---|---|
| `src/lib/` | Pure engines: text, markdown, style, export, backend bridge. No React. |
| `src/stores/` | Zustand stores: settings, library, editor, view. |
| `src/editor/` | CodeMirror setup and extensions (focus, typewriter, style check, wikilinks, authorship). |
| `src/features/` | UI by feature (shell, sidebar, library, preview, palette, settings, history, export, …). |
| `src/features/palette/commandIds.json` | Single source of truth for commands; the native menu bar (`src-tauri/src/menu.rs`) is built from it. |
| `src-tauri/src/commands/` | Filesystem, atomic saves, trash, versions, metadata, search. |
| `native/MarginKit/` | Swift package: library on disk, Markdown, search. Foundation only. |
| `e2e/` | Playwright specs. |

## On-disk format

```
<root>/*.md                 user documents and folders
<root>/.margin/meta.json    favorites, tags, goals, tabs
<root>/.margin/versions/    snapshots, newest 40 per document
<root>/.margin/trash/       deleted items + index.json
```

Writes are atomic. Never lose or silently overwrite user text.

## Rules

- Offline first: no new network calls, telemetry or remote fonts.
- New command → add it to `commandIds.json`, not ad hoc in a menu.
- Feature CSS uses design tokens only (enforced by `src/test/designTokens.test.ts`).
- Tests with every change: Vitest for logic, Playwright for user flows, `cargo test` for Rust.
- Commits: conventional (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`).
- `docs/` is local-only and git-ignored. Do not commit it or link to it from tracked files.

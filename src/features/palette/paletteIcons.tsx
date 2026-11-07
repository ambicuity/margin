// Palette row icons: one per item kind, and one per menu for commands, so a row
// can be recognised before it is read (docs/design/audit.md P-03). Drawn at 16 px
// with a 1.3 px round stroke to match features/shared/icons.tsx.

import type { ReactNode } from 'react';
import { FileIcon } from '../shared/icons';
import type { PaletteItem } from './paletteItems';

const Glyph = ({ children }: { children: ReactNode }) => (
  <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none"
    stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

/** Commands, by menu id (commandIds.json groups). */
const GROUP_GLYPHS: Record<string, ReactNode> = {
  // Margin: settings sliders.
  margin: <><path d="M2 4.5h12M2 11.5h12" /><circle cx="5.5" cy="4.5" r="1.7" fill="var(--pop-glass)" /><circle cx="10.5" cy="11.5" r="1.7" fill="var(--pop-glass)" /></>,
  // File: a page with a folded corner and a plus.
  file: <><path d="M9 1.8H4.3c-.7 0-1.3.6-1.3 1.3v9.8c0 .7.6 1.3 1.3 1.3h7.4c.7 0 1.3-.6 1.3-1.3V5.8z" /><path d="M8 7.5v4M6 9.5h4" /></>,
  // Edit: a pencil.
  edit: <><path d="M10.8 2.4l2.8 2.8-8 8-3.4.6.6-3.4z" /><path d="M9.3 3.9l2.8 2.8" /></>,
  // Format: "A" over a baseline.
  format: <><path d="M4 11l4-8.5 4 8.5M5.4 8h5.2" /><path d="M2.5 14h11" /></>,
  // View: a window with a sidebar.
  view: <><rect x="1.8" y="2.8" width="12.4" height="10.4" rx="2" /><path d="M6 2.8v10.4" /></>,
  // Focus: a target.
  focus: <><circle cx="8" cy="8" r="5.8" /><circle cx="8" cy="8" r="1.6" fill="currentColor" /></>,
  // Go: an arrow.
  go: <path d="M2.5 8h11M9.5 4l4 4-4 4" />,
  // Help: a question mark in a circle.
  help: <><circle cx="8" cy="8" r="6" /><path d="M6.3 6.3a1.8 1.8 0 1 1 2.5 1.6c-.5.2-.8.6-.8 1.1v.4" /><circle cx="8" cy="11.6" r=".4" fill="currentColor" /></>,
};

/** A snippet: a short line that opens into longer text. */
const SNIPPET_GLYPH = <path d="M2.5 4.5h4M2.5 8h11M2.5 11.5h11M9 3l2.5 1.5L9 6" />;

/** A text hit: lines of text. */
const TEXT_GLYPH = <path d="M2.5 4h11M2.5 8h11M2.5 12h7" />;

/** Stable key for the icon a row shows; also exposed as `data-icon` for tests. */
export function iconKey(item: Pick<PaletteItem, 'kind' | 'groupId'>): string {
  if (item.kind !== 'cmd') return item.kind;
  return item.groupId && item.groupId in GROUP_GLYPHS ? `cmd-${item.groupId}` : 'cmd';
}

export function ItemIcon({ item }: { item: Pick<PaletteItem, 'kind' | 'groupId'> }) {
  if (item.kind === 'file') return <FileIcon />;
  if (item.kind === 'text') return <Glyph>{TEXT_GLYPH}</Glyph>;
  if (item.kind === 'snippet') return <Glyph>{SNIPPET_GLYPH}</Glyph>;
  const glyph = item.groupId ? GROUP_GLYPHS[item.groupId] : undefined;
  return glyph ? <Glyph>{glyph}</Glyph> : <span>⌘</span>;
}

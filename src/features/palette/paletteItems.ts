/** Palette rows: files, commands and full-text hits, scored like the prototype. */
import { t } from '../../i18n';
import type { Node } from '../../lib/backend';
import { stripExt } from '../../lib/text/names';
import { pathOf } from '../../stores/librarySelectors';
import type { Command } from './commandTypes';
import type { Snippet } from '../../lib/text/snippets';

export type PaletteMode = 'palette' | 'palette:files' | 'palette:tab';
export type PaletteKind = 'file' | 'cmd' | 'text' | 'snippet';

export interface PaletteItem {
  key: string;
  kind: PaletteKind;
  label: string;
  group: string;
  /** Menu id for commands (commandIds.json), used for the row icon. */
  groupId?: string;
  kbd: string;
  score: number;
  /** File id for files and text hits; command id for commands; the abbreviation for snippets. */
  target: string;
  offset?: number;
  length?: number;
}

export interface PaletteInput {
  mode: PaletteMode;
  query: string;
  root: string;
  files: Node[];
  texts: Record<string, string>;
  commands: Command[];
  groupLabels: Readonly<Record<string, string>>;
  /** The writer's snippets (Settings ▸ Snippets), offered while searching. */
  snippets?: readonly Snippet[];
}

export const PALETTE_MODES: readonly string[] = ['palette', 'palette:files', 'palette:tab'];
export const MAX_ITEMS = 60;
const MAX_HITS = 30;
const HITS_PER_FILE = 3;
const RECENT_FILES_WITHOUT_QUERY = 6;
const HIDDEN_COMMANDS = new Set(['commandPalette', 'openQuickly']);

/** Prototype score: prefix 4, substring 3, subsequence 1, otherwise 0. */
export function score(q: string, str: string): number {
  if (!q) return 1;
  const l = str.toLowerCase();
  if (l.startsWith(q)) return 4;
  if (l.includes(q)) return 3;
  let i = 0;
  for (const ch of q) {
    i = l.indexOf(ch, i);
    if (i < 0) return 0;
    i += 1;
  }
  return 1;
}

function fileItems(input: PaletteInput): PaletteItem[] {
  return [...input.files]
    .sort((a, b) => b.modifiedMs - a.modifiedMs)
    .map((f) => ({
      key: `f:${f.id}`, kind: 'file', label: stripExt(f.name), group: pathOf({ root: input.root }, f.parent),
      kbd: '', score: 0, target: f.id,
    }));
}

function commandItems(input: PaletteInput): PaletteItem[] {
  if (input.mode !== 'palette') return [];
  return input.commands
    .filter((c) => !HIDDEN_COMMANDS.has(c.id) && !c.disabled?.())
    .map((c) => ({
      key: `c:${c.id}`, kind: 'cmd', label: (c.dynamicLabel?.() ?? c.label).replace(/…$/, ''),
      group: input.groupLabels[c.group] ?? c.group, groupId: c.group, kbd: c.kbd, score: 0, target: c.id,
    }));
}

const SNIPPET_PREVIEW = 40;

/** Snippets matching the query by abbreviation or text: "sig — Best,". */
function snippetItems(input: PaletteInput, q: string): PaletteItem[] {
  if (!q || input.mode !== 'palette') return [];
  return (input.snippets ?? [])
    .filter((s) => s.abbr.toLowerCase().includes(q) || s.text.toLowerCase().includes(q))
    .map((s) => ({
      key: `s:${s.abbr}`, kind: 'snippet', label: `${s.abbr} — ${(s.text.split('\n')[0] ?? '').slice(0, SNIPPET_PREVIEW)}`,
      group: t('Snippets'), kbd: '⇥', score: s.abbr.toLowerCase().startsWith(q) ? 4 : 2, target: s.abbr,
    }));
}

function snippet(text: string, at: number, qLen: number): string {
  const lineStart = text.lastIndexOf('\n', at - 1) + 1;
  const start = Math.max(lineStart, at - 30);
  return (start > lineStart ? '…' : '') + (text.slice(start, at + qLen + 50).split('\n')[0] ?? '');
}

function textHits(input: PaletteInput, q: string): PaletteItem[] {
  if (q.length < 2 || input.mode === 'palette:tab') return [];
  const hits: PaletteItem[] = [];
  for (const f of input.files) {
    const text = input.texts[f.id] ?? '';
    const lower = text.toLowerCase();
    let i = lower.indexOf(q);
    for (let n = 0; i >= 0 && n < HITS_PER_FILE && hits.length < MAX_HITS; n += 1) {
      hits.push({
        key: `t:${f.id}:${i}`, kind: 'text', label: snippet(text, i, q.length), group: t('in {name}', { name: stripExt(f.name) }),
        kbd: '', score: 0.9, target: f.id, offset: i, length: q.length,
      });
      i = lower.indexOf(q, i + q.length);
    }
  }
  return hits;
}

export function buildPaletteItems(input: PaletteInput): PaletteItem[] {
  const q = input.query.trim().toLowerCase();
  const files = fileItems(input);
  const cmds = commandItems(input);
  const base = q
    ? [...files, ...cmds, ...textHits(input, q)]
    : input.mode === 'palette' ? [...files.slice(0, RECENT_FILES_WITHOUT_QUERY), ...cmds] : files;
  const scored = [
    ...base.map((x) => ({ ...x, score: x.kind === 'text' ? 0.9 : score(q, x.label) || (score(q, x.group) ? 0.5 : 0) })),
    ...snippetItems(input, q),
  ].filter((x) => x.score > 0);
  if (q) scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, MAX_ITEMS);
}

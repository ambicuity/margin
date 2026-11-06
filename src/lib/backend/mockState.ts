// Mutable in-memory library used by the mock backend. Every exported helper
// takes the state explicitly; path helpers are pure.

import type { Hit, Node, TrashEntry } from './types';

export interface TrashItem {
  entry: TrashEntry;
  files: ReadonlyMap<string, string>;
  folders: ReadonlySet<string>;
}

export interface MockState {
  files: Map<string, string>;
  folders: Set<string>;
  trash: Map<string, TrashItem>;
  tidCounter: number;
  /** Authorship sidecars by document id. */
  authors: Map<string, string>;
}

export const joinPath = (parent: string, name: string): string => (parent ? `${parent}/${name}` : name);
export const parentOf = (rel: string): string => rel.slice(0, Math.max(0, rel.lastIndexOf('/')));
export const nameOf = (rel: string): string => rel.slice(rel.lastIndexOf('/') + 1);
export const isWithin = (rel: string, folder: string): boolean =>
  rel === folder || rel.startsWith(`${folder}/`);
export const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;

const splitExt = (name: string): [string, string] => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
};

export const ancestorsOf = (rel: string): string[] => {
  const parts = rel.split('/');
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join('/'));
};

export function createState(seed: Record<string, string>): MockState {
  return {
    files: new Map(Object.entries(seed)),
    folders: new Set(Object.keys(seed).flatMap(ancestorsOf)),
    trash: new Map(),
    tidCounter: 0,
    authors: new Map(),
  };
}

export const exists = (s: MockState, rel: string): boolean => s.files.has(rel) || s.folders.has(rel);

export function requireExists(s: MockState, rel: string): void {
  if (!exists(s, rel)) throw new Error('missing');
}

export function uniquify(s: MockState, parent: string, name: string): string {
  const [stem, ext] = splitExt(name);
  let candidate = name;
  for (let n = 2; exists(s, joinPath(parent, candidate)); n += 1) candidate = `${stem} ${n}${ext}`;
  return candidate;
}

export function ensureFolders(s: MockState, rel: string): void {
  ancestorsOf(rel).forEach((f) => s.folders.add(f));
}

export function nodeFor(s: MockState, rel: string): Node {
  const kind = s.files.has(rel) ? 'file' : 'folder';
  const now = Date.now();
  const size = kind === 'file' ? (s.files.get(rel) ?? '').length : 0;
  return { id: rel, kind, name: nameOf(rel), parent: parentOf(rel), modifiedMs: now, createdMs: now, size };
}

export function collect(s: MockState, rel: string): { files: Map<string, string>; folders: Set<string> } {
  return {
    files: new Map([...s.files].filter(([k]) => isWithin(k, rel))),
    folders: new Set([...s.folders].filter((f) => isWithin(f, rel))),
  };
}

export function remove(s: MockState, rel: string): void {
  [...s.files.keys()].filter((k) => isWithin(k, rel)).forEach((k) => s.files.delete(k));
  [...s.folders].filter((f) => isWithin(f, rel)).forEach((f) => s.folders.delete(f));
}

/** Insert a captured subtree rooted at `from` so that it lives at `to`. */
export function insertSubtree(s: MockState, sub: TrashItem | ReturnType<typeof collect>, from: string, to: string): Node {
  const rebase = (k: string): string => to + k.slice(from.length);
  sub.files.forEach((text, k) => s.files.set(rebase(k), text));
  sub.folders.forEach((f) => s.folders.add(rebase(f)));
  ensureFolders(s, to);
  return nodeFor(s, to);
}

export function relocate(s: MockState, from: string, to: string): Node {
  const sub = collect(s, from);
  for (const [id, json] of [...s.authors]) {
    if (!isWithin(id, from)) continue;
    s.authors.delete(id);
    s.authors.set(to + id.slice(from.length), json);
  }
  remove(s, from);
  return insertSubtree(s, sub, from, to);
}

export function listTree(s: MockState): Node[] {
  const all = [...new Set([...s.folders, ...s.files.keys()])];
  const sorted = all.sort((a, b) => {
    const depth = a.split('/').length - b.split('/').length;
    return depth !== 0 ? depth : a.localeCompare(b);
  });
  return sorted.map((rel) => nodeFor(s, rel));
}

export function search(s: MockState, query: string, limit: number): Hit[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const hits: Hit[] = [];
  for (const [rel, text] of [...s.files].sort(([a], [b]) => a.localeCompare(b))) {
    text.split('\n').forEach((line, i) => {
      if (hits.length < limit && line.toLowerCase().includes(needle)) {
        hits.push({ rel, line: i + 1, snippet: line.trim() });
      }
    });
    if (hits.length >= limit) break;
  }
  return hits;
}

// Saved searches shown under Smart Folders, kept in .margin/meta.json with the
// library. Pure list operations; the library store saves and announces them.

import type { SmartFolder } from '../lib/backend';

export const SMART_PREFIX = 'smart:';
export const SMART_NAME_MAX = 60;
export const SMART_QUERY_MAX = 500;
const SMART_FOLDERS_MAX = 100;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Validates smart folders read from disk (external data): strings only, named, unique, capped. */
export function cleanSmartFolders(raw: unknown): SmartFolder[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: SmartFolder[] = [];
  for (const entry of raw) {
    if (!isRecord(entry) || typeof entry.name !== 'string' || typeof entry.query !== 'string') continue;
    const name = entry.name.trim().slice(0, SMART_NAME_MAX);
    const query = entry.query.trim().slice(0, SMART_QUERY_MAX);
    if (!name || !query || seen.has(name)) continue;
    seen.add(name);
    out.push({ name, query });
  }
  return out.slice(0, SMART_FOLDERS_MAX);
}

function uniqueName(list: readonly SmartFolder[], wanted: string): string {
  const base = wanted.trim().slice(0, SMART_NAME_MAX) || 'Smart Folder';
  const taken = new Set(list.map((f) => f.name));
  if (!taken.has(base)) return base;
  // The number must fit within the limit, or cleaning would cut it off again.
  const numbered = (n: number): string => `${base.slice(0, SMART_NAME_MAX - ` ${n}`.length).trimEnd()} ${n}`;
  let n = 2;
  while (taken.has(numbered(n))) n += 1;
  return numbered(n);
}

export function addSmartFolder(list: readonly SmartFolder[], name: string, query: string): { list: SmartFolder[]; name: string } {
  const unique = uniqueName(list, name);
  return { list: [...list, { name: unique, query: query.trim().slice(0, SMART_QUERY_MAX) }], name: unique };
}

export const removeSmartFolder = (list: readonly SmartFolder[], name: string): SmartFolder[] =>
  list.filter((f) => f.name !== name);

export const smartCwd = (name: string): string => `${SMART_PREFIX}${name}`;

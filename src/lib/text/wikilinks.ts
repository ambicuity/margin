/** Wikilink parsing, resolution, completion ranking and backlinks from the prototype. */
import { stripExt } from './names';

export interface FileRef {
  id: string;
  name: string;
}

export interface FileWithText extends FileRef {
  text: string;
}

// `[` is excluded inside the name so a run of unclosed `[[` is scanned once, not once per bracket.
const WIKILINK_RE = /\[\[([^[\]\n]+)\]\]/g;
const MAX_SUGGESTIONS = 6;
const NO_MATCH = Number.MAX_SAFE_INTEGER;

/** Inner names of every `[[link]]` in document order (duplicates kept). */
export function extractWikilinks(text: string): string[] {
  return Array.from(text.matchAll(WIKILINK_RE), (match) => match[1] ?? '');
}

/** Comparison key: trimmed, without `.md`/`.txt`, case-folded. `[[ Earth ]]` → `earth`. */
function linkKey(name: string): string {
  return stripExt(name.trim()).toLowerCase();
}

/** Resolves a wikilink target to a file id, ignoring case and `.md`/`.txt` extension. */
export function resolveWikilink(name: string, files: readonly FileRef[]): string | null {
  const key = linkKey(name);
  const hit = files.find((file) => linkKey(file.name) === key);
  return hit ? hit.id : null;
}

/** 0 = name starts with query, 1 = a word starts with query, 2 = substring, else NO_MATCH. */
function matchTier(name: string, query: string): number {
  const lower = name.toLowerCase();
  if (lower.startsWith(query)) return 0;
  const wordStart = lower.split(/[^a-z0-9]+/).some((word) => word.startsWith(query));
  if (wordStart) return 1;
  if (lower.includes(query)) return 2;
  return NO_MATCH;
}

/** Up to six completion candidates, prefix matches first; ties keep input order. */
export function rankSuggestions<T extends FileRef>(
  query: string,
  files: readonly T[],
  excludeId?: string,
): T[] {
  const q = query.toLowerCase();
  return files
    .filter((file) => file.id !== excludeId)
    .map((file, order) => ({ file, order, tier: matchTier(file.name, q) }))
    .filter((entry) => entry.tier !== NO_MATCH)
    .sort((a, b) => a.tier - b.tier || a.order - b.order)
    .slice(0, MAX_SUGGESTIONS)
    .map((entry) => entry.file);
}

function hasEmbedLine(text: string, embed: string): boolean {
  return text.split('\n').some((line) => line.trim().toLowerCase() === embed);
}

/** Ids of files that link to `doc` via `[[name]]` or embed it with `/name` on its own line. */
export function backlinksFor(doc: FileRef, files: readonly FileWithText[]): string[] {
  const key = linkKey(doc.name);
  const embed = `/${doc.name.toLowerCase()}`;
  const linksHere = (text: string): boolean => extractWikilinks(text).some((name) => linkKey(name) === key);
  return files
    .filter((file) => file.id !== doc.id)
    .filter((file) => linksHere(file.text) || hasEmbedLine(file.text, embed))
    .map((file) => file.id);
}

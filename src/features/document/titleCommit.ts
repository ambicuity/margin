// Pure parsing for the title popover fields, ported from the prototype `commitTitle`.

const EXT_RE = /\.[A-Za-z0-9]+$/;
const TAG_RE = /#?([A-Za-z][\w-]*)/g;
const DEFAULT_EXT = '.md';

/** Trims, replaces path-unsafe chars, appends `.md` when no extension; '' when blank. */
export function normalizeTitle(input: string): string {
  const name = input.trim().replace(/[/:]/g, '-');
  if (!name) return '';
  return EXT_RE.test(name) ? name : name + DEFAULT_EXT;
}

/** Lower-case unique tags from text like `#draft #alice` (the `#` is optional). */
export function parseTags(input: string): string[] {
  const tags: string[] = [];
  for (const m of input.matchAll(TAG_RE)) {
    const tag = (m[1] ?? '').toLowerCase();
    if (tag && !tags.includes(tag)) tags.push(tag);
  }
  return tags;
}

/** Digits only; 0 when empty or invalid. */
export function parseGoal(input: string): number {
  return Math.max(0, parseInt(input.replace(/\D/g, ''), 10) || 0);
}

/** End of the base name, for selecting it on open. */
export function baseNameEnd(name: string): number {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? dot : name.length;
}

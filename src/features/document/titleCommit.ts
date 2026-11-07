// Pure parsing for the title popover fields, ported from the prototype `commitTitle`.

/** The kinds of document a title can name; any other “.something” is part of the title. */
const DOC_EXT_RE = /\.(md|markdown|txt|csv)$/i;
const EXT_RE = /\.[A-Za-z0-9]+$/;
const TAG_RE = /#?([A-Za-z][\w-]*)/g;
const DEFAULT_EXT = '.md';

/**
 * The file name for a title typed in the title popover: path characters
 * replaced, no leading dots (a hidden file would vanish from the library), and
 * the document's own extension added unless the title ends in a document
 * extension ("Chapter 1.2" stays Markdown). '' when blank: keep the name.
 */
export function normalizeTitle(input: string, currentName: string): string {
  const name = input.trim().replace(/[/:]/g, '-').replace(/^\.+/, '').trim();
  if (!name) return '';
  if (DOC_EXT_RE.test(name)) return name;
  const ext = EXT_RE.exec(currentName)?.[0] ?? DEFAULT_EXT;
  return name + ext;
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

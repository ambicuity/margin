/** File-name helpers ported from the prototype `uniqueName` and `commitRename`. */

const DOC_EXT_RE = /\.(md|txt)$/i;

/** Splits `name` into `[base, ext]`; `ext` includes the dot, or is '' when absent. */
export function splitExt(name: string): [string, string] {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return [name, ''];
  return [name.slice(0, dot), name.slice(dot)];
}

/** Removes a trailing `.md` or `.txt` (case-insensitive); other extensions stay. */
export function stripExt(name: string): string {
  return name.replace(DOC_EXT_RE, '');
}

/** First of `base+ext`, `base 2+ext`, `base 3+ext`, … not present in `existing` (case-insensitive). */
export function uniqueName(existing: readonly string[], base: string, ext: string): string {
  const taken = new Set(existing.map((name) => name.toLowerCase()));
  let candidate = base + ext;
  let index = 1;
  while (taken.has(candidate.toLowerCase())) {
    index += 1;
    candidate = `${base} ${index}${ext}`;
  }
  return candidate;
}

/** Replaces path-unsafe `/` and `:` with `-` and trims surrounding whitespace. */
export function sanitizeName(name: string): string {
  return name.trim().replace(/[/:]/g, '-');
}

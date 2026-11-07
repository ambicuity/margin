/** Hashtag extraction ported from the prototype `tagsOf`, hardened against code and URLs. */

const HASHTAG_RE = /(^|[\s(])#([A-Za-z][\w-]*)/g;
const FENCED_CODE_RE = /```[\s\S]*?(?:```|$)/g;
const INLINE_CODE_RE = /`[^`\n]*`/g;
const URL_RE = /https?:\/\/\S+/g;
/** A link's target, `](#section)` or `](file.md)`: never tags. */
const LINK_TARGET_RE = /\]\([^)\n]*\)/g;

/** Replaces code blocks, code spans and URLs with spaces so offsets stay stable. */
function blankNonTagRegions(text: string): string {
  const blank = (match: string): string => ' '.repeat(match.length);
  return text.replace(FENCED_CODE_RE, blank).replace(INLINE_CODE_RE, blank).replace(LINK_TARGET_RE, blank).replace(URL_RE, blank);
}

/** Lowercase, unique hashtags in first-seen order. A heading's `# ` is never a tag. */
export function extractHashtags(text: string): string[] {
  const source = blankNonTagRegions(text);
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const match of source.matchAll(HASHTAG_RE)) {
    const tag = (match[2] ?? '').toLowerCase();
    if (seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
  }
  return tags;
}

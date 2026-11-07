// Margin's own markup in a text: link targets, tags, content blocks, URLs.
// An assistant answer that drops or changes them would break links and tag
// lists, so the assistant names any such change before the writer accepts it.

const CODE_RE = /```[\s\S]*?```|`[^`\n]*`/g;

/** The markup a text relies on, each item as written (link labels don't count). */
export function markupOf(text: string): string[] {
  const prose = text.replace(CODE_RE, '');
  const links = [...prose.matchAll(/\[\[([^\]|]+)/g)].map((m) => `[[${m[1]!.trim()}]]`);
  const blocks = prose.split('\n').map((l) => l.trim()).filter((l) => /^\/\S+$/.test(l));
  const tags = [...prose.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]*[\p{L}][\p{L}\p{N}_/-]*)/gu)].map((m) => `#${m[1]}`);
  const urls = [...prose.matchAll(/https?:\/\/[^\s)>\]]+/g)].map((m) => m[0]);
  return [...new Set([...links, ...blocks, ...tags, ...urls])];
}

/** Markup in `before` that `after` no longer has, in order of appearance. */
export function markupChanges(before: string, after: string): string[] {
  const kept = new Set(markupOf(after));
  return markupOf(before).filter((item) => !kept.has(item));
}

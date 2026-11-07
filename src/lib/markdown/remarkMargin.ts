import type { ListItem, Paragraph, Parent, PhrasingContent, Root, RootContent, Table, Text } from 'mdast';
import type { Plugin } from 'unified';
import { SKIP, visit } from 'unist-util-visit';
import { resolveWikilink } from '../text/wikilinks';
import { csvRows } from './blocks';
import { normalizeText } from './outline';
import { createBaseParser } from './parse';
import { toString } from 'mdast-util-to-string';
import { t } from '../../i18n';

export type EmbedResult = { kind: 'csv'; text: string } | { kind: 'doc'; name: string; text: string } | null;

export interface RemarkMarginOptions {
  files: { id: string; name: string }[];
  /** URL for an image in the library, or null when no library file matches. */
  imageUrl(rel: string): string | null;
  embed(name: string): EmbedResult;
  /** Nesting depth of the document being parsed; embeds only resolve at 0. */
  depth?: number;
}

// Same hashtag rule as src/lib/text/tags.ts, applied per text node.
const HASHTAG_RE = /(^|[\s(])#([A-Za-z][\w-]*)/g;
// `[` is excluded inside the name so a run of unclosed `[[` is scanned once, not once per bracket.
const WIKILINK_RE = /\[\[([^[\]\n]+)\]\]/g;
const EMBED_RE = /^\/(\S+\.\w+)$/;
const IMAGE_RE = /\.(jpe?g|png|gif|webp)$/i;
const NO_HASHTAG_PARENTS = new Set(['link', 'linkReference']);

type HastData = { hName: string; hProperties: Record<string, unknown> };
type CustomNode = { type: string; data: HastData; children?: unknown[] };

const text = (value: string): Text => ({ type: 'text', value });

function custom(type: string, hName: string, hProperties: Record<string, unknown>, children?: unknown[]): CustomNode {
  return children ? { type, data: { hName, hProperties }, children } : { type, data: { hName, hProperties } };
}

/** Splits one text node into text / wikilink / hashtag nodes. */
function splitText(value: string, allowHashtags: boolean, files: RemarkMarginOptions['files']): PhrasingContent[] {
  const out: PhrasingContent[] = [];
  let last = 0;
  const re = new RegExp(`${WIKILINK_RE.source}|${HASHTAG_RE.source}`, 'g');
  for (const m of value.matchAll(re)) {
    const index = m.index ?? 0;
    if (m[1] !== undefined) {
      if (index > last) out.push(text(value.slice(last, index)));
      out.push(wikilinkNode(m[1], files) as unknown as PhrasingContent);
    } else if (allowHashtags) {
      const lead = m[2] ?? '';
      if (index + lead.length > last) out.push(text(value.slice(last, index + lead.length)));
      out.push(hashtagNode(m[3] as string) as unknown as PhrasingContent);
    } else {
      continue;
    }
    last = index + m[0].length;
  }
  if (last === 0) return [text(value)];
  if (last < value.length) out.push(text(value.slice(last)));
  return out;
}

function wikilinkNode(name: string, files: RemarkMarginOptions['files']): CustomNode {
  const id = resolveWikilink(name, files);
  const props: Record<string, unknown> = { className: ['wikilink'], dataName: name };
  if (id) props.dataId = id;
  return custom('wikilink', 'a', props, [text(name)]);
}

function hashtagNode(tag: string): CustomNode {
  return custom('hashtag', 'a', { className: ['hashtag'], dataTag: tag.toLowerCase() }, [text(`#${tag}`)]);
}

function transformInline(tree: Root, files: RemarkMarginOptions['files']): void {
  visit(tree, 'text', (node, index, parent) => {
    if (!parent || index === undefined) return;
    const allowHashtags = !NO_HASHTAG_PARENTS.has(parent.type);
    const replacement = splitText(node.value, allowHashtags, files);
    if (replacement.length === 1 && replacement[0]?.type === 'text') return;
    (parent as Parent).children.splice(index, 1, ...replacement);
    return [SKIP, index + replacement.length];
  });
}

function embedTarget(node: Paragraph): string | null {
  if (node.children.length !== 1) return null;
  const only = node.children[0];
  if (!only || only.type !== 'text') return null;
  const m = EMBED_RE.exec(only.value.trim());
  return m ? (m[1] as string) : null;
}

/** A block whose file isn't in the library: says so, in words the preview and exports both keep. */
function missingNode(file: string): Paragraph {
  const node: Paragraph = { type: 'paragraph', children: [text(t('{file} not found in library', { file: `/${file}` }))] };
  node.data = { hProperties: { className: ['missing'] } } as Paragraph['data'];
  return node;
}

function figureNode(file: string, imageUrl: RemarkMarginOptions['imageUrl']): CustomNode {
  const img = custom('embedImage', 'img', { src: imageUrl(file) ?? '', alt: '' });
  const caption = custom('embedCaption', 'figcaption', {}, [text(file)]);
  return custom('figure', 'figure', {}, [img, caption]);
}

function tableNode(rows: string[][], file: string): Table | Paragraph {
  if (rows.length === 0) return missingNode(file);
  const cols = Math.max(...rows.map((r) => r.length));
  const table: Table = {
    type: 'table',
    align: Array.from({ length: cols }, () => null),
    children: rows.map((row) => ({
      type: 'tableRow',
      children: Array.from({ length: cols }, (_, i) => ({ type: 'tableCell', children: [text(row[i] ?? '')] })),
    })),
  };
  table.data = { hProperties: { dataSrc: file } } as Table['data'];
  return table;
}

function sectionNode(name: string, body: string, opts: RemarkMarginOptions): CustomNode {
  const proc = createBaseParser().use(remarkMargin, { ...opts, depth: (opts.depth ?? 0) + 1 });
  const source = normalizeText(body);
  const tree = proc.runSync(proc.parse(source), source) as Root;
  return custom('embed', 'section', { className: ['embed'], dataSrc: name }, tree.children);
}

function embedNode(file: string, opts: RemarkMarginOptions): RootContent {
  if (IMAGE_RE.test(file)) {
    return opts.imageUrl(file) === null ? missingNode(file) : figureNode(file, opts.imageUrl) as unknown as RootContent;
  }
  if ((opts.depth ?? 0) > 0) return missingNode(file);
  const result = opts.embed(file);
  if (!result) return missingNode(file);
  if (result.kind === 'csv') return tableNode(csvRows(result.text), file);
  return sectionNode(result.name, result.text, opts) as unknown as RootContent;
}

function transformEmbeds(tree: Root, opts: RemarkMarginOptions): void {
  visit(tree, 'paragraph', (node, index, parent) => {
    if (!parent || index === undefined) return;
    const file = embedTarget(node);
    if (!file) return;
    parent.children.splice(index, 1, embedNode(file, opts));
    return [SKIP, index + 1];
  });
}

function taskPosition(node: ListItem, source: string): number | null {
  const start = node.position?.start.offset;
  if (start === undefined) return null;
  const bracket = source.indexOf('[', start);
  return bracket === -1 ? null : bracket + 1;
}

function checkboxNode(checked: boolean, pos: number | null, label: string): CustomNode {
  // Named by its task, so a screen reader says "Buy milk, checkbox, checked".
  const props: Record<string, unknown> = { type: 'checkbox', checked, ariaLabel: label };
  if (pos === null) props.disabled = true;
  else props.dataPos = pos;
  return custom('taskCheckbox', 'input', props);
}

/** Replaces GFM's disabled checkbox with one carrying the source offset. */
function transformTasks(tree: Root, source: string, interactive: boolean): void {
  visit(tree, 'listItem', (node) => {
    if (typeof node.checked !== 'boolean') return;
    const first = node.children[0];
    if (!first || first.type !== 'paragraph') return;
    const pos = interactive ? taskPosition(node, source) : null;
    const label = toString(first).trim();
    first.children.unshift(checkboxNode(node.checked, pos, label) as unknown as PhrasingContent, text(' '));
    node.checked = null;
    node.data = { hProperties: { className: ['task-list-item'] } } as ListItem['data'];
  });
}

/**
 * Margin's Markdown extensions: `[[wikilinks]]`, `#hashtags`, `/file.ext`
 * content blocks (images, CSV tables, embedded documents) and interactive
 * task checkboxes. Produces only mdast nodes with `data.hName`, so it works
 * with `allowDangerousHtml: false`.
 */
export const remarkMargin: Plugin<[RemarkMarginOptions], Root> = (opts) => (tree, file) => {
  const source = String(file);
  transformEmbeds(tree, opts);
  transformInline(tree, opts.files);
  transformTasks(tree, source, (opts.depth ?? 0) === 0);
};

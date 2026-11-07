import remarkRehype from 'remark-rehype';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import { rehypeTableWrap } from './rehypeTableWrap';
import rehypeHighlight from 'rehype-highlight';
import rehypeSanitize from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import { normalizeText } from './outline';
import { createBaseParser } from './parse';
import { rehypeSourceLines } from './rehypeSourceLines';
import { remarkMargin, type RemarkMarginOptions } from './remarkMargin';
import { remarkTableFormulas } from './tableFormulas';
import { marginSchema } from './schema';

/**
 * Renders Markdown to sanitized HTML. Synchronous; strips a leading BOM and
 * normalises line endings so `data-pos` offsets refer to the LF text.
 */
export interface RenderFlags {
  /** Tag top-level blocks with `data-line` (live preview only, not exports). */
  sourceLines?: boolean;
}

export function renderMarkdown(text: string, opts: RemarkMarginOptions, flags: RenderFlags = {}): string {
  const source = normalizeText(text);
  const processor = createBaseParser()
    .use(remarkMargin, opts)
    .use(remarkTableFormulas)
    // HTML written in the document is parsed (rehype-raw), then cleaned by the
    // sanitizer below: safe tags stay, scripts, styles and handlers go, words stay.
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypeSourceLines, flags.sourceLines === true) // `false` turns a unified plugin off
    .use(rehypeKatex, { output: 'mathml' })
    .use(rehypeHighlight)
    .use(rehypeSanitize, marginSchema)
    .use(rehypeTableWrap)
    .use(rehypeStringify);
  return String(processor.processSync(source));
}

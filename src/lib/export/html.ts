import katexCss from 'katex/dist/katex.min.css?raw';
import type { TemplateFiles } from '../backend/types';
import { applyShell } from './customTemplate';
import { TEMPLATES, templateRules, type TemplateId } from './templates';

export interface HtmlExportOptions {
  title: string;
  /** Already-rendered, sanitized body HTML (from `renderMarkdown`). */
  bodyHtml: string;
  template: TemplateId;
  /** A custom template's files: its CSS replaces the built-in one; its shell wraps the page. */
  custom?: TemplateFiles | null;
  includeKatexCss?: boolean;
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"]/g, (c) => ESCAPES[c] ?? c);
}

const CHECKBOX = /<input\b[^>]*type=["']?checkbox["']?[^>]*>/gi;

/** Checkboxes do not print well; swap them for the prototype's ☐/☑ glyphs. */
export function replaceCheckboxes(html: string): string {
  return html.replace(CHECKBOX, (tag) => (/\schecked\b/i.test(tag) ? '☑' : '☐'));
}

function templateCss(template: TemplateId): string {
  const tp = TEMPLATES[template];
  return [
    `body{max-width:660px;margin:64px auto;padding:0 24px;font-family:${tp.font};font-size:${tp.size};line-height:1.6;color:#222120}`,
    'h1{font-size:2em;line-height:1.15}',
    'h2{font-size:1.5em;line-height:1.2}',
    'h3{font-size:1.2em;line-height:1.25}',
    'ul,ol{margin:0 0 6px;padding-left:1.2em}',
    'li{margin:0 0 4px}',
    'li.task-list-item{list-style:none;margin-left:-1.2em}',
    'del{color:#888}',
    'code{font-family:ui-monospace,Menlo,monospace;font-size:.88em;background:#f4f3ef;padding:1px 4px;border-radius:3px}',
    'pre code{background:none;padding:0;font-size:1em}',
    '.table-wrap{overflow-x:auto;margin:24px 0}',
    'table{border-collapse:collapse;width:100%;font-size:.85em;margin:0;zoom:var(--fit,1)}',
    'th,td{text-align:left;padding:8px 10px 8px 0;border-bottom:1px solid #ddd}',
    '[align=center]{text-align:center}[align=right]{text-align:right}',
    'th{border-bottom:1.5px solid #222}',
    'blockquote{margin:0 0 18px;padding-left:18px;border-left:3px solid #ddd;color:#555}',
    'pre{background:#f4f3ef;padding:14px 16px;border-radius:6px;font-size:.8em;overflow:auto}',
    'hr{border:0;border-top:1px solid #ddd;margin:32px 0}',
    'img{max-width:100%}',
    'figure{margin:24px 0}',
    'figcaption{color:#888;font-size:.8em;text-align:center}',
    'section.embed{margin:24px 0;padding-left:18px;border-left:3px solid #eee}',
    'p.missing{color:#b00;font-style:italic}',
    'a{color:#b8621b}',
    '@page{size:A4;margin:22mm 20mm}',
    '@media print{body{margin:0 auto;max-width:none}}',
    'h1,h2,h3{break-after:avoid}',
    'table,figure,pre,blockquote{break-inside:avoid}',
    templateRules(template, 'body'),
  ].join('');
}

/** Builds a standalone HTML document around pre-rendered body HTML. */
export function exportHtml(opts: HtmlExportOptions): string {
  const styles = [`<style>${opts.custom ? opts.custom.css : templateCss(opts.template)}</style>`];
  if (opts.includeKatexCss) styles.push(`<style>${katexCss}</style>`);
  const body = replaceCheckboxes(opts.bodyHtml);
  if (opts.custom?.html) return applyShell(opts.custom.html, opts.title, body, styles.join(''));
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    `<title>${escapeHtml(opts.title)}</title>${styles.join('')}</head>` +
    `<body>${body}</body></html>`
  );
}

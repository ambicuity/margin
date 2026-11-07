// Built-in templates: the type and layout of the preview, PDF, HTML and Word
// exports. The first three set font and size only; Book, Report and Docs add
// layout rules (templateRules), scoped so they never reach the app.

import { t } from '../../i18n';

export type TemplateId = 'modern' | 'classic' | 'manuscript' | 'book' | 'report' | 'docs';

export interface Template {
  label: string;
  /** CSS font-family stack used by the preview and the HTML/PDF export. */
  font: string;
  /** CSS body font-size used by the preview and the HTML/PDF export. */
  size: string;
  /** Word font for body text (Word has no web fonts: a font found on most Macs and PCs). */
  docxFont: string;
  /** Word font for headings. */
  docxHeadingFont: string;
  /** Word: justified paragraphs with a first-line indent and no space between them. */
  docxBookParagraphs?: boolean;
}

export const TEMPLATE_IDS: readonly TemplateId[] = ['modern', 'classic', 'manuscript', 'book', 'report', 'docs'];

const SYSTEM_SANS = "-apple-system, 'Helvetica Neue', Helvetica, Arial, sans-serif";

export const TEMPLATES: Record<TemplateId, Template> = {
  modern: {
    label: t('Modern (Sans)'),
    font: SYSTEM_SANS,
    size: '17px',
    docxFont: 'Helvetica Neue',
    docxHeadingFont: 'Helvetica Neue',
  },
  classic: {
    label: t('Classic (Serif)'),
    font: "'Source Serif 4', Georgia, serif",
    size: '19px',
    docxFont: 'Georgia',
    docxHeadingFont: 'Georgia',
  },
  manuscript: {
    label: t('Manuscript (Mono)'),
    font: "'IBM Plex Mono', ui-monospace, monospace",
    size: '15.5px',
    docxFont: 'Courier New',
    docxHeadingFont: 'Courier New',
  },
  book: {
    label: t('Book (Serif)'),
    font: "'IBM Plex Serif', Georgia, serif",
    size: '18px',
    docxFont: 'Georgia',
    docxHeadingFont: 'Georgia',
    docxBookParagraphs: true,
  },
  report: {
    label: t('Report (Sans)'),
    font: "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif",
    size: '16px',
    docxFont: 'Arial',
    docxHeadingFont: 'Georgia',
  },
  docs: {
    label: t('Docs (Plain)'),
    font: SYSTEM_SANS,
    size: '16px',
    docxFont: 'Arial',
    docxHeadingFont: 'Arial',
  },
};

/** Rules per template; `&` stands for the scope. Colours use the preview's variables, with print fallbacks. */
const RULES: Partial<Record<TemplateId, string[]>> = {
  book: [
    '& p{margin:0;text-align:justify;hyphens:auto;-webkit-hyphens:auto;text-indent:1.5em}',
    '& h1+p,& h2+p,& h3+p,& h4+p,& hr+p,& blockquote+p,& ul+p,& ol+p,& pre+p,& table+p,& .table-wrap+p,& figure+p,& p:first-child{text-indent:0}',
    // A printed sheet that starts mid-run (pagedPrint.ts) keeps the indent.
    '&[data-continued] > p:first-child{text-indent:1.5em}',
    '& p+h1,& p+h2,& p+h3{margin-top:1.6em}',
    '& h1,& h2,& h3{text-align:center;font-weight:600}',
    '& h1{font-size:2.1em;margin-bottom:1em}',
    '& h2{font-variant:small-caps;letter-spacing:.04em;font-size:1.3em}',
    '& hr{border:0;margin:1.4em 0;text-align:center}',
    "& hr::after{content:'⁂';color:var(--pv-muted,#777)}",
  ],
  report: [
    '& h1{padding-bottom:.3em;border-bottom:2px solid currentColor}',
    "& h1,& h2,& h3{font-family:'IBM Plex Serif',Georgia,serif;font-weight:600}",
    '& h2{margin-top:1.8em}',
    '& th{text-transform:uppercase;letter-spacing:.05em;font-size:.8em}',
    '& blockquote{border-left:3px solid currentColor;font-style:italic}',
  ],
  docs: [
    '& h1,& h2{padding-bottom:.3em;border-bottom:1px solid var(--pv-line,#d8d8d8)}',
    '& h1{font-size:1.9em}',
    '& h2{font-size:1.4em}',
    '& p,& ul,& ol{line-height:1.55}',
    '& code{font-size:.85em}',
    '& blockquote{border-left:4px solid var(--pv-line,#d8d8d8);color:var(--pv-muted,#5c5c5c)}',
    '& table{font-size:.9em}',
    '& th,& td{border:1px solid var(--pv-line,#d8d8d8);padding:6px 12px}',
  ],
};

/** The template's layout rules, every selector inside `scope` (e.g. `body` or a preview article). */
export function templateRules(id: TemplateId, scope: string): string {
  return (RULES[id] ?? []).map((rule) => rule.replace(/&/g, scope)).join('');
}

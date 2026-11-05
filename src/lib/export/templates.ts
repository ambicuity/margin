export type TemplateId = 'modern' | 'classic' | 'manuscript';

export interface Template {
  label: string;
  /** CSS font-family stack used by the HTML/PDF export. */
  font: string;
  /** CSS body font-size used by the HTML/PDF export. */
  size: string;
  /** Default Word font used by the DOCX export. */
  docxFont: string;
}

export const TEMPLATE_IDS: readonly TemplateId[] = ['modern', 'classic', 'manuscript'];

export const TEMPLATES: Record<TemplateId, Template> = {
  modern: {
    label: 'Modern (Sans)',
    font: "-apple-system, 'Helvetica Neue', Helvetica, Arial, sans-serif",
    size: '17px',
    docxFont: 'Helvetica Neue',
  },
  classic: {
    label: 'Classic (Serif)',
    font: "'Source Serif 4', Georgia, serif",
    size: '19px',
    docxFont: 'Georgia',
  },
  manuscript: {
    label: 'Manuscript (Mono)',
    font: "'IBM Plex Mono', ui-monospace, monospace",
    size: '15.5px',
    docxFont: 'Courier New',
  },
};

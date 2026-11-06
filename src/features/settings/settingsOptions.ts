/** Prototype `prefVals`: segmented groups and toggles with their sub-labels, by section. */
import type { Settings } from '../../stores/settings';

/** Settings sections, in the order the sheet shows them. */
export type SettingsSection = 'appearance' | 'writing' | 'pdf' | 'library' | 'ai' | 'automation';

export interface SegGroup {
  key: 'appearance' | 'editorFont' | 'lineChars' | 'template' | 'sort' | 'language';
  section: SettingsSection;
  label: string;
  options: { value: string; label: string }[];
}

export const SEG_GROUPS: SegGroup[] = [
  { key: 'appearance', section: 'appearance', label: 'Appearance', options: [
    { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }] },
  { key: 'editorFont', section: 'appearance', label: 'Editor font', options: [
    { value: 'IBM Plex Mono', label: 'Mono' }, { value: 'IBM Plex Sans', label: 'Sans' },
    { value: 'IBM Plex Serif', label: 'Serif' }, { value: 'JetBrains Mono', label: 'JetBrains' },
    { value: 'Courier Prime', label: 'Courier' }] },
  { key: 'lineChars', section: 'appearance', label: 'Line width', options: [
    { value: '56', label: 'Narrow' }, { value: '66', label: 'Medium' }, { value: '80', label: 'Wide' }] },
  { key: 'template', section: 'appearance', label: 'Preview template', options: [
    { value: 'modern', label: 'Sans' }, { value: 'classic', label: 'Serif' }, { value: 'manuscript', label: 'Mono' },
    { value: 'book', label: 'Book' }, { value: 'report', label: 'Report' }, { value: 'docs', label: 'Docs' }] },
  { key: 'language', section: 'writing', label: 'Language', options: [
    { value: 'auto', label: 'Auto' }, { value: 'en', label: 'English' }, { value: 'de', label: 'Deutsch' },
    { value: 'fr', label: 'Français' }, { value: 'es', label: 'Español' }, { value: 'it', label: 'Italiano' }] },
  { key: 'sort', section: 'library', label: 'Sort library by', options: [
    { value: 'modified', label: 'Modified' }, { value: 'created', label: 'Created' }, { value: 'name', label: 'Name' }] },
];

export interface ToggleDef {
  section: SettingsSection;
  label: string;
  sub: string;
  get(s: Settings): boolean;
  patch(s: Settings): Partial<Settings>;
}

export const TOGGLES: ToggleDef[] = [
  { section: 'writing', label: 'Smart quotes', sub: 'Turn straight quotes into curly ones, and three dots into an ellipsis',
    get: (s) => s.smartQuotes, patch: (s) => ({ smartQuotes: !s.smartQuotes }) },
  { section: 'writing', label: 'Typewriter mode', sub: 'Keep the line you are writing in the middle of the window',
    get: (s) => s.typewriter, patch: (s) => ({ typewriter: !s.typewriter }) },
  { section: 'writing', label: 'Check spelling', sub: 'Underline misspelled words as you type',
    get: (s) => s.spell, patch: (s) => ({ spell: !s.spell }) },
  { section: 'writing', label: 'Focus mode', sub: 'Dim everything but the sentence or paragraph you are writing (Focus menu)',
    get: (s) => s.focusOn, patch: (s) => ({ focusOn: !s.focusOn }) },
  { section: 'writing', label: 'Style check', sub: 'Flag fillers, clichés, redundancies and your own words (Focus menu)',
    get: (s) => s.styleCheck, patch: (s) => ({ styleCheck: !s.styleCheck }) },
  { section: 'writing', label: 'Syntax highlight', sub: 'Color the parts of speech chosen in the Focus menu',
    get: (s) => s.syntaxOn, patch: (s) => ({ syntaxOn: !s.syntaxOn }) },
  { section: 'pdf', label: 'Title page', sub: 'Start with a page showing the document’s title and the date',
    get: (s) => s.pdfTitlePage, patch: (s) => ({ pdfTitlePage: !s.pdfTitlePage }) },
  { section: 'pdf', label: 'Header', sub: 'The document’s title at the top of every page',
    get: (s) => s.pdfHeader, patch: (s) => ({ pdfHeader: !s.pdfHeader }) },
  { section: 'pdf', label: 'Page numbers', sub: '“3 of 12” at the foot of every page',
    get: (s) => s.pdfPageNumbers, patch: (s) => ({ pdfPageNumbers: !s.pdfPageNumbers }) },
];

/** Segmented values are strings; line width is stored as a number. */
export function segValue(s: Settings, key: SegGroup['key']): string {
  return String(s[key]);
}

export function segPatch(key: SegGroup['key'], value: string): Partial<Settings> {
  return key === 'lineChars' ? { lineChars: Number(value) as Settings['lineChars'] } : ({ [key]: value } as Partial<Settings>);
}

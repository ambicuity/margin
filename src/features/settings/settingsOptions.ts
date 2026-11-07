/** Prototype `prefVals`: segmented groups and toggles with their sub-labels, by section. */
import { t } from '../../i18n';
import type { Settings } from '../../stores/settings';

/** Settings sections, in the order the sheet shows them. */
export type SettingsSection = 'appearance' | 'writing' | 'snippets' | 'pdf' | 'library' | 'ai' | 'privacy' | 'automation';

export interface SegGroup {
  key: 'appearance' | 'editorFont' | 'lineChars' | 'template' | 'sort' | 'language';
  section: SettingsSection;
  label: string;
  options: { value: string; label: string }[];
}

export const SEG_GROUPS: SegGroup[] = [
  { key: 'appearance', section: 'appearance', label: t('Appearance'), options: [
    { value: 'light', label: t('Light') }, { value: 'dark', label: t('Dark') }, { value: 'system', label: t('System') }] },
  { key: 'editorFont', section: 'appearance', label: t('Editor font'), options: [
    { value: 'IBM Plex Mono', label: t('Mono') }, { value: 'IBM Plex Sans', label: t('Sans') },
    { value: 'IBM Plex Serif', label: t('Serif') }, { value: 'JetBrains Mono', label: 'JetBrains' },
    { value: 'Courier Prime', label: 'Courier' }] },
  { key: 'lineChars', section: 'appearance', label: t('Line width'), options: [
    { value: '56', label: t('Narrow') }, { value: '66', label: t('Medium') }, { value: '80', label: t('Wide') }] },
  { key: 'template', section: 'appearance', label: t('Preview template'), options: [
    { value: 'modern', label: t('Sans') }, { value: 'classic', label: t('Serif') }, { value: 'manuscript', label: t('Mono') },
    { value: 'book', label: t('Book') }, { value: 'report', label: t('Report') }, { value: 'docs', label: t('Docs') }] },
  // Language names are shown in their own language, so they stay as written.
  { key: 'language', section: 'writing', label: t('Language'), options: [
    { value: 'auto', label: t('Auto') }, { value: 'en', label: 'English' }, { value: 'de', label: 'Deutsch' },
    { value: 'fr', label: 'Français' }, { value: 'es', label: 'Español' }, { value: 'it', label: 'Italiano' }] },
  { key: 'sort', section: 'library', label: t('Sort library by'), options: [
    { value: 'modified', label: t('Modified') }, { value: 'created', label: t('Created') }, { value: 'name', label: t('Name') }] },
];

export interface ToggleDef {
  section: SettingsSection;
  label: string;
  sub: string;
  get(s: Settings): boolean;
  patch(s: Settings): Partial<Settings>;
}

export const TOGGLES: ToggleDef[] = [
  { section: 'writing', label: t('Smart quotes'), sub: t('Turn straight quotes into curly ones, and three dots into an ellipsis'),
    get: (s) => s.smartQuotes, patch: (s) => ({ smartQuotes: !s.smartQuotes }) },
  { section: 'writing', label: t('Typewriter mode'), sub: t('Keep the line you are writing in the middle of the window'),
    get: (s) => s.typewriter, patch: (s) => ({ typewriter: !s.typewriter }) },
  { section: 'writing', label: t('Check spelling'), sub: t('Underline misspelled words as you type'),
    get: (s) => s.spell, patch: (s) => ({ spell: !s.spell }) },
  { section: 'writing', label: t('Focus mode'), sub: t('Dim everything but the sentence or paragraph you are writing (Focus menu)'),
    get: (s) => s.focusOn, patch: (s) => ({ focusOn: !s.focusOn }) },
  { section: 'writing', label: t('Style check'), sub: t('Flag fillers, clichés, redundancies and your own words (Focus menu)'),
    get: (s) => s.styleCheck, patch: (s) => ({ styleCheck: !s.styleCheck }) },
  { section: 'writing', label: t('Syntax highlight'), sub: t('Color the parts of speech chosen in the Focus menu'),
    get: (s) => s.syntaxOn, patch: (s) => ({ syntaxOn: !s.syntaxOn }) },
  { section: 'pdf', label: t('Title page'), sub: t('Start with a page showing the document’s title and the date'),
    get: (s) => s.pdfTitlePage, patch: (s) => ({ pdfTitlePage: !s.pdfTitlePage }) },
  { section: 'pdf', label: t('Header'), sub: t('The document’s title at the top of every page'),
    get: (s) => s.pdfHeader, patch: (s) => ({ pdfHeader: !s.pdfHeader }) },
  { section: 'pdf', label: t('Page numbers'), sub: t('“3 of 12” at the foot of every page'),
    get: (s) => s.pdfPageNumbers, patch: (s) => ({ pdfPageNumbers: !s.pdfPageNumbers }) },
];

/** Segmented values are strings; line width is stored as a number. */
export function segValue(s: Settings, key: SegGroup['key']): string {
  return String(s[key]);
}

export function segPatch(key: SegGroup['key'], value: string): Partial<Settings> {
  return key === 'lineChars' ? { lineChars: Number(value) as Settings['lineChars'] } : ({ [key]: value } as Partial<Settings>);
}

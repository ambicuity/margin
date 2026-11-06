/** Prototype `prefVals`: segmented groups and toggles with their sub-labels. */
import type { Settings } from '../../stores/settings';

export interface SegGroup {
  key: 'appearance' | 'editorFont' | 'lineChars' | 'template' | 'sort';
  label: string;
  options: { value: string; label: string }[];
}

export const SEG_GROUPS: SegGroup[] = [
  { key: 'appearance', label: 'Appearance', options: [
    { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }] },
  { key: 'editorFont', label: 'Editor font', options: [
    { value: 'IBM Plex Mono', label: 'Plex Mono' }, { value: 'JetBrains Mono', label: 'JetBrains' },
    { value: 'Courier Prime', label: 'Courier' }] },
  { key: 'lineChars', label: 'Line width', options: [
    { value: '56', label: 'Narrow' }, { value: '66', label: 'Medium' }, { value: '80', label: 'Wide' }] },
  { key: 'template', label: 'Preview template', options: [
    { value: 'modern', label: 'Sans' }, { value: 'classic', label: 'Serif' }, { value: 'manuscript', label: 'Mono' }] },
  { key: 'sort', label: 'Sort library by', options: [
    { value: 'modified', label: 'Modified' }, { value: 'created', label: 'Created' }, { value: 'name', label: 'Name' }] },
];

export interface ToggleDef {
  label: string;
  sub: string;
  get(s: Settings): boolean;
  patch(s: Settings): Partial<Settings>;
}

export const TOGGLES: ToggleDef[] = [
  { label: 'Smart quotes', sub: 'Turn straight quotes into curly ones, and three dots into an ellipsis',
    get: (s) => s.smartQuotes, patch: (s) => ({ smartQuotes: !s.smartQuotes }) },
  { label: 'Typewriter mode', sub: 'Keep the line you are writing in the middle of the window',
    get: (s) => s.typewriter, patch: (s) => ({ typewriter: !s.typewriter }) },
  { label: 'Check spelling', sub: 'Underline misspelled words as you type',
    get: (s) => s.spell, patch: (s) => ({ spell: !s.spell }) },
  { label: 'Focus mode', sub: 'Dim everything but the sentence or paragraph you are writing (Focus menu)',
    get: (s) => s.focusOn, patch: (s) => ({ focusOn: !s.focusOn }) },
  { label: 'Style check', sub: 'Flag fillers, clichés, redundancies and your own words (Focus menu)',
    get: (s) => s.styleCheck, patch: (s) => ({ styleCheck: !s.styleCheck }) },
  { label: 'Syntax highlight', sub: 'Color the parts of speech chosen in the Focus menu',
    get: (s) => s.syntaxOn, patch: (s) => ({ syntaxOn: !s.syntaxOn }) },
];

/** Segmented values are strings; line width is stored as a number. */
export function segValue(s: Settings, key: SegGroup['key']): string {
  return String(s[key]);
}

export function segPatch(key: SegGroup['key'], value: string): Partial<Settings> {
  return key === 'lineChars' ? { lineChars: Number(value) as Settings['lineChars'] } : ({ [key]: value } as Partial<Settings>);
}

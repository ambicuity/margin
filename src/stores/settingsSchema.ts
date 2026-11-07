// The shape of user settings, their defaults, and validation of persisted values
// (including migration from older saved formats).

import { cleanSnippets, type Snippet } from '../lib/text/snippets';
import { TEMPLATE_IDS, type TemplateId } from '../lib/export/templates';
import type { PosClass } from '../lib/style/pos';
import type { Language } from '../lib/text/language';

export type Appearance = 'light' | 'dark' | 'system';
export type EditorFont = 'IBM Plex Mono' | 'IBM Plex Sans' | 'IBM Plex Serif' | 'JetBrains Mono' | 'Courier Prime';
export type LineChars = 56 | 66 | 80;
export type LanguageSetting = 'auto' | Language;

/** A built-in template, or `custom:<name>` for one kept in the library (lib/export/customTemplate.ts). */
export type Template = TemplateId | `custom:${string}`;
export type SortKey = 'modified' | 'created' | 'name';
export type FocusUnit = 'sentence' | 'paragraph';
export type StyleCategory = 'fillers' | 'cliches' | 'redundancies' | 'custom';
export type Author = 'human' | 'ai' | 'reference';

export const POS_CLASSES: readonly PosClass[] = ['adj', 'noun', 'adv', 'verb', 'conj'];
export type AiProvider = 'none' | 'anthropic' | 'openai' | 'gemini' | 'openrouter' | 'ollamacloud' | 'ollama' | 'lmstudio' | 'custom';
export const AI_PROVIDERS: readonly AiProvider[] = ['none', 'anthropic', 'openai', 'gemini', 'openrouter', 'ollamacloud', 'ollama', 'lmstudio', 'custom'];
/** How hard the model thinks ('' = its own default); the same names as src-tauri/src/ai/models.rs. */
export const AI_THINKING_LEVELS = ['', 'off', 'on', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
export type AiThinking = (typeof AI_THINKING_LEVELS)[number];

export const STYLE_CATEGORIES: readonly StyleCategory[] = ['fillers', 'cliches', 'redundancies', 'custom'];
export const AUTHORS: readonly Author[] = ['human', 'ai', 'reference'];
export const CUSTOM_WORDS_MAX = 200;
/** Longest custom word, phrase or /pattern/ (patterns need more than a word). */
export const CUSTOM_ENTRY_MAX = 200;

/** Off; at opening; also on switching away; or after so many minutes away. */
export const APP_LOCKS = ['off', 'launch', 'away', '5', '15', '60'] as const;
export type AppLock = (typeof APP_LOCKS)[number];

export interface Settings {
  appearance: Appearance;
  editorFont: EditorFont;
  fontSize: number;
  lineChars: LineChars;
  template: Template;
  /** Style Check, Show Syntax and spelling: detected per document, or fixed. */
  language: LanguageSetting;
  sort: SortKey;
  smartQuotes: boolean;
  spell: boolean;
  /** Grammar underlines from macOS (with spelling, editor/extensions/textCheck.ts). */
  grammar: boolean;
  /** Focus mode: dim everything but the current sentence or paragraph. */
  focusOn: boolean;
  focusUnit: FocusUnit;
  typewriter: boolean;
  /** Show Syntax: colour these parts of speech. */
  syntaxOn: boolean;
  syntaxKinds: PosClass[];
  /** Style check: flag these categories; `custom` uses `styleCustom`. */
  styleCheck: boolean;
  styleKinds: StyleCategory[];
  styleCustom: string[];
  /** Hide Authors: fade text written by these authors. */
  authorsHidden: boolean;
  hiddenAuthors: Author[];
  /** PDF export: a title page, the title atop each page, and "n of N" at the foot. */
  pdfTitlePage: boolean;
  pdfHeader: boolean;
  pdfPageNumbers: boolean;
  /** AI assistant: the writer's own service ('none' until set up), its URL (custom only) and model. */
  aiProvider: AiProvider;
  aiBaseUrl: string;
  aiModel: string;
  /** The level sent with the current model (Settings ▸ AI ▸ Thinking keeps it within the model's levels). */
  aiThinking: AiThinking;
  /** The level the writer last chose; each model gets it, or its nearest level (aiModelChoice.ts). */
  aiThinkingChoice: AiThinking;
  /** Secret that margin://write links must carry (Settings ▸ Automation); '' until created. */
  automationToken: string;
  /** Settings ▸ Privacy: when Margin locks itself (stores/lock.ts). */
  appLock: AppLock;
  /** The writer's text snippets (lib/text/snippets.ts). */
  snippets: Snippet[];
}

export const FONT_SIZE_MIN = 12;
export const FONT_SIZE_MAX = 28;
export const FONT_SIZE_DEFAULT = 17;

export const DEFAULT_SETTINGS: Settings = {
  appearance: 'system',
  editorFont: 'IBM Plex Mono',
  fontSize: FONT_SIZE_DEFAULT,
  lineChars: 66,
  template: 'modern',
  language: 'auto',
  sort: 'modified',
  smartQuotes: true,
  spell: true,
  grammar: true,
  focusOn: false,
  focusUnit: 'sentence',
  typewriter: false,
  syntaxOn: false,
  syntaxKinds: [...POS_CLASSES],
  styleCheck: false,
  styleKinds: [...STYLE_CATEGORIES],
  styleCustom: [],
  authorsHidden: false,
  hiddenAuthors: ['ai', 'reference'],
  pdfTitlePage: false,
  pdfHeader: false,
  pdfPageNumbers: false,
  aiProvider: 'none',
  aiBaseUrl: '',
  aiModel: '',
  aiThinking: '',
  aiThinkingChoice: '',
  automationToken: '',
  snippets: [],
  appLock: 'off',
};

type Rule = readonly unknown[] | 'number' | 'boolean' | { list: readonly unknown[] } | 'words' | 'template' | 'token' | 'url' | 'model' | 'snippets';

/** An https address, or http to this Mac; checked again where it is used (src-tauri/src/ai/providers.rs). */
const URL_RE = /^(?:https:\/\/[^\s/@]+|http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?)(?:\/[^\s]*)?$/i;
const MODEL_RE = /^\S{1,200}$/;

/** 128 random bits as hex (settings/automation.ts), or none yet. */
const TOKEN_RE = /^(?:[0-9a-f]{32})?$/;

const BUILTIN_TEMPLATES: readonly unknown[] = TEMPLATE_IDS;
/** Same limits as the templates folder (src-tauri/src/commands/templates.rs): a plain name. */
const CUSTOM_TEMPLATE_RE = /^custom:(?!\.)[^/\\]{1,120}$/;

const RULES: { [K in keyof Settings]: Rule } = {
  appearance: ['light', 'dark', 'system'],
  editorFont: ['IBM Plex Mono', 'IBM Plex Sans', 'IBM Plex Serif', 'JetBrains Mono', 'Courier Prime'],
  fontSize: 'number',
  lineChars: [56, 66, 80],
  template: 'template',
  language: ['auto', 'en', 'de', 'fr', 'es', 'it'],
  sort: ['modified', 'created', 'name'],
  smartQuotes: 'boolean',
  spell: 'boolean',
  grammar: 'boolean',
  focusOn: 'boolean',
  focusUnit: ['sentence', 'paragraph'],
  typewriter: 'boolean',
  syntaxOn: 'boolean',
  syntaxKinds: { list: POS_CLASSES },
  styleCheck: 'boolean',
  styleKinds: { list: STYLE_CATEGORIES },
  styleCustom: 'words',
  authorsHidden: 'boolean',
  hiddenAuthors: { list: AUTHORS },
  pdfTitlePage: 'boolean',
  pdfHeader: 'boolean',
  pdfPageNumbers: 'boolean',
  aiProvider: AI_PROVIDERS,
  aiBaseUrl: 'url',
  aiModel: 'model',
  aiThinking: AI_THINKING_LEVELS,
  aiThinkingChoice: AI_THINKING_LEVELS,
  automationToken: 'token',
  snippets: 'snippets',
  appLock: APP_LOCKS,
};

export const clampFontSize = (size: number): number =>
  Math.min(FONT_SIZE_MAX, Math.max(FONT_SIZE_MIN, Math.round(size)));

/** Trimmed, unique, non-empty words or phrases, capped in number and length. */
export function cleanWords(words: readonly unknown[]): string[] {
  const out = words.filter((w): w is string => typeof w === 'string').map((w) => w.trim().slice(0, CUSTOM_ENTRY_MAX)).filter(Boolean);
  return [...new Set(out)].slice(0, CUSTOM_WORDS_MAX);
}

function clean(rule: Rule, value: unknown): { ok: boolean; value?: unknown } {
  if (rule === 'number') return { ok: typeof value === 'number' && Number.isFinite(value), value };
  if (rule === 'boolean') return { ok: typeof value === 'boolean', value };
  if (rule === 'snippets') return Array.isArray(value) ? { ok: true, value: cleanSnippets(value) } : { ok: false };
  if (rule === 'words') return Array.isArray(value) ? { ok: true, value: cleanWords(value) } : { ok: false };
  if (rule === 'url') return { ok: typeof value === 'string' && (value === '' || (value.length <= 300 && URL_RE.test(value))), value };
  if (rule === 'model') return { ok: typeof value === 'string' && (value === '' || MODEL_RE.test(value)), value };
  if (rule === 'token') return { ok: typeof value === 'string' && TOKEN_RE.test(value), value };
  if (rule === 'template') return { ok: BUILTIN_TEMPLATES.includes(value) || (typeof value === 'string' && CUSTOM_TEMPLATE_RE.test(value)), value };
  if (Array.isArray(rule)) return { ok: rule.includes(value), value };
  if (!Array.isArray(value)) return { ok: false };
  const allowed = (rule as { list: readonly unknown[] }).list;
  return { ok: true, value: allowed.filter((a) => value.includes(a)) };
}

/** Older builds stored one `syntax` value ('off' | 'all' | a single class) and a session-only focus. */
function migrate(input: Record<string, unknown>): Record<string, unknown> {
  const out = { ...input };
  const syntax = input['syntax'];
  if (typeof syntax === 'string' && !('syntaxOn' in input)) {
    out['syntaxOn'] = syntax !== 'off';
    if (syntax !== 'off' && syntax !== 'all') out['syntaxKinds'] = [syntax];
  }
  return out;
}

/** Keeps only known keys with valid values; clamps the font size; migrates old formats. */
export function sanitizeSettings(input: Partial<Settings> | Record<string, unknown>): Partial<Settings> {
  const source = migrate(input as Record<string, unknown>);
  const out: Partial<Settings> = {};
  for (const key of Object.keys(RULES) as (keyof Settings)[]) {
    if (!(key in source)) continue;
    const result = clean(RULES[key], source[key]);
    if (!result.ok) continue;
    Object.assign(out, { [key]: key === 'fontSize' ? clampFontSize(result.value as number) : result.value });
  }
  return out;
}

export const pickSettings = (state: Settings): Settings =>
  Object.fromEntries((Object.keys(RULES) as (keyof Settings)[]).map((k) => [k, state[k]])) as unknown as Settings;

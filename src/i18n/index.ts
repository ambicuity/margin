// Interface language. English text is the key (as with gettext): untranslated
// text shows in English, and the catalogues map English to each language.
// The language follows the Mac (System Settings ▸ Language & Region, including
// the per-app choice); the Rust side picks it at launch and labels the native
// menus from the same catalogues (src-tauri/src/i18n.rs).

import de from './de.json';
import es from './es.json';
import fr from './fr.json';
import it from './it.json';
import ja from './ja.json';
import ko from './ko.json';
import ptBR from './pt-BR.json';
import ptPT from './pt-PT.json';
import ru from './ru.json';
import zhHans from './zh-Hans.json';
import zhHant from './zh-Hant.json';

export type Locale = 'en' | 'de' | 'fr' | 'es' | 'it' | 'ja' | 'ko' | 'pt-BR' | 'pt-PT' | 'ru' | 'zh-Hans' | 'zh-Hant';
export const LOCALES: readonly Locale[] = ['en', 'de', 'fr', 'es', 'it', 'ja', 'ko', 'pt-BR', 'pt-PT', 'ru', 'zh-Hans', 'zh-Hant'];
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', it: 'Italiano',
  ja: '日本語', ko: '한국어', 'pt-BR': 'Português (Brasil)', 'pt-PT': 'Português (Portugal)',
  ru: 'Русский', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文',
};

/** The locales named by their language alone. */
const SIMPLE_LOCALES: readonly string[] = ['en', 'de', 'fr', 'es', 'it', 'ja', 'ko', 'ru'];

type Catalogue = Record<string, string>;
const CATALOGUES: Record<Exclude<Locale, 'en'>, Catalogue> = {
  de, fr, es, it, ja, ko, 'pt-BR': ptBR, 'pt-PT': ptPT, ru, 'zh-Hans': zhHans, 'zh-Hant': zhHant,
};

/**
 * The Margin locale for one preferred-language tag ("de-AT", "pt_PT",
 * "zh-Hant-TW", "zh-HK"), or null. Portuguese is Brazilian unless the region
 * says Portugal (as Apple's "pt" is); Chinese is Simplified unless the script
 * or region says Traditional (Taiwan, Hong Kong, Macau).
 */
export function localeForTag(tag: string): Locale | null {
  const [base = '', ...rest] = tag.toLowerCase().split(/[-_]/);
  if (base === 'zh') return rest.includes('hant') || rest.some((p) => ['tw', 'hk', 'mo'].includes(p)) ? 'zh-Hant' : 'zh-Hans';
  // A region other than Brazil (Portugal, Angola, Mozambique…) writes European Portuguese.
  if (base === 'pt') return rest.some((p) => p.length === 2 && p !== 'br') ? 'pt-PT' : 'pt-BR';
  return SIMPLE_LOCALES.includes(base) ? (base as Locale) : null;
}

/** The first of the system's preferred languages Margin speaks, else English. */
export function pickLocale(preferred: readonly string[]): Locale {
  for (const tag of preferred) {
    const found = localeForTag(tag);
    if (found) return found;
  }
  return 'en';
}

declare global {
  interface Window {
    /** Set by the Rust side before the page loads. */
    __MARGIN_LOCALE__?: string;
  }
}

function initialLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  if (window.__MARGIN_LOCALE__) return pickLocale([window.__MARGIN_LOCALE__]);
  return typeof navigator === 'undefined' ? 'en' : pickLocale(navigator.languages ?? [navigator.language]);
}

let current: Locale = initialLocale();
let catalogue: Catalogue = current === 'en' ? {} : CATALOGUES[current];
// VoiceOver and hyphenation follow the page's language.
if (typeof document !== 'undefined') document.documentElement.lang = current;

export const locale = (): Locale => current;

function fill(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** The text in the interface language, with `{name}` placeholders filled in. */
export function t(text: string, vars?: Record<string, string | number>): string {
  return fill(catalogue[text] ?? text, vars);
}

/**
 * How many forms a count has in each language, in catalogue order: English
 * and most European languages "one|other"; Russian "one|few|many"
 * (1 файл, 2 файла, 5 файлов); Japanese, Korean and Chinese a single form.
 */
export const PLURAL_FORMS: Readonly<Record<Locale, number>> = {
  en: 2, de: 2, fr: 2, es: 2, it: 2, 'pt-BR': 2, 'pt-PT': 2, ru: 3, ja: 1, ko: 1, 'zh-Hans': 1, 'zh-Hant': 1,
};

/** Which catalogue form a whole number `n` takes in `lang` (CLDR cardinal rules for integers). */
export function pluralIndex(lang: Locale, n: number): number {
  const abs = Math.abs(Math.trunc(n));
  switch (lang) {
    case 'ja': case 'ko': case 'zh-Hans': case 'zh-Hant':
      return 0;
    case 'fr': case 'pt-BR':
      return abs === 0 || abs === 1 ? 0 : 1;
    case 'ru': {
      const ten = abs % 10;
      const hundred = abs % 100;
      if (ten === 1 && hundred !== 11) return 0;
      if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) return 1;
      return 2;
    }
    default:
      return abs === 1 ? 0 : 1;
  }
}

/**
 * A count, in the language's own plural forms. `{n}` is the count. The
 * catalogue key is "one|other" (English); its value has PLURAL_FORMS forms.
 */
export function tn(one: string, other: string, n: number, vars?: Record<string, string | number>): string {
  const forms = catalogue[`${one}|${other}`]?.split('|');
  const form = forms?.length === PLURAL_FORMS[current]
    ? forms[pluralIndex(current, n)]!
    : pluralIndex('en', n) === 0 ? one : other;
  return fill(form, { n, ...vars });
}

/**
 * A command or menu label read from commandIds.json at runtime. Every such
 * label is a catalogue key (the guard test collects them from the JSON), so
 * this is the one lookup that takes a variable.
 */
export function commandLabel(label: string): string {
  return catalogue[label] ?? label;
}

export function setLocaleForTests(next: Locale, entries?: Catalogue): void {
  current = next;
  catalogue = next === 'en' ? {} : entries ?? CATALOGUES[next];
}

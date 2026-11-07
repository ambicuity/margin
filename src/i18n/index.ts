// Interface language. English text is the key (as with gettext): untranslated
// text shows in English, and the catalogues map English to each language.
// The language follows the Mac (System Settings ▸ Language & Region, including
// the per-app choice); the Rust side picks it at launch and labels the native
// menus from the same catalogues (src-tauri/src/i18n.rs).

import de from './de.json';
import es from './es.json';
import fr from './fr.json';
import it from './it.json';

export type Locale = 'en' | 'de' | 'fr' | 'es' | 'it';
export const LOCALES: readonly Locale[] = ['en', 'de', 'fr', 'es', 'it'];
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', it: 'Italiano',
};

type Catalogue = Record<string, string>;
const CATALOGUES: Record<Exclude<Locale, 'en'>, Catalogue> = { de, fr, es, it };

/** The first of the Mac's preferred languages Margin speaks, else English. */
export function pickLocale(preferred: readonly string[]): Locale {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split(/[-_]/)[0] as Locale;
    if (LOCALES.includes(base)) return base;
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
 * A count: `one` for 1 (also 0 in French), `other` otherwise. `{n}` is the count.
 * Catalogues hold both forms as "one|other".
 */
export function tn(one: string, other: string, n: number, vars?: Record<string, string | number>): string {
  const forms = catalogue[`${one}|${other}`]?.split('|');
  const singular = n === 1 || (current === 'fr' && n === 0);
  const form = forms?.length === 2 ? forms[singular ? 0 : 1]! : singular ? one : other;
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

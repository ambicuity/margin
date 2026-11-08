import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain ES module shared with the command line
import { collectKeys, placeholders } from '../../scripts/i18n-keys.mjs';
import de from '../i18n/de.json';
import es from '../i18n/es.json';
import fr from '../i18n/fr.json';
import it_ from '../i18n/it.json';
import ja from '../i18n/ja.json';
import ko from '../i18n/ko.json';
import ptBR from '../i18n/pt-BR.json';
import ptPT from '../i18n/pt-PT.json';
import ru from '../i18n/ru.json';
import zhHans from '../i18n/zh-Hans.json';
import zhHant from '../i18n/zh-Hant.json';
import { PLURAL_FORMS, type Locale } from '../i18n';

const { keys, problems } = collectKeys() as { keys: Map<string, string>; problems: string[] };
const CATALOGUES: Record<string, Record<string, string>> = {
  de, fr, es, it: it_, ja, ko, 'pt-BR': ptBR, 'pt-PT': ptPT, ru, 'zh-Hans': zhHans, 'zh-Hant': zhHant,
};

/** A count's entry ("one|other" key) has as many forms as the language has (PLURAL_FORMS). */
const formsRight = (lang: string, key: string, value: string): boolean =>
  key.includes('|') ? value.split('|').length === PLURAL_FORMS[lang as Locale] : !value.includes('|');

/** The longest catalogue key ending (or starting) at the ▸ next to it. */
function labelAround(words: string[], catalogue: Record<string, string>, fromEnd: boolean): string | null {
  for (let n = Math.min(words.length, 5); n >= 1; n--) {
    const label = (fromEnd ? words.slice(-n) : words.slice(0, n)).join(' ').replace(/[.,:;)’]+$/, '');
    if (label in catalogue) return label;
  }
  return null;
}

/** Every “A ▸ B” inside a key, checked against the translations of A and B. */
function pathsIn(catalogue: Record<string, string>): { checked: number; wrong: string[] } {
  let checked = 0;
  const wrong: string[] = [];
  for (const [key, value] of Object.entries(catalogue)) {
    const pieces = key.split(' ▸ ');
    for (let i = 0; i < pieces.length - 1; i++) {
      const left = labelAround(pieces[i]!.split(' '), catalogue, true);
      const right = labelAround(pieces[i + 1]!.split(' '), catalogue, false);
      if (!left || !right) continue;
      checked += 1;
      const expected = `${catalogue[left]} ▸ ${catalogue[right]}`;
      if (!value.includes(expected)) wrong.push(`${key} → ${value} (expected “${expected}”)`);
    }
  }
  return { checked, wrong };
}

describe('interface translations', () => {
  it('t() and tn() are only called with string literals', () => {
    expect(problems).toEqual([]);
  });

  for (const [lang, catalogue] of Object.entries(CATALOGUES)) {
    it(`${lang}: every interface string is translated, with the same placeholders`, () => {
      const missing = [...keys.keys()].filter((k) => !(k in catalogue));
      expect(missing, `run: node scripts/i18n-keys.mjs missing ${lang}`).toEqual([]);
      const wrong = Object.entries(catalogue)
        .filter(([k, v]) => placeholders(k) !== placeholders(v) || !formsRight(lang, k, v))
        .map(([k]) => k);
      expect(wrong).toEqual([]);
    });

    it(`${lang}: “Settings ▸ AI”-style paths name places exactly as the interface does`, () => {
      // A path inside a message must use the same words as the menus and sections it points to.
      const paths = pathsIn(catalogue);
      expect(paths.checked).toBeGreaterThan(5);
      expect(paths.wrong).toEqual([]);
    });

    it(`${lang}: no translations for text the app no longer uses`, () => {
      expect(Object.keys(catalogue).filter((k) => !keys.has(k))).toEqual([]);
    });
  }
});

import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain ES module shared with the command line
import { collectKeys, placeholders } from '../../scripts/i18n-keys.mjs';
import de from '../i18n/de.json';
import es from '../i18n/es.json';
import fr from '../i18n/fr.json';
import it_ from '../i18n/it.json';

const { keys, problems } = collectKeys() as { keys: Map<string, string>; problems: string[] };
const CATALOGUES: Record<string, Record<string, string>> = { de, fr, es, it: it_ };

describe('interface translations', () => {
  it('t() and tn() are only called with string literals', () => {
    expect(problems).toEqual([]);
  });

  for (const [lang, catalogue] of Object.entries(CATALOGUES)) {
    it(`${lang}: every interface string is translated, with the same placeholders`, () => {
      const missing = [...keys.keys()].filter((k) => !(k in catalogue));
      expect(missing, `run: node scripts/i18n-keys.mjs missing ${lang}`).toEqual([]);
      const wrong = Object.entries(catalogue)
        .filter(([k, v]) => placeholders(k) !== placeholders(v) || (k.includes('|') !== v.includes('|')))
        .map(([k]) => k);
      expect(wrong).toEqual([]);
    });

    it(`${lang}: no translations for text the app no longer uses`, () => {
      expect(Object.keys(catalogue).filter((k) => !keys.has(k))).toEqual([]);
    });
  }
});

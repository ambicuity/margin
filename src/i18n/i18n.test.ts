import { afterEach, describe, expect, it } from 'vitest';
import { commandLabel, LOCALES, pickLocale, PLURAL_FORMS, pluralIndex, setLocaleForTests, t, tn } from './index';

describe('i18n', () => {
  afterEach(() => setLocaleForTests('en'));

  it('picks the first supported language from the Mac’s preferences, else English', () => {
    expect(pickLocale(['de-DE', 'en-US'])).toBe('de');
    expect(pickLocale(['sv-SE', 'fr-CA'])).toBe('fr');
    expect(pickLocale(['sv-SE'])).toBe('en');
    expect(pickLocale([])).toBe('en');
  });

  it('tells Portuguese and Chinese apart by region and script, as Apple does', () => {
    expect(pickLocale(['pt-BR'])).toBe('pt-BR');
    expect(pickLocale(['pt'])).toBe('pt-BR');
    expect(pickLocale(['pt-PT'])).toBe('pt-PT');
    expect(pickLocale(['pt_AO'])).toBe('pt-PT');
    expect(pickLocale(['zh-Hans-CN'])).toBe('zh-Hans');
    expect(pickLocale(['zh-CN'])).toBe('zh-Hans');
    expect(pickLocale(['zh-Hant-TW'])).toBe('zh-Hant');
    expect(pickLocale(['zh-HK'])).toBe('zh-Hant');
    expect(pickLocale(['ja-JP'])).toBe('ja');
    expect(pickLocale(['ko-KR'])).toBe('ko');
    expect(pickLocale(['ru-RU'])).toBe('ru');
  });

  it('each language counts with its own plural rule', () => {
    expect([1, 2, 0].map((n) => pluralIndex('en', n))).toEqual([0, 1, 1]);
    expect([0, 1, 2].map((n) => pluralIndex('pt-BR', n))).toEqual([0, 0, 1]);
    expect([0, 1, 2].map((n) => pluralIndex('pt-PT', n))).toEqual([1, 0, 1]);
    // Russian: 1, 21, 101 файл · 2–4, 22 файла · 5–20, 11–14, 0 файлов
    expect([1, 21, 101, 2, 4, 22, 5, 11, 12, 14, 20, 0, 111].map((n) => pluralIndex('ru', n)))
      .toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2]);
    expect([0, 1, 7].map((n) => pluralIndex('ja', n))).toEqual([0, 0, 0]);
    for (const lang of LOCALES) {
      for (const n of [0, 1, 2, 3, 5, 11, 21, 101]) expect(pluralIndex(lang, n)).toBeLessThan(PLURAL_FORMS[lang]);
    }
  });

  it('Russian and Japanese plurals use their forms', () => {
    setLocaleForTests('ru', { '{n} file|{n} files': '{n} файл|{n} файла|{n} файлов' });
    expect([1, 3, 5, 21].map((n) => tn('{n} file', '{n} files', n))).toEqual(['1 файл', '3 файла', '5 файлов', '21 файл']);
    setLocaleForTests('ja', { '{n} file|{n} files': '{n} 個のファイル' });
    expect(tn('{n} file', '{n} files', 1)).toBe('1 個のファイル');
    // A catalogue entry with the wrong number of forms falls back to English.
    setLocaleForTests('ru', { '{n} file|{n} files': '{n} файл|{n} файлов' });
    expect(tn('{n} file', '{n} files', 5)).toBe('5 files');
  });

  it('English text is the key; untranslated text falls back to English; variables fill in', () => {
    expect(t('Exported {name}', { name: 'a.html' })).toBe('Exported a.html');
    setLocaleForTests('de', { 'Exported {name}': '{name} exportiert' });
    expect(t('Exported {name}', { name: 'a.html' })).toBe('a.html exportiert');
    expect(t('Not translated yet')).toBe('Not translated yet');
  });

  it('plurals pick the form for the count', () => {
    expect(tn('{n} match', '{n} matches', 1)).toBe('1 match');
    expect(tn('{n} match', '{n} matches', 3)).toBe('3 matches');
    setLocaleForTests('fr', { '{n} match|{n} matches': '{n} résultat|{n} résultats' });
    expect(tn('{n} match', '{n} matches', 0)).toBe('0 résultat');
    expect(tn('{n} match', '{n} matches', 2)).toBe('2 résultats');
  });

  it('a missing variable is left visible rather than dropped', () => {
    expect(t('Hello {who}')).toBe('Hello {who}');
  });

  it('command labels from commandIds.json translate by key', () => {
    setLocaleForTests('de', { 'New Document': 'Neues Dokument' });
    expect(commandLabel('New Document')).toBe('Neues Dokument');
    expect(commandLabel('Not in the catalogue')).toBe('Not in the catalogue');
  });
});


import { afterEach, describe, expect, it } from 'vitest';
import { commandLabel, pickLocale, setLocaleForTests, t, tn } from './index';

describe('i18n', () => {
  afterEach(() => setLocaleForTests('en'));

  it('picks the first supported language from the Mac’s preferences, else English', () => {
    expect(pickLocale(['de-DE', 'en-US'])).toBe('de');
    expect(pickLocale(['ja-JP', 'fr-CA'])).toBe('fr');
    expect(pickLocale(['ja-JP'])).toBe('en');
    expect(pickLocale([])).toBe('en');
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


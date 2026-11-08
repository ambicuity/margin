import { describe, expect, it } from 'vitest';
import { MAX_URL_TEXT, parseMarginUrl } from './urlScheme';

/** Parses a 5 MB link; on a busy machine that passes the 5 s default. */
const HEAVY_TEST_MS = 30_000;

describe('parseMarginUrl', () => {
  it('new: a document with text and an optional title', () => {
    expect(parseMarginUrl('margin://new?text=Hello%20world&title=Ideas')).toEqual({ action: 'new', text: 'Hello world', title: 'Ideas' });
    expect(parseMarginUrl('margin://new')).toEqual({ action: 'new', text: '', title: null });
  });

  it('open: a library path, relative, with or without a leading slash', () => {
    expect(parseMarginUrl('margin://open?path=Research%2FEarth.md')).toEqual({ action: 'open', path: 'Research/Earth.md' });
    expect(parseMarginUrl('margin://open?path=/Welcome.md')).toEqual({ action: 'open', path: 'Welcome.md' });
  });

  it('search: opens the palette on a query', () => {
    expect(parseMarginUrl('margin://search?q=rabbit')).toEqual({ action: 'search', query: 'rabbit' });
    // No query: search opens empty (the Home-screen quick action).
    expect(parseMarginUrl('margin://search')).toEqual({ action: 'search', query: '' });
  });

  it('refuses anything else: other schemes, unknown actions, paths that leave the library', () => {
    for (const bad of [
      'https://example.com/new?text=x',
      'margin://append?path=Welcome.md&text=x',
      'margin://patch?path=Welcome.md&text=x',
      'margin://open?path=../secret.md',
      'margin://open?path=Research/../../x.md',
      'margin://open?path=.margin/meta.json',
      'margin://open',
      'not a url',
    ]) expect(parseMarginUrl(bad), bad).toBeNull();
  });

  it('caps the text a link can bring in, and keeps titles to a file name', () => {
    expect(parseMarginUrl(`margin://new?text=${'a'.repeat(MAX_URL_TEXT + 1)}`)).toBeNull();
    expect(parseMarginUrl('margin://new?title=a%2Fb%3Ac')).toEqual({ action: 'new', text: '', title: 'a-b-c' });
  }, HEAVY_TEST_MS);

  it('write: a library document, text, a mode (append by default) and the token', () => {
    expect(parseMarginUrl('margin://write?path=Diary.md&text=Hello&token=abc')).toEqual(
      { action: 'write', path: 'Diary.md', text: 'Hello', mode: 'append', token: 'abc', open: false });
    expect(parseMarginUrl('margin://write?path=Notes/Log&text=x&mode=prepend&token=t&open=1')).toEqual(
      { action: 'write', path: 'Notes/Log.md', text: 'x', mode: 'prepend', token: 't', open: true });
    expect(parseMarginUrl('margin://write?path=a.txt&text=new&mode=replace&token=t')).toMatchObject({ path: 'a.txt', text: 'new', mode: 'replace' });
  });

  it('write: refuses unknown modes, non-text files, empty appends, paths that leave the library', () => {
    for (const bad of [
      'margin://write?path=Diary.md&text=x&mode=delete&token=t',
      'margin://write?path=photo.png&text=x&token=t',
      'margin://write?path=Diary.md&text=&token=t',
      // A link never empties a document.
      'margin://write?path=a.txt&text=&mode=replace&token=t',
      'margin://write?path=../x.md&text=x&token=t',
      'margin://write?text=x&token=t',
    ]) expect(parseMarginUrl(bad), bad).toBeNull();
  });

  it('write without a token still parses, so Margin can explain what is missing', () => {
    expect(parseMarginUrl('margin://write?path=Diary.md&text=x')).toMatchObject({ action: 'write', token: '' });
  });
});

describe('link details', () => {
  it('the action is case-insensitive', () => {
    expect(parseMarginUrl('margin://OPEN?path=Notes.md')).toEqual({ action: 'open', path: 'Notes.md' });
  });
});

import { describe, expect, it } from 'vitest';
import { languageFor, maskForChecking, paragraphsIn } from './textCheck';

describe('text checking: what is sent to macOS', () => {
  it('markup is blanked, never checked, and offsets stay put', () => {
    const text = '## Titel with [[Wikilnk]] and #tagg, see https://exmple.com or [here](http://x.io/pth) and `codde`.\n/imagge.png';
    const masked = maskForChecking(text);
    expect(masked).toHaveLength(text.length);
    for (const gone of ['##', 'Wikilnk', 'tagg', 'exmple', 'pth', 'codde', 'imagge']) expect(masked).not.toContain(gone);
    expect(masked).toContain('Titel with');
    expect(masked).toContain('and');
    expect(masked).toContain('here');
  });

  it('paragraphs on screen, with where each starts', () => {
    const text = 'One para.\n\nTwo\nlines here.\n\n\nThree.';
    expect(paragraphsIn(text, 0, text.length)).toEqual([
      { from: 0, text: 'One para.' },
      { from: 11, text: 'Two\nlines here.' },
      { from: 29, text: 'Three.' },
    ]);
    expect(paragraphsIn(text, 12, 14)).toEqual([{ from: 11, text: 'Two\nlines here.' }]);
  });

  it('with Auto, a long enough paragraph is checked in its own language', () => {
    expect(languageFor('Ich habe einen Fehler gemacht und das ist nicht schlimm, sagt sie.', 'en', true)).toBe('de');
    expect(languageFor('Kurz.', 'en', true)).toBe('en');
    expect(languageFor('Ich habe einen Fehler gemacht und das ist nicht schlimm.', 'en', false)).toBe('en');
  });
});

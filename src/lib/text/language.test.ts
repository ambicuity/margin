import { describe, expect, it } from 'vitest';
import { detectLanguage } from './language';

describe('detectLanguage', () => {
  it('recognises English, German, French, Spanish and Italian prose', () => {
    expect(detectLanguage('The old man walks slowly into the garden and reads a book, but he is tired of it.')).toBe('en');
    expect(detectLanguage('Der alte Mann geht langsam in den Garten und liest ein Buch, aber er ist müde und das ist gut.')).toBe('de');
    expect(detectLanguage('Le vieil homme marche lentement dans le jardin et il lit un livre, mais il est fatigué de la vie.')).toBe('fr');
    expect(detectLanguage('El viejo camina lentamente por el jardín y lee un libro, pero está cansado de la vida que es dura.')).toBe('es');
    expect(detectLanguage('Il vecchio cammina lentamente nel giardino e legge un libro, ma è stanco della vita che non è facile.')).toBe('it');
  });

  it('stays on English when there is too little to go on', () => {
    expect(detectLanguage('')).toBe('en');
    expect(detectLanguage('# Notes')).toBe('en');
    expect(detectLanguage('ok')).toBe('en');
  });

  it('ignores code and Markdown syntax', () => {
    const german = 'Das ist ein kurzer Text über die Stadt, und er ist nicht sehr lang, aber er ist schön.';
    expect(detectLanguage(`\`\`\`\nconst the = and; if (the) { return of; } the and of to in is\n\`\`\`\n\n${german}`)).toBe('de');
  });
});

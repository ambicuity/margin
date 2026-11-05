import { makeView, textsWithClass } from '../testView';
import { posHighlight } from './posHighlight';

const DOC = 'The quick brown fox jumps over the lazy dog.';

describe('posHighlight', () => {
  test('marks adjectives and nouns when showing all classes', () => {
    const view = makeView({ doc: DOC, extensions: posHighlight(() => 'all') });

    expect(textsWithClass(view, 'cm-pos-adj')).toContain('quick');
    expect(textsWithClass(view, 'cm-pos-noun')).toContain('fox');
    expect(textsWithClass(view, 'cm-pos-verb')).toContain('jumps');
  });

  test('filters to a single class', () => {
    const view = makeView({ doc: DOC, extensions: posHighlight(() => 'adj') });

    expect(textsWithClass(view, 'cm-pos-adj').length).toBeGreaterThan(0);
    expect(textsWithClass(view, 'cm-pos-noun')).toEqual([]);
  });

  test('adds nothing when off', () => {
    const view = makeView({ doc: DOC, extensions: posHighlight(() => 'off') });

    expect(view.contentDOM.querySelectorAll('[class*="cm-pos-"]').length).toBe(0);
  });

  test('recomputes after a document change once the debounce elapses', () => {
    vi.useFakeTimers();
    try {
      const view = makeView({ doc: 'A dog.', extensions: posHighlight(() => 'all') });

      view.dispatch({ changes: { from: 6, insert: ' A quick cat.' } });
      expect(textsWithClass(view, 'cm-pos-adj')).toEqual([]);

      vi.advanceTimersByTime(150);
      expect(textsWithClass(view, 'cm-pos-adj')).toContain('quick');
    } finally {
      vi.useRealTimers();
    }
  });
});

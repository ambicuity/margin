import { describe, expect, it } from 'vitest';
import { embedInsertion } from './fileDrop';

const apply = (text: string, e: { from: number; insert: string }) => text.slice(0, e.from) + e.insert + text.slice(e.from);

describe('embedInsertion', () => {
  it('puts embeds on their own line after the line the drop landed in', () => {
    const text = 'First line.\nSecond line.\nThird.';
    const e = embedInsertion(text, 15, ['pic.gif']);
    expect(apply(text, e)).toBe('First line.\nSecond line.\n/pic.gif\nThird.');
    expect(e.caret).toBe(e.from + e.insert.length);
  });

  it('at the start of a line, goes right there without splitting anything', () => {
    const text = 'One.\nTwo.';
    expect(apply(text, embedInsertion(text, 5, ['a.png']))).toBe('One.\n/a.png\nTwo.');
  });

  it('at the very end of a document without a final newline', () => {
    const text = 'Only line';
    expect(apply(text, embedInsertion(text, 9, ['a.png', 'b.png']))).toBe('Only line\n/a.png\n/b.png\n');
  });

  it('in an empty document', () => {
    expect(apply('', embedInsertion('', 0, ['a.png']))).toBe('/a.png\n');
  });

  it('clamps a position past the end', () => {
    const text = 'Short';
    expect(apply(text, embedInsertion(text, 999, ['a.png']))).toBe('Short\n/a.png\n');
  });
});

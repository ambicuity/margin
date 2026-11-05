import { describe, expect, test } from 'vitest';
import { defaultSchema } from 'rehype-sanitize';
import { marginSchema } from './schema';

describe('marginSchema', () => {
  test('extends the default schema without mutating it', () => {
    expect(marginSchema).not.toBe(defaultSchema);
    expect(defaultSchema.tagNames).not.toContain('figure');
  });

  test('allows the elements the renderer emits', () => {
    for (const tag of ['figure', 'figcaption', 'section', 'input', 'del', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'math']) {
      expect(marginSchema.tagNames).toContain(tag);
    }
  });

  test('allows className, data attributes and align on every element', () => {
    const all = marginSchema.attributes?.['*'] ?? [];
    expect(all).toContain('className');
    expect(all).toContain('data*');
    expect(all).toContain('align');
  });

  test('allows checkbox inputs with checked and disabled', () => {
    const input = marginSchema.attributes?.input ?? [];
    expect(input).toContainEqual(['type', 'checkbox']);
    expect(input).toContainEqual(['disabled', true]);
    expect(input).toContain('checked');
  });

  test('allows http, https, data and asset image sources', () => {
    expect(marginSchema.protocols?.src).toEqual(expect.arrayContaining(['http', 'https', 'data', 'asset']));
  });

  test('still strips scripts', () => {
    expect(marginSchema.strip).toContain('script');
    expect(marginSchema.tagNames).not.toContain('script');
  });
});

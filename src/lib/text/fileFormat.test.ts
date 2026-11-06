import { describe, expect, it } from 'vitest';
import { decodeText, encodeText, PLAIN_FORMAT } from './fileFormat';

describe('fileFormat', () => {
  it.each([
    ['plain', 'a\nb\n'],
    ['CRLF', 'a\r\nb\r\n'],
    ['BOM', '﻿a\nb'],
    ['BOM+CRLF', '﻿# T\r\n\r\nx'],
  ])('%s round-trips byte for byte', (_, raw) => {
    const { text, format } = decodeText(raw);
    expect(text).not.toMatch(/\r|﻿/);
    expect(encodeText(text, format)).toBe(raw);
  });

  it('keeps CRLF on lines added in the editor', () => {
    const { format } = decodeText('a\r\nb');
    expect(encodeText('a\nb\nnew line', format)).toBe('a\r\nb\r\nnew line');
  });

  it('leaves plain text alone', () => {
    expect(encodeText('a\nb', PLAIN_FORMAT)).toBe('a\nb');
  });
});

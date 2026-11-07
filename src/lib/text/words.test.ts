import { describe, expect, test } from 'vitest';
import { charCount, excerpt, readingMinutes, wordCount } from './words';

describe('wordCount', () => {
  test('wordCount counts words in every script; each CJK character is a word', () => {
    expect(wordCount('Привет, мир')).toBe(2);
    expect(wordCount('Καλημέρα κόσμε')).toBe(2);
    expect(wordCount('café naïve')).toBe(2);
    expect(wordCount('今日は晴れ')).toBe(5);
    expect(wordCount("don't well-known")).toBe(2);
  });

  test('counts words using the prototype word regex', () => {
    // Arrange
    const text = "Hello world, it's a well-known fact. 123 numbers don't count alone.";

    // Act
    const count = wordCount(text);

    // Assert
    expect(count).toBe(10);
  });

  test('returns identical counts for CRLF and LF input', () => {
    // Arrange
    const lf = 'one two\nthree four\n\nfive';
    const crlf = 'one two\r\nthree four\r\n\r\nfive';

    // Act
    const lfCount = wordCount(lf);
    const crlfCount = wordCount(crlf);

    // Assert
    expect(lfCount).toBe(5);
    expect(crlfCount).toBe(lfCount);
  });

  test('returns zero for empty text', () => {
    expect(wordCount('')).toBe(0);
  });
});

describe('charCount', () => {
  test('excludes carriage returns from the count', () => {
    // Arrange
    const lf = 'ab\ncd';
    const crlf = 'ab\r\ncd';

    // Act / Assert
    expect(charCount(lf)).toBe(5);
    expect(charCount(crlf)).toBe(5);
  });

  test('counts every character including spaces and newlines', () => {
    expect(charCount('a b\n')).toBe(4);
  });
});

describe('readingMinutes', () => {
  test('returns at least one minute for zero words', () => {
    expect(readingMinutes(0)).toBe(1);
  });

  test('rounds up at 220 words per minute', () => {
    expect(readingMinutes(220)).toBe(1);
    expect(readingMinutes(221)).toBe(2);
    expect(readingMinutes(1000)).toBe(5);
  });
});

describe('excerpt', () => {
  test('returns Empty Document for blank text', () => {
    expect(excerpt('', 'Untitled.md')).toBe('Empty Document');
    expect(excerpt('   \n\n', 'Untitled.md')).toBe('Empty Document');
  });

  test('renders the first CSV row with middle dots instead of commas', () => {
    // Arrange
    const text = 'name,age,city\nAda,36,London';

    // Act
    const result = excerpt(text, 'people.csv');

    // Assert
    expect(result).toBe('name · age · city');
  });

  test('returns Empty Document for a blank CSV', () => {
    expect(excerpt('', 'people.csv')).toBe('Empty Document');
  });

  test('skips heading lines and tag-only lines', () => {
    // Arrange
    const text = '# Title\n#draft #todo\n\nFirst real line.\nSecond line.';

    // Act
    const result = excerpt(text, 'note.md');

    // Assert
    expect(result).toBe('First real line. Second line.');
  });

  test('strips markdown emphasis and link brackets', () => {
    expect(excerpt('Some *bold* [[Earth]] | text', 'note.md')).toBe('Some bold Earth  text');
  });

  test('truncates to 160 characters', () => {
    // Arrange
    const text = 'a'.repeat(200);

    // Act
    const result = excerpt(text, 'note.md');

    // Assert
    expect(result).toHaveLength(160);
  });

  test('falls back to the heading text when only headings exist', () => {
    expect(excerpt('## Only a heading', 'note.md')).toBe('Only a heading');
  });

  test('is unaffected by CRLF line endings', () => {
    expect(excerpt('# T\r\nBody here.\r\n', 'note.md')).toBe('Body here.');
  });
});

describe('excerpt reads as plain text', () => {
  it('links, code, strikethrough, list and task marks, footnotes, HTML and content blocks are cleaned away', () => {
    const text = 'Intro with ~~struck~~, `inline code`, a [web link](https://example.com) and ![a pic](x.png).[^1]\n\n- [ ] Open task\n1. First\n> Quoted <u>words</u>\n\n/Elements.csv\n\n|---|---|\n\n```\ncode block\n```';
    expect(excerpt(text, 'note.md')).toBe('Intro with struck, inline code, a web link and a pic. Open task First Quoted words');
  });
});


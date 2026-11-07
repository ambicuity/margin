import { describe, expect, it, test } from 'vitest';
import { extractHashtags } from './tags';

describe('extractHashtags', () => {
  test('returns lowercase unique tags in first-seen order', () => {
    // Arrange
    const text = '#Draft some words #todo and again #draft (#Idea)';

    // Act
    const tags = extractHashtags(text);

    // Assert
    expect(tags).toEqual(['draft', 'todo', 'idea']);
  });

  test('ignores hashtags inside URLs and inline code spans', () => {
    // Arrange
    const text = 'see https://x.com/#frag and `#x` and #real';

    // Act
    const tags = extractHashtags(text);

    // Assert
    expect(tags).toEqual(['real']);
  });

  test('ignores hashtags inside fenced code blocks', () => {
    // Arrange
    const text = '#keep\n```\n#include <stdio.h>\n#fake\n```\n#also';

    // Act
    const tags = extractHashtags(text);

    // Assert
    expect(tags).toEqual(['keep', 'also']);
  });

  test('does not treat a heading marker as a tag', () => {
    expect(extractHashtags('# Heading\n## Another\n#tag')).toEqual(['tag']);
  });

  test('requires the tag to start with a letter and be at a word boundary', () => {
    expect(extractHashtags('#1st word#inside #ok-tag_2')).toEqual(['ok-tag_2']);
  });

  test('returns an empty array for empty text', () => {
    expect(extractHashtags('')).toEqual([]);
  });
});

describe('links are not tags', () => {
  it('a link to a heading, [see](#tables), adds no #tables tag', () => {
    expect(extractHashtags('See [the tables](#tables) and #draft.')).toEqual(['draft']);
  });
});

import { describe, expect, test } from 'vitest';
import { focusRange } from './sentences';

describe('focusRange', () => {
  test('sentence mode returns the sentence containing the caret', () => {
    // Arrange
    const text = 'One. Two! Three?';

    // Act
    const range = focusRange(text, 6, 'sentence');

    // Assert
    expect(range).toEqual([5, 9]);
  });

  test('sentence mode returns the first sentence at caret zero', () => {
    expect(focusRange('One. Two! Three?', 0, 'sentence')).toEqual([0, 4]);
  });

  test('sentence mode returns the last sentence when the caret is at the end', () => {
    expect(focusRange('One. Two! Three?', 16, 'sentence')).toEqual([10, 16]);
  });

  test('sentence mode keeps closing quotes and ellipses with the sentence', () => {
    // Arrange
    const text = 'He said "Go." Then left…';

    // Act / Assert
    expect(focusRange(text, 2, 'sentence')).toEqual([0, 13]);
    expect(focusRange(text, 16, 'sentence')).toEqual([14, 24]);
  });

  test('sentence mode is limited to the current line', () => {
    // Arrange
    const text = 'First line. Still first.\nSecond line here.';

    // Act
    const range = focusRange(text, 30, 'sentence');

    // Assert
    expect(range).toEqual([25, 42]);
  });

  test('paragraph mode returns the bounds of the current line', () => {
    // Arrange
    const text = 'alpha\nbeta gamma\ndelta';

    // Act / Assert
    expect(focusRange(text, 8, 'paragraph')).toEqual([6, 16]);
    expect(focusRange(text, 0, 'paragraph')).toEqual([0, 5]);
    expect(focusRange(text, 22, 'paragraph')).toEqual([17, 22]);
  });

  test('returns an empty range on an empty line', () => {
    expect(focusRange('a\n\nb', 2, 'sentence')).toEqual([2, 2]);
  });
});

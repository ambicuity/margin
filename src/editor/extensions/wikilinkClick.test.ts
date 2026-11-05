import { wikilinkAt } from './wikilinkClick';

describe('wikilinkAt', () => {
  test('returns the link name when the offset is inside the brackets', () => {
    expect(wikilinkAt('see [[Earth]] now', 4)).toBe('Earth');
    expect(wikilinkAt('see [[Earth]] now', 8)).toBe('Earth');
    expect(wikilinkAt('see [[Earth]] now', 13)).toBe('Earth');
  });

  test('returns null outside links', () => {
    expect(wikilinkAt('see [[Earth]] now', 2)).toBeNull();
    expect(wikilinkAt('see [[Earth]] now', 14)).toBeNull();
    expect(wikilinkAt('no links here', 3)).toBeNull();
  });
});

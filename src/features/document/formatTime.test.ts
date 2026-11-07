import { afterEach, describe, expect, it } from 'vitest';
import { setLocaleForTests } from '../../i18n';
import { formatTime } from './formatTime';

describe('formatTime (title popover dates)', () => {
  afterEach(() => setLocaleForTests('en'));

  it('follows the interface language', () => {
    setLocaleForTests('de', {});
    const now = new Date(2026, 10, 6, 12).getTime();
    expect(formatTime(new Date(2025, 2, 5, 9).getTime(), now)).toBe('5. März 2025');
  });

  it('keeps the US style in English', () => {
    const now = new Date(2026, 10, 6, 12).getTime();
    expect(formatTime(new Date(2026, 2, 5, 9).getTime(), now)).toBe('Mar 5');
  });
});

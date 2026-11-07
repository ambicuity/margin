import { afterEach, vi } from 'vitest';
import { setLocaleForTests } from '../../i18n';
import { fmtTime } from './fmtTime';

describe('fmtTime', () => {
  const now = new Date(2026, 10, 5, 14, 30).getTime();

  test('shows the time for today', () => {
    expect(fmtTime(new Date(2026, 10, 5, 9, 5).getTime(), now)).toBe('9:05 AM');
  });

  test('shows month and day for this year', () => {
    expect(fmtTime(new Date(2026, 2, 3).getTime(), now)).toBe('Mar 3');
  });

  test('adds the year for other years', () => {
    expect(fmtTime(new Date(2024, 11, 25).getTime(), now)).toBe('Dec 25, 2024');
  });
});

describe('fmtTime in the interface language', () => {
  afterEach(() => setLocaleForTests('en'));

  it('formats dates the German way when Margin speaks German', () => {
    setLocaleForTests('de', {});
    const now = new Date(2026, 10, 6, 12).getTime();
    expect(fmtTime(new Date(2026, 2, 5, 9).getTime(), now)).toBe('5. März');
    expect(fmtTime(new Date(2025, 2, 5, 9).getTime(), now)).toBe('5. März 2025');
    expect(fmtTime(new Date(2026, 10, 6, 9, 5).getTime(), now)).toBe('09:05');
  });
});

describe('fmtTime spacing', () => {
  afterEach(() => vi.restoreAllMocks());

  it('WebKit’s narrow space before AM/PM becomes a plain one', () => {
    vi.spyOn(Date.prototype, 'toLocaleTimeString').mockReturnValue('9:05\u202fAM');
    const now = new Date(2026, 10, 5, 14, 30).getTime();
    expect(fmtTime(new Date(2026, 10, 5, 9, 5).getTime(), now)).toBe('9:05 AM');
  });
});

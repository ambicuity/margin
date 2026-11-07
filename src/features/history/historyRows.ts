/** Rows for the version list: "Current version" first, then snapshots newest first. */
import type { Version } from '../../lib/backend';
import { t, tn } from '../../i18n';

export interface HistoryRow {
  ms: number | null;
  label: string;
  sub: string;
}

const DATE_FORMAT: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };

export const formatVersionTime = (ms: number): string => new Date(ms).toLocaleString('en-US', DATE_FORMAT);

function versionSub(words: number, now: number): string {
  const d = words - now;
  if (d === 0) return tn('{n} word · same length', '{n} words · same length', words);
  return tn('{n} word · {delta} vs now', '{n} words · {delta} vs now', words, { delta: `${d > 0 ? '+' : '−'}${Math.abs(d)}` });
}

export function historyRows(versions: Version[], currentWords: number): HistoryRow[] {
  return [
    { ms: null, label: t('Current version'), sub: tn('{n} word', '{n} words', currentWords) },
    ...versions.map((v) => ({ ms: v.ms, label: formatVersionTime(v.ms), sub: versionSub(v.words, currentWords) })),
  ];
}

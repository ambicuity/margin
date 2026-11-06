/** Rows for the version list: "Current version" first, then snapshots newest first. */
import type { Version } from '../../lib/backend';

export interface HistoryRow {
  ms: number | null;
  label: string;
  sub: string;
}

const DATE_FORMAT: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };

export const formatVersionTime = (ms: number): string => new Date(ms).toLocaleString('en-US', DATE_FORMAT);

function delta(words: number, now: number): string {
  const d = words - now;
  if (d === 0) return ' · same length';
  return ` · ${d > 0 ? '+' : '−'}${Math.abs(d)} vs now`;
}

export function historyRows(versions: Version[], currentWords: number): HistoryRow[] {
  return [
    { ms: null, label: 'Current version', sub: `${currentWords} words` },
    ...versions.map((v) => ({ ms: v.ms, label: formatVersionTime(v.ms), sub: `${v.words} words${delta(v.words, currentWords)}` })),
  ];
}

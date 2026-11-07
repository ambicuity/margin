// Prototype `fmtTime`: the time for today, "Mon D" this year, else with the year,
// in the interface language's format (English keeps the prototype's US style).

import { locale } from '../../i18n';

const tag = (): string => (locale() === 'en' ? 'en-US' : locale());

/** WebKit puts a narrow no-break space before AM/PM; the list uses a plain one. */
export function fmtTime(ms: number, now: number = Date.now()): string {
  const d = new Date(ms);
  const n = new Date(now);
  if (d.toDateString() === n.toDateString()) {
    const hour = locale() === 'en' ? 'numeric' : '2-digit';
    return d.toLocaleTimeString(tag(), { hour, minute: '2-digit' }).replace(/\u202f/g, ' ');
  }
  const opts: Intl.DateTimeFormatOptions = d.getFullYear() === n.getFullYear()
    ? { month: 'short', day: 'numeric' }
    : { month: 'short', day: 'numeric', year: 'numeric' };
  return d.toLocaleDateString(tag(), opts);
}

/**
 * Calendar-day helpers (local time). Day counters and reminders count calendar days, not
 * 24-hour blocks, so "Day 2" starts at midnight and daylight-saving changes don't shift anything.
 */

export const DAY_MS = 24 * 60 * 60 * 1000;

export function startOfLocalDay(timestamp: number): number {
  const d = new Date(timestamp);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Whole calendar days from `from` to `to` (negative if `to` is earlier). DST-safe. */
export function calendarDaysBetween(from: number, to: number): number {
  const a = new Date(from);
  const b = new Date(to);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / DAY_MS);
}

/** Local midnight `days` calendar days after the day of `timestamp`. */
export function addCalendarDays(timestamp: number, days: number): number {
  const d = new Date(timestamp);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime();
}

/** "Day N" of a goal: the start day is Day 1. Returns null if not started or `at` is before the start. */
export function dayNumber(startedAt: number | null, at: number): number | null {
  if (startedAt === null) return null;
  const days = calendarDaysBetween(startedAt, at);
  return days < 0 ? null : days + 1;
}

const shortDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const longDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

export function formatShortDate(timestamp: number, now = Date.now()): string {
  return new Date(timestamp).getFullYear() === new Date(now).getFullYear()
    ? shortDate.format(timestamp)
    : longDate.format(timestamp);
}

export function formatDateTime(timestamp: number): string {
  return `${longDate.format(timestamp)}, ${time.format(timestamp)}`;
}

/** "today", "tomorrow", "in 3 days", "yesterday", "5 days ago". */
export function relativeDays(days: number): string {
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

/** Local date as YYYY-MM-DD (for file names). */
export function isoDate(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local time as HHMMSS (for file names). */
export function isoTimeCompact(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

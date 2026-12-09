import type { DateFormat, TimeFormat, WeekStart } from './types';

/**
 * The single week-boundary helper used by every week-based computation
 * (volume, streaks, analytics buckets, heatmap, calendar). It reads the
 * `weekStart` setting rather than assuming Monday.
 *
 * All arithmetic uses local calendar days (`setDate`) so a daylight-saving
 * transition never shifts the boundary off local midnight.
 */

const MS_PER_DAY = 86400000;

/** 0 = Sunday … 6 = Saturday, matching `Date.getDay()`. */
export function weekStartDay(weekStart: WeekStart): number {
  return weekStart === 'sunday' ? 0 : 1;
}

export function startOfWeekFor(date: Date, weekStart: WeekStart = 'monday'): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const offset = (d.getDay() - weekStartDay(weekStart) + 7) % 7;
  d.setDate(d.getDate() - offset);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function endOfWeekFor(date: Date, weekStart: WeekStart = 'monday'): Date {
  const end = new Date(startOfWeekFor(date, weekStart));
  end.setDate(end.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return end;
}

export function addCalendarDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** Seven consecutive local days beginning at the week start. */
export function weekDates(date: Date, weekStart: WeekStart = 'monday'): Date[] {
  const start = startOfWeekFor(date, weekStart);
  return Array.from({ length: 7 }, (_, i) => addCalendarDays(start, i));
}

/** Stable YYYY-MM-DD key of a local calendar day. */
export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function keyToLocalDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Key of the week a date belongs to (the key of its first day). */
export function weekKey(date: Date, weekStart: WeekStart = 'monday'): string {
  return dayKey(startOfWeekFor(date, weekStart));
}

export function isSameWeek(a: Date, b: Date, weekStart: WeekStart = 'monday'): boolean {
  return weekKey(a, weekStart) === weekKey(b, weekStart);
}

/** Calendar-day distance (DST-safe), b − a. */
export function calendarDaysBetween(a: Date, b: Date): number {
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / MS_PER_DAY);
}

/** Weekday headers in week-start order, e.g. Mon…Sun or Sun…Sat. */
export function weekdayHeaders(weekStart: WeekStart = 'monday'): string[] {
  const base = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const start = weekStartDay(weekStart);
  return Array.from({ length: 7 }, (_, i) => base[(start + i) % 7]);
}

const DATE_PRESETS: Record<DateFormat, Intl.DateTimeFormatOptions> = {
  iso: { year: 'numeric', month: '2-digit', day: '2-digit' },
  mdy: { year: 'numeric', month: 'short', day: 'numeric' },
  dmy: { year: 'numeric', month: 'short', day: 'numeric' },
};

/** Format a date using `Intl`; changing the format never touches stored values. */
export function formatDateIntl(
  input: Date | string,
  format: DateFormat = 'iso',
  locale = 'en-GB',
): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (format === 'iso') return dayKey(date);
  const opts = DATE_PRESETS[format];
  return new Intl.DateTimeFormat(format === 'mdy' ? 'en-US' : locale, opts).format(date);
}

export function formatTimeIntl(
  input: Date | string,
  timeFormat: TimeFormat = '24',
  locale = 'en-GB',
): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: timeFormat === '12',
  }).format(date);
}

/** Normalise an unknown stored value to a valid week start. */
export function normaliseWeekStart(value: unknown): WeekStart {
  return value === 'sunday' ? 'sunday' : 'monday';
}

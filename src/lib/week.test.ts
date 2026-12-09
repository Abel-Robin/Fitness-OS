import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  addCalendarDays,
  calendarDaysBetween,
  dayKey,
  formatDateIntl,
  formatTimeIntl,
  startOfWeekFor,
  weekDates,
  weekdayHeaders,
  weekKey,
} from './week';

afterEach(() => vi.useRealTimers());

describe('shared week helper', () => {
  it('attributes a year-boundary date to the right week under both settings', () => {
    // 2026-12-31 is a Thursday. Monday-start week begins Mon 28 Dec;
    // Sunday-start week begins Sun 27 Dec.
    const d = new Date(2026, 11, 31, 12, 0, 0);
    expect(dayKey(startOfWeekFor(d, 'monday'))).toBe('2026-12-28');
    expect(dayKey(startOfWeekFor(d, 'sunday'))).toBe('2026-12-27');

    // New Year's Day 2027 is a Friday and still in the same week under both.
    const jan1 = new Date(2027, 0, 1, 9, 0, 0);
    expect(dayKey(startOfWeekFor(jan1, 'monday'))).toBe('2026-12-28');
    expect(dayKey(startOfWeekFor(jan1, 'sunday'))).toBe('2026-12-27');
    expect(weekKey(jan1, 'monday')).toBe(weekKey(d, 'monday'));
  });

  it('keeps every week boundary at local midnight across a DST transition', () => {
    // The European DST change is 2026-03-29. Regardless of the host timezone,
    // a calendar-based week start must stay at 00:00 local on all seven days.
    const anchor = new Date(2026, 2, 29, 23, 30, 0);
    const days = weekDates(anchor, 'monday');
    expect(dayKey(days[0])).toBe('2026-03-23');
    expect(dayKey(days[6])).toBe('2026-03-29');
    days.forEach((day) => {
      expect(day.getHours()).toBe(0);
      expect(day.getMinutes()).toBe(0);
      expect(day.getSeconds()).toBe(0);
    });
    // Seven calendar days apart even though one day may be 23 or 25 hours.
    expect(calendarDaysBetween(days[0], days[6])).toBe(6);
    expect(dayKey(addCalendarDays(days[0], 7))).toBe('2026-03-30');
    expect(addCalendarDays(days[0], 7).getHours()).toBe(0);
  });

  it('orders weekday headers from the configured start', () => {
    expect(weekdayHeaders('monday')).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(weekdayHeaders('sunday')).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  });

  it('formats dates and times through Intl without touching stored values', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 29, 13, 5, 0));
    expect(formatDateIntl('2026-03-29T12:00:00', 'iso')).toBe('2026-03-29');
    expect(formatDateIntl('2026-03-29T12:00:00', 'mdy')).toContain('Mar');
    expect(formatDateIntl('2026-03-29T12:00:00', 'dmy')).toContain('Mar');
    const t24 = formatTimeIntl(new Date(2026, 2, 29, 13, 5), '24');
    const t12 = formatTimeIntl(new Date(2026, 2, 29, 13, 5), '12');
    expect(t24).toBe('13:05');
    expect(t12).toContain('01:05');
    expect(t12.toUpperCase()).toContain('PM');
  });
});

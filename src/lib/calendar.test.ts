import { describe, expect, it } from 'vitest';
import { buildYearGrid, monthlyRecap, quartileBands } from './calendar';

const days = new Map([
  ['2026-01-01', { volume: 100, sessions: 1 }],
  ['2026-01-02', { volume: 200, sessions: 2 }],
]);

describe('year heatmap', () => {
  it('aligns weekday headers and the first week under both settings', () => {
    const monday = buildYearGrid(2026, 'monday', days);
    expect(monday.headers).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    // 1 Jan 2026 is a Thursday. Monday-start week begins 29 Dec 2025, so the
    // first three cells are outside the year and 1 Jan is index 3.
    expect(monday.weeks[0][0]).toBeNull();
    expect(monday.weeks[0][2]).toBeNull();
    expect(monday.weeks[0][3]?.date).toBe('2026-01-01');
    expect(monday.weeks[0][3]?.sessions).toBe(1);

    const sunday = buildYearGrid(2026, 'sunday', days);
    expect(sunday.headers).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    // Sunday-start week begins 28 Dec 2025, so 1 Jan lands at index 4.
    expect(sunday.weeks[0][4]?.date).toBe('2026-01-01');
    expect(sunday.weeks[0][3]).toBeNull();
  });

  it('renders a leap day and a year boundary', () => {
    const leap = buildYearGrid(2028, 'monday', new Map());
    const keys = leap.weeks
      .flat()
      .filter(Boolean)
      .map((c) => c!.date);
    expect(keys).toContain('2028-02-29');
    expect(keys[0]).toBe('2028-01-01');
    expect(keys[keys.length - 1]).toBe('2028-12-31');

    const boundary = buildYearGrid(2025, 'monday', new Map());
    const last = boundary.weeks[boundary.weeks.length - 1].filter(Boolean);
    expect(last[last.length - 1]!.date).toBe('2025-12-31');
  });

  it('bands daily volume into empty plus four quartiles', () => {
    const band = quartileBands([10, 20, 30, 40]);
    expect(band(0)).toBe(0);
    expect(band(10)).toBe(1);
    expect(band(20)).toBe(1);
    expect(band(30)).toBe(2);
    expect(band(41)).toBe(4);
  });
});

describe('monthly recap', () => {
  const workouts = [
    {
      id: 'w1',
      name: 'Push day',
      startedAt: '2026-01-03T10:00:00',
      endedAt: '2026-01-03T11:00:00',
      tags: ['Push'],
      volume: 500,
    },
    {
      id: 'w2',
      name: 'Leg day',
      startedAt: '2026-01-05T10:00:00',
      endedAt: '2026-01-05T11:00:00',
      tags: ['Leg Day'],
      volume: 700,
    },
    {
      id: 'w3',
      name: 'February session',
      startedAt: '2026-02-02T10:00:00',
      endedAt: '2026-02-02T11:00:00',
      tags: [],
      volume: 999,
    },
  ];
  const records = [
    { type: 'weight' as const, achievedAt: '2026-01-10T10:00:00', exerciseName: 'Squat' },
    { type: 'reps' as const, achievedAt: '2026-02-10T10:00:00', exerciseName: 'Squat' },
  ];

  it('reconciles totals for the month only', () => {
    const recap = monthlyRecap({ year: 2026, month: 0, workouts, records });
    expect(recap.label).toBe('January 2026');
    expect(recap.sessions).toBe(2);
    expect(recap.tonnage).toBe(1200);
    expect(recap.prs).toBe(1);
    expect(recap.bestStreak).toBe(1); // 3 Jan and 5 Jan are not consecutive
    expect(recap.toText()).toContain('2 sessions · 1,200 kg tonnage');
    expect(recap.toText()).toContain('January 2026');
  });

  it('omits private session names from the share text', () => {
    const recap = monthlyRecap({ year: 2026, month: 0, workouts, records, includeNames: false });
    expect(recap.toText()).not.toContain('Push day');
    expect(recap.toText()).not.toContain('Push');
    expect(recap.sessions).toBe(2);
  });
});

import { describe, expect, it } from 'vitest';
import {
  acwrBand,
  acuteChronicRatio,
  muscleSetsBetween,
  volumeBand,
  weeklyMuscleSets,
  type VolumeWorkout,
} from './volume';

function workout(iso: string, exercises: VolumeWorkout['exercises'], ended = true): VolumeWorkout {
  return { startedAt: iso, endedAt: ended ? iso : null, exercises };
}

function tonnageRow(iso: string, kg = 1000) {
  // 1 set × 100 kg × 10 reps = 1,000 kg tonnage.
  return workout(iso, [
    {
      muscleGroup: 'Chest',
      sets: [{ completed: true, type: 'normal', weight: kg / 10, reps: 10 }],
    },
  ]);
}

describe('weekly muscle volume', () => {
  it('counts a primary as 1.0 and a secondary as 0.5, excluding warm-ups', () => {
    const rows = [
      workout('2026-01-07T10:00:00', [
        {
          muscleGroup: 'Chest',
          secondary: ['Shoulders', 'Triceps'],
          sets: [
            { completed: true, type: 'warmup', weight: 40, reps: 10 },
            { completed: true, type: 'normal', weight: 80, reps: 8 },
            { completed: true, type: 'normal', weight: 80, reps: 8 },
            { completed: true, type: 'normal', weight: 80, reps: 8 },
            { completed: false, type: 'normal', weight: 100, reps: 5 },
          ],
        },
      ]),
    ];
    const sets = muscleSetsBetween(
      rows,
      new Date(2026, 0, 5, 0, 0, 0),
      new Date(2026, 0, 11, 23, 59, 59, 999),
    );
    // 3 completed working sets: Chest 3, Shoulders 3×0.5=1.5, Triceps 1.5.
    expect(sets.Chest).toBe(3);
    expect(sets.Shoulders).toBe(1.5);
    expect(sets.Triceps).toBe(1.5);
    expect(sets.Back).toBe(0);
  });

  it('bands volume against the 10–20 target with 6 and 25 flags', () => {
    expect(volumeBand(0)).toBe('none');
    expect(volumeBand(5)).toBe('undertrained');
    expect(volumeBand(6)).toBe('low');
    expect(volumeBand(9)).toBe('low');
    expect(volumeBand(10)).toBe('optimal');
    expect(volumeBand(20)).toBe('optimal');
    expect(volumeBand(21)).toBe('elevated');
    expect(volumeBand(25)).toBe('elevated');
    expect(volumeBand(26)).toBe('high');
  });

  it('attributes a Sunday session to different weeks under each setting', () => {
    // Sunday 2026-01-04. Monday-start week is 29 Dec–4 Jan (previous week);
    // Sunday-start week is 4–10 Jan (current week).
    const rows = [tonnageRow('2026-01-04T20:00:00')];
    const now = new Date(2026, 0, 7, 12, 0, 0);
    const monday = weeklyMuscleSets(rows, { now, weekStart: 'monday' });
    const sunday = weeklyMuscleSets(rows, { now, weekStart: 'sunday' });
    expect(monday.Chest).toBe(0);
    expect(sunday.Chest).toBe(1);
    const previousSunday = weeklyMuscleSets(rows, { now, weekStart: 'sunday', offsetWeeks: -1 });
    expect(previousSunday.Chest).toBe(0);
  });
});

describe('acute:chronic workload ratio', () => {
  const now = new Date(2026, 0, 7, 12, 0, 0); // week of 5–11 Jan
  const base = [
    tonnageRow('2026-01-06T10:00:00'), // current week: 1000
    tonnageRow('2026-01-02T10:00:00'), // −1 week
    tonnageRow('2025-12-24T10:00:00'), // −2
    tonnageRow('2025-12-17T10:00:00'), // −3
    tonnageRow('2025-12-10T10:00:00'), // −4
  ];

  it('computes ratio 1.0 and bands each threshold', () => {
    const result = acuteChronicRatio(base, { now, weekStart: 'monday' });
    expect(result.available).toBe(true);
    expect(result.ratio).toBe(1);
    expect(result.band).toBe('optimal');
    expect(acwrBand(0.79)).toBe('undertraining');
    expect(acwrBand(0.8)).toBe('optimal');
    expect(acwrBand(1.3)).toBe('optimal');
    expect(acwrBand(1.31)).toBe('caution');
    expect(acwrBand(1.5)).toBe('caution');
    expect(acwrBand(1.51)).toBe('spike');
  });

  it('is unavailable until four full weeks each have a session', () => {
    const rows = base.slice(0, 4); // only three trailing weeks
    const result = acuteChronicRatio(rows, { now, weekStart: 'monday' });
    expect(result.available).toBe(false);
    expect(result.ratio).toBeNull();
    expect(result.reason).toContain('Four full weeks of history are required');
  });

  it('reaches caution and spike when the acute week jumps', () => {
    const rows = [
      tonnageRow('2026-01-06T10:00:00', 1400),
      tonnageRow('2026-01-02T10:00:00'),
      tonnageRow('2025-12-24T10:00:00'),
      tonnageRow('2025-12-17T10:00:00'),
      tonnageRow('2025-12-10T10:00:00'),
    ];
    expect(acuteChronicRatio(rows, { now, weekStart: 'monday' }).band).toBe('caution');
    rows[0] = tonnageRow('2026-01-06T10:00:00', 1600);
    expect(acuteChronicRatio(rows, { now, weekStart: 'monday' }).band).toBe('spike');
  });
});

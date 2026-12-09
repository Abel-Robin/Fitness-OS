import { describe, expect, it } from 'vitest';
import { bestStreakFromKeys, currentRecords, daysStanding, hallOfFame } from './records';
import type { PersonalRecord } from './types';

function pr(over: Partial<PersonalRecord>): PersonalRecord {
  return {
    id: 'pr1',
    userId: 'u1',
    exerciseId: 'ex_bench',
    exerciseName: 'Bench',
    type: 'weight',
    value: 100,
    weight: 100,
    reps: 1,
    workoutId: 'w1',
    achievedAt: '2026-01-01T10:00:00.000Z',
    ...over,
  };
}

describe('PR hall of fame', () => {
  it('keeps only the current record per exercise and kind', () => {
    const rows = [
      pr({ id: 'old', value: 90, achievedAt: '2025-12-01T10:00:00.000Z' }),
      pr({ id: 'new', value: 100, achievedAt: '2026-01-01T10:00:00.000Z' }),
      pr({ id: 'reps', type: 'reps', value: 12, achievedAt: '2026-01-02T10:00:00.000Z' }),
      pr({ id: 'vol', type: 'volume', value: 800, achievedAt: '2026-01-03T10:00:00.000Z' }),
      pr({ id: 'e1rm', type: 'est1rm', value: 110, achievedAt: '2026-01-04T10:00:00.000Z' }),
    ];
    const current = currentRecords(rows);
    expect(current).toHaveLength(4);
    expect(current.find((r) => r.type === 'weight')?.id).toBe('new');
    const fame = hallOfFame(rows, new Date(2026, 0, 10, 12, 0, 0));
    expect(fame).toHaveLength(1);
    expect(fame[0].exerciseName).toBe('Bench');
    expect(fame[0].records).toHaveLength(4);
  });

  it('computes days stood from calendar dates, zero on the day', () => {
    const lateOnTheDay = new Date(2026, 0, 10, 23, 30, 0).toISOString();
    expect(daysStanding(lateOnTheDay, new Date(2026, 0, 10, 1, 0, 0))).toBe(0);
    expect(daysStanding(new Date(2026, 0, 1, 10, 0).toISOString(), new Date(2026, 0, 10, 12))).toBe(
      9,
    );
    expect(
      daysStanding(new Date(2025, 11, 31, 10, 0).toISOString(), new Date(2026, 0, 1, 12)),
    ).toBe(1);
  });

  it('drops a superseded record rather than accumulating it', () => {
    const rows = [
      pr({ id: 'a', value: 80, type: 'weight' }),
      pr({ id: 'b', value: 120, type: 'weight', achievedAt: '2026-01-05T10:00:00.000Z' }),
    ];
    const fame = hallOfFame(rows, new Date(2026, 0, 6, 12, 0, 0));
    expect(fame[0].records.map((r) => r.record.id)).toEqual(['b']);
    expect(fame[0].records[0].days).toBe(1);
  });

  it('computes a best streak from calendar keys', () => {
    expect(bestStreakFromKeys(['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-05'])).toBe(3);
    expect(bestStreakFromKeys([])).toBe(0);
  });
});

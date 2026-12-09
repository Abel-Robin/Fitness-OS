import { describe, expect, it } from 'vitest';
import { isPainActive, painExpiry, rankSubstitutes } from './pain';
import type { Exercise, PainFlag } from './types';

function flag(over: Partial<PainFlag> = {}): PainFlag {
  return {
    id: 'pf1',
    userId: 'u1',
    exerciseId: 'ex_barbell_bench_press',
    severity: 'mild',
    createdAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2026-01-15T00:00:00.000Z',
    revokedAt: null,
    clearedAt: null,
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...over,
  };
}

function exercise(over: Partial<Exercise> & { id: string; name: string }): Exercise {
  return {
    muscleGroup: 'Chest',
    secondary: [],
    equipment: 'Barbell',
    difficulty: 'Beginner',
    instructions: [],
    isCustom: false,
    createdAt: '2024-01-01T00:00:00.000Z',
    ...over,
  };
}

describe('pain flags', () => {
  it('expires mild and moderate flags automatically after fourteen days', () => {
    expect(painExpiry('2026-01-01T00:00:00.000Z')).toBe('2026-01-15T00:00:00.000Z');
    expect(isPainActive(flag(), new Date(2026, 0, 10))).toBe(true);
    expect(isPainActive(flag(), new Date(2026, 0, 20))).toBe(false);
    expect(isPainActive(flag({ severity: 'moderate' }), new Date(2026, 0, 20))).toBe(false);
  });

  it('keeps a severe flag active after expiry until it is explicitly cleared', () => {
    const severe = flag({ severity: 'severe' });
    expect(isPainActive(severe, new Date(2026, 0, 20))).toBe(true);
    expect(
      isPainActive({ ...severe, clearedAt: '2026-01-20T00:00:00.000Z' }, new Date(2026, 0, 21)),
    ).toBe(false);
    expect(
      isPainActive({ ...severe, revokedAt: '2026-01-05T00:00:00.000Z' }, new Date(2026, 0, 6)),
    ).toBe(false);
  });
});

describe('substitution ranking', () => {
  const source = exercise({ id: 'ex_barbell_bench_press', name: 'Barbell Bench Press' });
  const candidates = [
    exercise({ id: 'ex_incline_barbell_bench_press', name: 'Incline Barbell Bench Press' }),
    exercise({
      id: 'ex_dumbbell_bench_press',
      name: 'Dumbbell Bench Press',
      equipment: 'Dumbbell',
    }),
    exercise({ id: 'ex_cable_chest_fly', name: 'Cable Chest Fly', equipment: 'Cable' }),
    exercise({ id: 'ex_push_up', name: 'Push-Up', equipment: 'Bodyweight' }),
  ];

  it('ranks by muscle, then equipment, then movement pattern with reasons', () => {
    const ranked = rankSubstitutes({
      source,
      candidates,
      flags: [],
      equipmentTags: ['Barbell', 'Dumbbell', 'Cable', 'Bodyweight'],
      now: new Date(2026, 0, 10),
    });
    // Incline barbell press: same muscle + same equipment + same pattern = 6.
    expect(ranked[0].exercise.id).toBe('ex_incline_barbell_bench_press');
    expect(ranked[0].score).toBe(6);
    expect(ranked[0].reasons).toContain('Same primary muscle (Chest)');
    // Dumbbell bench and push-up both score 4 (muscle + pattern), tie-broken by name.
    expect(ranked[1].exercise.id).toBe('ex_dumbbell_bench_press');
    expect(ranked[2].exercise.id).toBe('ex_push_up');
    // Cable fly shares the muscle only, so it scores 3.
    expect(ranked[3].score).toBe(3);
  });

  it('never offers a flagged exercise and respects equipment', () => {
    const ranked = rankSubstitutes({
      source,
      candidates,
      flags: [flag({ exerciseId: 'ex_incline_barbell_bench_press' })],
      equipmentTags: ['Bodyweight'],
      now: new Date(2026, 0, 10),
    });
    expect(ranked.map((r) => r.exercise.id)).toEqual(['ex_push_up']);
  });
});

import { describe, expect, it } from 'vitest';
import { printSheetModel } from './printSheet';
import type { Workout } from './types';

const workout: Workout = {
  id: 'w1',
  userId: 'u1',
  name: 'Upper A',
  status: 'active',
  startedAt: '2026-01-10T10:00:00.000Z',
  endedAt: null,
  pausedAt: null,
  pausedMs: 0,
  notes: '',
  routineId: null,
  scheduleId: null,
  mode: 'standard',
  tags: [],
  createdAt: '2026-01-10T10:00:00.000Z',
  summary: null,
  exercises: [
    {
      id: 'e1',
      exerciseId: 'ex_barbell_bench_press',
      name: 'Barbell Bench Press',
      muscleGroup: 'Chest',
      notes: 'Pause on chest',
      sets: [
        {
          id: 's1',
          weight: 100,
          reps: 5,
          tempo: '3010',
          targetRpe: 8,
          completed: true,
          type: 'normal',
        },
        { id: 's2', weight: 100, reps: 5, tempo: '3010', completed: false, type: 'normal' },
      ],
    },
  ],
};

describe('print sheet model', () => {
  it('prints prescriptions with blank result columns and no interactive state', () => {
    const sheet = printSheetModel(workout, '2026-01-10');
    expect(sheet.interactiveState).toBe(false);
    expect(sheet.totalSets).toBe(2);
    expect(sheet.exercises[0].tempo).toBe('3010');
    expect(sheet.exercises[0].rows.map((r) => r.blankWeight)).toEqual([true, true]);
    expect(sheet.exercises[0].rows.map((r) => r.blankReps)).toEqual([true, true]);
    expect(sheet.exercises[0].rows[0].targetRpe).toBe('8');
    expect(JSON.stringify(sheet)).not.toContain('100');
    expect(JSON.stringify(sheet)).not.toContain('pausedAt');
  });
});

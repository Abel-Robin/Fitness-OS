import { beforeEach, describe, expect, it } from 'vitest';
import { __resetCacheForTests, db, write } from '../store';
import { seedExercises } from '../seed/exercises';
import {
  allExercises,
  customExercises,
  ensureExerciseLibrary,
  exerciseById,
  groupsAvailable,
  searchExercises,
} from './exercises';
import { createCustomExercise } from './customExercises';
import type { Exercise } from '../types';

describe('exercise library', () => {
  beforeEach(() => {
    localStorage.clear();
    __resetCacheForTests();
  });

  it('seeds the shared library once and is idempotent', () => {
    ensureExerciseLibrary();
    const rows = db().exercises;
    expect(rows.length).toBeGreaterThan(0);
    const count = rows.length;
    ensureExerciseLibrary();
    expect(db().exercises.length).toBe(count);
  });

  it('skips seeding when every seed row already exists', () => {
    const seeded = seedExercises().map((e) => ({ ...e, isCustom: true, ownerId: 'u1' }));
    write((d) => d.exercises.push(...seeded));
    ensureExerciseLibrary();
    expect(db().exercises.length).toBe(seeded.length);
  });

  it('filters custom exercises by owner and exposes single rows', () => {
    ensureExerciseLibrary();
    const mine = createCustomExercise('u1', {
      name: 'Zercher Squat',
      muscleGroup: 'Quadriceps',
      equipment: 'Barbell',
      difficulty: 'Advanced',
      instructions: ['Brace and lift.'],
    });
    createCustomExercise('u2', {
      name: 'Sled Push',
      muscleGroup: 'Full Body',
      equipment: 'Other',
      difficulty: 'Beginner',
      instructions: [],
    });

    expect(allExercises(null).some((e) => e.id === mine.id)).toBe(false);
    expect(allExercises('u1').some((e) => e.id === mine.id)).toBe(true);
    expect(allExercises('u1').some((e) => e.name === 'Sled Push')).toBe(false);

    expect(customExercises('u1').map((e) => e.name)).toEqual(['Zercher Squat']);
    expect(customExercises('u2').map((e) => e.name)).toEqual(['Sled Push']);

    expect(exerciseById(mine.id)?.name).toBe('Zercher Squat');
    expect(exerciseById('missing')).toBeUndefined();

    // Sorted alphabetically.
    const names = allExercises('u1').map((e) => e.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it('applies every search filter', () => {
    ensureExerciseLibrary();
    const all = allExercises(null);
    expect(all.length).toBeGreaterThan(0);

    expect(searchExercises(null, { query: '  bench  ' }).length).toBeGreaterThan(0);
    expect(searchExercises(null, { query: 'not-a-real-exercise' })).toHaveLength(0);

    const group = all[0].muscleGroup;
    const byGroup = searchExercises(null, { group });
    expect(byGroup.length).toBeGreaterThan(0);
    expect(byGroup.every((e) => e.muscleGroup === group)).toBe(true);
    expect(searchExercises(null, { group: 'All' }).length).toBe(all.length);

    const equipment = all[0].equipment;
    const byEquipment = searchExercises(null, { equipment });
    expect(byEquipment.every((e) => e.equipment === equipment)).toBe(true);
    expect(searchExercises(null, { equipment: 'All' }).length).toBe(all.length);

    const difficulty = all[0].difficulty;
    const byDifficulty = searchExercises(null, { difficulty });
    expect(byDifficulty.every((e) => e.difficulty === difficulty)).toBe(true);
    expect(searchExercises(null, { difficulty: 'All' }).length).toBe(all.length);

    // Secondary muscle matching.
    const withSecondary = all.find((e) => e.secondary.length > 0);
    expect(withSecondary).toBeDefined();
    const term = withSecondary!.secondary[0];
    expect(searchExercises(null, { query: term }).length).toBeGreaterThan(0);

    // Equipment and group name matching.
    expect(searchExercises(null, { query: 'barbell' }).length).toBeGreaterThan(0);
    expect(searchExercises(null, { query: group }).length).toBeGreaterThan(0);

    // customOnly hides library rows.
    createCustomExercise('u9', {
      name: 'Unique Test Lift',
      muscleGroup: 'Abs',
      equipment: 'Bands',
      difficulty: 'Intermediate',
      instructions: ['Hold.'],
    });
    const customOnly = searchExercises('u9', { customOnly: true });
    expect(customOnly.every((e) => e.isCustom)).toBe(true);
    expect(customOnly.some((e) => e.name === 'Unique Test Lift')).toBe(true);
    expect(searchExercises('u9', { customOnly: true, query: 'Unique Test' })).toHaveLength(1);
  });

  it('dedupes muscle groups', () => {
    const rows = [
      { muscleGroup: 'Chest' },
      { muscleGroup: 'Back' },
      { muscleGroup: 'Chest' },
    ] as Exercise[];
    expect(groupsAvailable(rows)).toEqual(['Back', 'Chest']);
  });
});

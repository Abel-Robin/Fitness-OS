import { beforeEach, describe, expect, it } from 'vitest';
import { __resetCacheForTests, db, replaceDatabase, write } from './store';
import { makeProfile, makeSettings } from '../test/factory';
import { createRoutine } from './data/routines';
import {
  completeWorkout,
  getWorkout,
  repeatWorkout,
  setWorkoutTags,
  startWorkout,
  substituteExercise,
  updateSet,
} from './data/workouts';
import { createProgram, scheduleProgram, syncProgramCompletion } from './data/programs';
import { addBodyweight, flagPain } from './data/insights';
import { accountDeletion } from './data/settings';
import { threeWayMerge } from './backend/merge';
import { exerciseById } from './data/exercises';
import { seedExercises } from './seed/exercises';

const USER = 'u1';

function setup() {
  const seed = seedExercises();
  replaceDatabase({
    profiles: [makeProfile(USER)],
    settings: [makeSettings(USER)],
    exercises: seed,
  });
  return seed;
}

beforeEach(() => {
  localStorage.clear();
  __resetCacheForTests();
});

describe('per-set prescriptions through the real data layer', () => {
  it('carries tempo and target RPE from a routine into the live session', () => {
    setup();
    const routine = createRoutine(USER, {
      name: 'Upper',
      description: '',
      color: '#a8f21c',
      exercises: [
        {
          exerciseId: 'ex_barbell_bench_press',
          name: 'Barbell Bench Press',
          muscleGroup: 'Chest',
          targetSets: 3,
          targetRepsMin: 5,
          targetRepsMax: 5,
          restSec: 120,
          notes: '',
          tempo: '3010',
          targetRpe: 8,
        },
      ],
    });
    const workout = startWorkout(USER, { routineId: routine.id });
    expect(workout.exercises[0].sets.every((s) => s.tempo === '3010')).toBe(true);
    expect(workout.exercises[0].sets.every((s) => s.targetRpe === 8)).toBe(true);
  });

  it('keeps a zero rest override and tempo through repeat, export and merge', () => {
    setup();
    const exercise = exerciseById('ex_back_squat')!;
    const live = startWorkout(USER, { exercises: [{ exercise, sets: 2, reps: 5 }] });
    write((d) => {
      const w = d.workouts.find((x) => x.id === live.id)!;
      w.exercises[0].sets[0] = {
        ...w.exercises[0].sets[0],
        weight: 100,
        reps: 5,
        completed: true,
        tempo: '2010',
        targetRpe: 7.5,
        restSec: 0,
      };
      return null;
    });
    updateSet(live.id, 'missing', 'missing', {}); // unknown ids are a safe no-op
    completeWorkout(live.id);
    const repeated = repeatWorkout(USER, live.id);
    // `repeatWorkout` returns the existing active session if one is open.
    const copy = getWorkout(repeated.id)!;
    expect(copy.exercises[0].sets[0].tempo).toBe('2010');
    expect(copy.exercises[0].sets[0].targetRpe).toBe(7.5);
    expect(copy.exercises[0].sets[0].restSec).toBe(0);

    // Export = the bare document; import replaces it losslessly.
    const exported = JSON.parse(JSON.stringify(db()));
    replaceDatabase(exported);
    const restored = db().workouts.find((w) => w.id === copy.id)!;
    expect(restored.exercises[0].sets[0].tempo).toBe('2010');
    expect(restored.exercises[0].sets[0].restSec).toBe(0);

    // Merge keeps the prescription from whichever side wins.
    const left = {
      workouts: [{ ...restored, updatedAt: '2026-01-02T00:00:00.000Z' }],
    };
    const right = {
      workouts: [{ ...restored, updatedAt: '2026-01-01T00:00:00.000Z' }],
    };
    const merged = threeWayMerge(null, left as never, right as never);
    expect((merged as typeof left).workouts[0].exercises[0].sets[0].tempo).toBe('2010');
  });
});

describe('history tags', () => {
  it('merge as a set union per session', () => {
    const base = {
      id: 'w1',
      userId: USER,
      name: 'Push',
      status: 'completed' as const,
      startedAt: '2026-01-01T10:00:00.000Z',
      endedAt: '2026-01-01T11:00:00.000Z',
      pausedAt: null,
      pausedMs: 0,
      notes: '',
      routineId: null,
      scheduleId: null,
      exercises: [],
      summary: null,
      createdAt: '2026-01-01T10:00:00.000Z',
    };
    const merged = threeWayMerge(
      null,
      { workouts: [{ ...base, tags: ['push'] }] } as never,
      { workouts: [{ ...base, tags: ['heavy', 'push'] }] } as never,
    ) as { workouts: { tags: string[] }[] };
    expect(merged.workouts[0].tags).toEqual(['heavy', 'push']);
  });

  it('normalises and persists tags on a session', () => {
    setup();
    const workout = startWorkout(USER);
    setWorkoutTags(workout.id, ' Push, heavy , PUSH ');
    expect(db().workouts.find((w) => w.id === workout.id)?.tags).toEqual(['Push', 'heavy']);
  });
});

describe('injury substitution', () => {
  it('keeps logged sets and attributes PRs to the performed exercise', () => {
    setup();
    const bench = exerciseById('ex_barbell_bench_press')!;
    const workout = startWorkout(USER, { exercises: [{ exercise: bench, sets: 1, reps: 5 }] });
    write((d) => {
      const w = d.workouts.find((x) => x.id === workout.id)!;
      w.exercises[0].sets[0] = { ...w.exercises[0].sets[0], weight: 100, reps: 5, completed: true };
      return null;
    });
    const replacement = exerciseById('ex_dumbbell_bench_press')!;
    substituteExercise(workout.id, workout.exercises[0].id, replacement);
    const updated = getWorkout(workout.id)!;
    expect(updated.exercises[0].exerciseId).toBe('ex_dumbbell_bench_press');
    expect(updated.exercises[0].substitutedFor).toBe('ex_barbell_bench_press');
    expect(updated.exercises[0].sets[0].weight).toBe(100);
    const result = completeWorkout(workout.id);
    expect(result.prs.every((p) => p.exerciseId === 'ex_dumbbell_bench_press')).toBe(true);
  });
});

describe('program blocks', () => {
  it('awards completion XP once per block instance', () => {
    setup();
    const routine = createRoutine(USER, {
      name: 'Full body',
      description: '',
      color: '#a8f21c',
      exercises: [
        {
          exerciseId: 'ex_back_squat',
          name: 'Back Squat',
          muscleGroup: 'Quadriceps',
          targetSets: 5,
          targetRepsMin: 5,
          targetRepsMax: 5,
          restSec: 180,
          notes: '',
        },
      ],
    });
    const program = createProgram(USER, {
      name: 'Block',
      weeks: 4,
      routineId: routine.id,
      progression: { kind: 'linear_percent', percent: 5 },
      deloadWeek: 4,
      startDate: '2026-01-05',
    });
    const scheduled = scheduleProgram(program, [0, 2, 4]);
    expect(scheduled).toHaveLength(12);
    expect(scheduled[0].programWeek).toBe(1);
    // Week 4 starts 26 Jan; the third weekly slot is 30 Jan.
    expect(scheduled[11].date).toBe('2026-01-30');
    // Nothing is awarded while any scheduled session is still outstanding.
    write((d) => {
      d.schedule.forEach((s, i) => {
        if (s.programId === program.id) s.status = i === 0 ? 'scheduled' : 'completed';
      });
      return null;
    });
    expect(syncProgramCompletion(USER, program.id)).toBe(0);
    expect(db().xp.filter((t) => t.refId === `program:${program.id}`)).toHaveLength(0);
    write((d) => {
      d.schedule.forEach((s) => {
        if (s.programId === program.id) s.status = 'completed';
      });
      return null;
    });
    expect(syncProgramCompletion(USER, program.id)).toBe(300);
    expect(syncProgramCompletion(USER, program.id)).toBe(0);
    const xp = db().xp.filter((t) => t.refId === `program:${program.id}`);
    expect(xp).toHaveLength(1);
    expect(xp[0].amount).toBe(300);
  });
});

describe('new collections', () => {
  it('are merged and purged with the account', () => {
    setup();
    flagPain(USER, 'ex_back_squat', 'severe');
    addBodyweight(USER, 80, '2026-01-10');
    const merged = threeWayMerge(
      null,
      {
        painFlags: db().painFlags,
        bodyweights: db().bodyweights,
        equipmentProfiles: db().equipmentProfiles,
      } as never,
      {
        painFlags: [],
        bodyweights: [],
        equipmentProfiles: [],
      } as never,
    ) as { painFlags: unknown[]; bodyweights: unknown[]; equipmentProfiles: unknown[] };
    expect(merged.painFlags).toHaveLength(1);
    expect(merged.bodyweights).toHaveLength(1);
    expect(merged.equipmentProfiles).toHaveLength(3);

    accountDeletion(USER, true);
    expect(db().painFlags).toHaveLength(0);
    expect(db().bodyweights).toHaveLength(0);
    expect(db().profiles).toHaveLength(0);
    // Shared presets survive; user-owned custom profiles would not.
    expect(db().equipmentProfiles).toHaveLength(3);
  });
});

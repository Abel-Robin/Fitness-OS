import { beforeEach, describe, expect, it } from 'vitest';
import { __resetCacheForTests, db, write } from '../store';
import { seedUsers } from '../../test/factory';
import { ensureExerciseLibrary, allExercises } from './exercises';
import { toDateKey } from '../utils';
import {
  activeWorkout,
  addExercise,
  addSet,
  allPRs,
  bestPr,
  completeWorkout,
  discardWorkout,
  elapsedSeconds,
  getWorkout,
  historyFor,
  moveExercise,
  pauseWorkout,
  prsForExercise,
  removeExercise,
  removeSet,
  repeatWorkout,
  resumeWorkout,
  setExerciseNotes,
  startWorkout,
  toggleSetComplete,
  updateSet,
  updateWorkoutName,
  updateWorkoutNotes,
  volumeTrendLabel,
  workoutSearch,
} from './workouts';
import type { Workout } from '../types';

const USER = 'u1';

function seed() {
  seedUsers([USER]);
  ensureExerciseLibrary();
}

/** Start a workout with two exercises and return the ids we need. */
function startTwo() {
  seed();
  const pool = allExercises(USER);
  const w = startWorkout(USER, { name: 'Session' });
  addExercise(w.id, pool[0], 2, 8);
  addExercise(w.id, pool[1], 1, 10);
  const live = activeWorkout(USER)!;
  return { id: w.id, first: live.exercises[0], second: live.exercises[1] };
}

describe('workouts', () => {
  beforeEach(() => {
    localStorage.clear();
    __resetCacheForTests();
  });

  it('reuses an active workout and resolves routine/exercise inputs', () => {
    seed();
    const pool = allExercises(USER);
    const routine = {
      id: 'rt_1',
      userId: USER,
      name: 'Routine Day',
      description: '',
      color: '#fff',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      exercises: [
        {
          id: 'rte_1',
          exerciseId: pool[0].id,
          name: pool[0].name,
          muscleGroup: pool[0].muscleGroup,
          targetSets: 4,
          targetRepsMin: 6,
          targetRepsMax: 10,
          restSec: 90,
          notes: '',
        },
      ],
    };
    write((d) => d.routines.push(routine));

    const fromRoutine = startWorkout(USER, { routineId: 'rt_1' });
    expect(fromRoutine.name).toBe('Routine Day');
    expect(fromRoutine.exercises).toHaveLength(1);
    expect(fromRoutine.exercises[0].sets).toHaveLength(4);
    expect(fromRoutine.exercises[0].sets[0].type).toBe('warmup');
    expect(fromRoutine.exercises[0].sets[1].type).toBe('normal');

    // An active workout always wins.
    expect(startWorkout(USER, { name: 'Other' }).id).toBe(fromRoutine.id);

    discardWorkout(fromRoutine.id);
    const freestyle = startWorkout(USER, { routineId: 'missing_routine' });
    expect(freestyle.name).toBe('Freestyle Session');
    expect(freestyle.exercises).toHaveLength(0);

    discardWorkout(freestyle.id);
    const explicit = startWorkout(USER, {
      exercises: [{ exercise: pool[2], sets: 0, reps: 0 }],
      scheduleId: 'sch_1',
    });
    expect(explicit.exercises[0].sets).toHaveLength(1);
    expect(explicit.scheduleId).toBe('sch_1');
    expect(getWorkout(explicit.id)?.id).toBe(explicit.id);
    expect(getWorkout('nope')).toBeUndefined();
  });

  it('edits exercise order, sets and notes', () => {
    const { id, first, second } = startTwo();

    moveExercise(id, second.id, -1);
    expect(getWorkout(id)!.exercises[0].id).toBe(second.id);
    moveExercise(id, second.id, 1);
    expect(getWorkout(id)!.exercises[1].id).toBe(second.id);
    moveExercise(id, 'missing', 1);
    moveExercise(id, second.id, 1); // past the end
    expect(getWorkout(id)!.exercises[1].id).toBe(second.id);

    addSet(id, first.id);
    expect(getWorkout(id)!.exercises[0].sets).toHaveLength(3);
    addSet(id, first.id, false);
    const sets = getWorkout(id)!.exercises[0].sets;
    expect(sets[sets.length - 1].weight).toBe(0);
    expect(sets[sets.length - 1].reps).toBe(10);
    addSet(id, first.id, true);
    addSet(id, 'missing_exercise');

    const workout = getWorkout(id)!;
    const ex = workout.exercises[0];
    const target = ex.sets[0];
    updateSet(id, first.id, target.id, { weight: 80, reps: 8, completed: true });
    const updated = getWorkout(id)!.exercises[0].sets[0];
    expect(updated).toMatchObject({ weight: 80, reps: 8, completed: true });

    // Toggling a warmup keeps the first working set marked normal.
    updateSet(id, first.id, target.id, { type: 'warmup', completed: false });
    toggleSetComplete(id, first.id, target.id);
    expect(getWorkout(id)!.exercises[0].sets[0].completed).toBe(true);
    expect(getWorkout(id)!.exercises[0].sets[0].type).toBe('warmup');
    toggleSetComplete(id, first.id, target.id);
    expect(getWorkout(id)!.exercises[0].sets[0].completed).toBe(false);
    toggleSetComplete(id, first.id, 'missing_set');
    toggleSetComplete(id, 'missing_exercise', target.id);

    // A single set can never be removed.
    const loneExercise = getWorkout(id)!.exercises[1];
    removeSet(id, loneExercise.id, loneExercise.sets[0].id);
    expect(getWorkout(id)!.exercises[1].sets).toHaveLength(1);

    const removable = getWorkout(id)!.exercises[0].sets[1];
    removeSet(id, first.id, removable.id);
    expect(getWorkout(id)!.exercises[0].sets).toHaveLength(4);
    removeSet(id, 'missing_exercise', 'missing_set');

    setExerciseNotes(id, first.id, 'slow eccentric');
    expect(getWorkout(id)!.exercises[0].notes).toBe('slow eccentric');
    setExerciseNotes(id, 'missing_exercise', 'nope');

    updateWorkoutName(id, 'Renamed');
    expect(getWorkout(id)!.name).toBe('Renamed');
    updateWorkoutNotes(id, 'felt strong');
    expect(getWorkout(id)!.notes).toBe('felt strong');

    removeExercise(id, first.id);
    expect(getWorkout(id)!.exercises).toHaveLength(1);
    removeExercise(id, 'missing_exercise');

    // Completed workouts reject new exercises.
    const { id: finished } = startTwo();
    discardWorkout(finished);
    const w = startWorkout(USER, { name: 'Done' });
    const pool = allExercises(USER);
    addExercise(w.id, pool[0], 1, 5);
    const live = activeWorkout(USER)!;
    const s = live.exercises[0].sets[0];
    updateSet(w.id, live.exercises[0].id, s.id, { weight: 60, reps: 5, completed: true });
    completeWorkout(w.id);
    const before = getWorkout(w.id)!.exercises.length;
    addExercise(w.id, pool[1], 1, 5);
    expect(getWorkout(w.id)!.exercises.length).toBe(before);
  });

  it('pauses, resumes, discards and measures elapsed time', () => {
    const { id } = startTwo();
    pauseWorkout(id);
    expect(getWorkout(id)!.status).toBe('paused');
    expect(getWorkout(id)!.pausedAt).not.toBeNull();
    pauseWorkout(id); // only active workouts pause
    expect(getWorkout(id)!.status).toBe('paused');

    resumeWorkout(id);
    expect(getWorkout(id)!.status).toBe('active');
    expect(getWorkout(id)!.pausedAt).toBeNull();
    resumeWorkout(id); // only paused workouts resume

    const current = getWorkout(id)!;
    const pausedMs = current.pausedMs;
    expect(Number.isFinite(pausedMs)).toBe(true);

    const base: Workout = {
      ...current,
      startedAt: new Date(2026, 0, 1, 10, 0, 0).toISOString(),
      endedAt: new Date(2026, 0, 1, 10, 5, 0).toISOString(),
      pausedAt: null,
      pausedMs: 30000,
    };
    expect(elapsedSeconds(base)).toBe(270);
    expect(
      elapsedSeconds({
        ...base,
        endedAt: null,
        pausedAt: new Date(Date.now() - 5000).toISOString(),
      }),
    ).toBeGreaterThanOrEqual(0);

    discardWorkout(id);
    expect(getWorkout(id)).toBeUndefined();
  });

  it('completes a workout once and records PRs, summary and feed post', () => {
    const { id } = startTwo();
    const workout = getWorkout(id)!;
    const ex = workout.exercises[0];
    updateSet(id, ex.id, ex.sets[0].id, { weight: 100, reps: 5, completed: true });
    updateSet(id, ex.id, ex.sets[1].id, { weight: 90, reps: 8, completed: true });

    const result = completeWorkout(id);
    expect(result.alreadyCompleted).toBe(false);
    expect(result.summary.volume).toBe(1220);
    expect(result.summary.sets).toBe(2);
    expect(result.summary.prCount).toBeGreaterThan(0);
    expect(result.summary.xpEarned).toBeGreaterThan(0);
    expect(result.workout.status).toBe('completed');
    expect(result.prs.length).toBeGreaterThan(0);
    expect(db().posts.some((p) => p.workoutId === id)).toBe(true);
    expect(db().profiles.find((p) => p.id === USER)!.totalWorkouts).toBe(1);

    const again = completeWorkout(id);
    expect(again.alreadyCompleted).toBe(true);
    expect(again.achievements).toHaveLength(0);
    expect(db().profiles.find((p) => p.id === USER)!.totalWorkouts).toBe(1);

    expect(() => completeWorkout('missing_workout')).toThrow('Workout not found');
  });

  it('links a scheduled session on completion and skips posting when sharing is off', () => {
    seed();
    write((d) => {
      d.settings.find((s) => s.userId === USER)!.privacy.shareWorkoutsByDefault = false;
    });
    const date = toDateKey();
    write((d) => {
      d.schedule.push({
        id: 'sch_due',
        userId: USER,
        routineId: null,
        name: 'Due',
        date,
        status: 'scheduled',
        workoutId: null,
        createdAt: new Date().toISOString(),
      });
    });

    const w = startWorkout(USER, { name: 'Auto', scheduleId: 'sch_due' });
    const pool = allExercises(USER);
    addExercise(w.id, pool[0], 1, 5);
    const live = activeWorkout(USER)!;
    updateSet(w.id, live.exercises[0].id, live.exercises[0].sets[0].id, {
      weight: 50,
      reps: 5,
      completed: true,
    });
    completeWorkout(w.id);
    const row = db().schedule.find((s) => s.id === 'sch_due')!;
    expect(row.status).toBe('completed');
    expect(row.workoutId).toBe(w.id);
    expect(db().posts.some((p) => p.workoutId === w.id)).toBe(false);

    // A matching due row is picked up when no scheduleId is supplied.
    discardWorkout(w.id);
    write((d) => {
      d.schedule.push({
        id: 'sch_auto',
        userId: USER,
        routineId: null,
        name: 'Auto',
        date,
        status: 'scheduled',
        workoutId: null,
        createdAt: new Date().toISOString(),
      });
    });
    const second = startWorkout(USER, { name: 'Second' });
    const live2 = activeWorkout(USER)!;
    void live2;
    completeWorkout(second.id);
    expect(db().schedule.find((s) => s.id === 'sch_auto')!.workoutId).toBe(second.id);
  });

  it('repeats workouts and searches history', () => {
    const { id } = startTwo();
    const w = getWorkout(id)!;
    const ex = w.exercises[0];
    updateSet(id, ex.id, ex.sets[0].id, { weight: 70, reps: 6, completed: true });
    completeWorkout(id);

    const repeated = repeatWorkout(USER, id);
    expect(repeated.name).toBe('Session (repeat)');
    expect(repeated.status).toBe('active');
    expect(repeated.exercises[0].sets.every((s) => !s.completed)).toBe(true);
    expect(repeatWorkout(USER, id).id).toBe(repeated.id); // active workout wins
    expect(() => repeatWorkout(USER, 'missing')).toThrow('Workout not found');
    discardWorkout(repeated.id);

    expect(historyFor(USER).map((h) => h.id)).toEqual([id]);
    expect(workoutSearch(USER, { query: 'session' }).map((h) => h.id)).toEqual([id]);
    expect(workoutSearch(USER, { query: ex.name.toLowerCase() }).map((h) => h.id)).toEqual([id]);
    expect(workoutSearch(USER, { query: 'nothing-matches' })).toHaveLength(0);
    expect(workoutSearch(USER, { from: toDateKey() }).map((h) => h.id)).toEqual([id]);
    expect(workoutSearch(USER, { to: '1999-01-01' })).toHaveLength(0);
    expect(workoutSearch(USER, { routineId: w.routineId ?? '__none__' })).toHaveLength(0);

    expect(prsForExercise(USER, ex.exerciseId).length).toBeGreaterThan(0);
    expect(bestPr(USER, ex.exerciseId, 'weight')?.type).toBe('weight');
    expect(bestPr(USER, ex.exerciseId, 'reps')).toBeDefined();
    expect(allPRs(USER).length).toBeGreaterThan(0);
    expect(prsForExercise(USER, 'missing')).toHaveLength(0);
  });

  it('labels the volume trend', () => {
    expect(volumeTrendLabel(USER)).toBeNull();

    const base: Workout = {
      id: 'w_a',
      userId: USER,
      name: 'Session',
      status: 'completed',
      startedAt: '2026-01-01T10:00:00.000Z',
      endedAt: '2026-01-01T11:00:00.000Z',
      pausedAt: null,
      pausedMs: 0,
      notes: '',
      routineId: null,
      scheduleId: null,
      exercises: [
        {
          id: 'we_1',
          exerciseId: 'ex_1',
          name: 'Bench',
          muscleGroup: 'Chest',
          notes: '',
          sets: [{ id: 's1', weight: 100, reps: 5, completed: true, type: 'normal' }],
        },
      ],
      summary: null,
      createdAt: '2026-01-01T10:00:00.000Z',
    };
    // A previous session with no volume yields no comparison.
    const emptySession = (id: string, when: string): Workout => ({
      ...base,
      id,
      startedAt: when,
      endedAt: when,
      exercises: [
        {
          ...base.exercises[0],
          sets: [{ id: 's0', weight: 0, reps: 5, completed: false, type: 'normal' }],
        },
      ],
    });
    write((d) => d.workouts.push(emptySession('w_zero', '2026-01-01T10:00:00.000Z')));
    expect(volumeTrendLabel(USER)).toBeNull(); // fewer than two sessions

    // The previous session had zero volume: no percentage can be computed.
    write((d) => d.workouts.push(base));
    expect(volumeTrendLabel(USER)).toBeNull();

    // base (500) then bigger (600) → +20%.
    const bigger: Workout = {
      ...base,
      id: 'w_b',
      startedAt: '2026-01-03T10:00:00.000Z',
      endedAt: '2026-01-03T11:00:00.000Z',
      exercises: [
        {
          ...base.exercises[0],
          sets: [{ id: 's3', weight: 120, reps: 5, completed: true, type: 'normal' }],
        },
      ],
    };
    write((d) => d.workouts.push(bigger));
    expect(volumeTrendLabel(USER)).toBe('+20% vs last session');

    // A lighter session reads negatively.
    write((d) =>
      d.workouts.push({
        ...base,
        id: 'w_c',
        startedAt: '2026-01-04T10:00:00.000Z',
        endedAt: '2026-01-04T11:00:00.000Z',
        exercises: [
          {
            ...base.exercises[0],
            sets: [{ id: 's4', weight: 20, reps: 5, completed: true, type: 'normal' }],
          },
        ],
      }),
    );
    expect(volumeTrendLabel(USER)).toBe('-83% vs last session');
    expect(volumeTrendLabel('nobody')).toBeNull();
  });
});

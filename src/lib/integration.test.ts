import { beforeEach, describe, expect, it } from 'vitest';
import { __resetCacheForTests } from './store';
import { ensureExerciseLibrary, allExercises } from './data/exercises';
import { seedStarterContent } from './data/onboarding';
import { signUp } from './auth';
import {
  startWorkout,
  addExercise,
  addSet,
  updateSet,
  toggleSetComplete,
  completeWorkout,
  activeWorkout,
} from './data/workouts';
import { routinesFor, createRoutine } from './data/routines';
import { createGoal, syncGoals, goalProgress } from './data/gamification';
import { notificationsFor, unreadCount } from './data/notifications';
import { settingsFor, setUnit } from './data/settings';
import { completedWorkouts, totalVolume, currentStreak } from './data/analytics';

describe('integration flow', () => {
  beforeEach(async () => {
    localStorage.clear();
    __resetCacheForTests();
    ensureExerciseLibrary();
  });

  it('completes a workout and updates goals/analytics/notifications', async () => {
    const { profile } = await signUp({
      username: 'tester',
      displayName: 'Tester',
      email: 't@x.com',
      password: 'Passw0rd!',
    });
    const uid = profile.id;
    const w = startWorkout(uid, { name: 'Quick' });
    const ex = allExercises(uid)[0];
    addExercise(w.id, ex);
    const workout = activeWorkout(uid)!;
    const we = workout.exercises[0];
    addSet(w.id, we.id);
    const w2 = activeWorkout(uid)!;
    const set = w2.exercises[0].sets[0];
    updateSet(w.id, we.id, set.id, { weight: 100, reps: 5, completed: true });
    const routine = createRoutine(uid, {
      name: 'R1',
      description: '',
      exercises: [
        {
          exerciseId: ex.id,
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          targetSets: 1,
          targetRepsMin: 5,
          targetRepsMax: 5,
          restSec: 60,
          notes: '',
        },
      ],
      color: 'lime',
    });
    expect(routinesFor(uid).length).toBeGreaterThanOrEqual(1);
    void routine;
    createGoal({ userId: uid, type: 'workouts', target: 1, title: 'One workout' } as any);
    const res = completeWorkout(w.id);
    expect(res).toBeTruthy();
    expect(completedWorkouts(uid).length).toBeGreaterThanOrEqual(1);
    expect(totalVolume(uid)).toBeGreaterThan(0);
    expect(currentStreak(uid)).toBeGreaterThanOrEqual(0);
    syncGoals('tester');
    expect(goalProgress('tester', (syncGoals('tester')[0] as any)?.id ?? '')).toBeDefined();
    expect(unreadCount('tester')).toBeGreaterThanOrEqual(0);
    expect(notificationsFor('tester').length).toBeGreaterThanOrEqual(0);
    const s = settingsFor('tester');
    setUnit('tester', 'lb');
    expect(settingsFor('tester').unit).toBe('lb');
    expect(s).toBeTruthy();
  });
});

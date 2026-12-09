import type { Goal, Routine, UserSettings } from '../types';
import { write } from '../store';
import { nowISO, toDateKey, uid } from '../utils';

/** Create settings, a starter split and a first goal for a brand new account. */
export function seedStarterContent(userId: string) {
  const stamp = nowISO();
  const mk = (
    name: string,
    description: string,
    color: string,
    rows: [
      exerciseId: string,
      name: string,
      group: Routine['exercises'][number]['muscleGroup'],
      sets: number,
      lo: number,
      hi: number,
      rest: number,
    ][],
  ): Routine => ({
    id: uid('rt'),
    userId,
    name,
    description,
    color,
    exercises: rows.map(([exerciseId, n, group, targetSets, lo, hi, rest]) => ({
      id: uid('rte'),
      exerciseId,
      name: n,
      muscleGroup: group,
      targetSets,
      targetRepsMin: lo,
      targetRepsMax: hi,
      restSec: rest,
      notes: '',
    })),
    createdAt: stamp,
    updatedAt: stamp,
  });

  const push = mk('Push A', 'Chest, shoulders and triceps strength.', '#a8f21c', [
    ['ex_barbell_bench_press', 'Barbell Bench Press', 'Chest', 4, 6, 8, 150],
    ['ex_incline_dumbbell_press', 'Incline Dumbbell Press', 'Chest', 3, 8, 12, 120],
    ['ex_seated_dumbbell_press', 'Seated Dumbbell Press', 'Shoulders', 3, 8, 12, 120],
    ['ex_lateral_raise', 'Lateral Raise', 'Shoulders', 3, 12, 15, 60],
    ['ex_cable_triceps_pushdown', 'Cable Triceps Pushdown', 'Triceps', 3, 10, 15, 60],
  ]);
  const pull = mk('Pull A', 'Back and biceps volume.', '#8b7bff', [
    ['ex_conventional_deadlift', 'Conventional Deadlift', 'Back', 3, 4, 6, 180],
    ['ex_lat_pulldown', 'Lat Pulldown', 'Back', 3, 8, 12, 90],
    ['ex_seated_cable_row', 'Seated Cable Row', 'Back', 3, 10, 12, 90],
    ['ex_face_pull', 'Face Pull', 'Shoulders', 3, 15, 20, 60],
    ['ex_barbell_curl', 'Barbell Curl', 'Biceps', 3, 8, 12, 60],
  ]);
  const legs = mk('Legs A', 'Squat pattern plus posterior chain.', '#ff5c39', [
    ['ex_back_squat', 'Back Squat', 'Quadriceps', 4, 5, 8, 180],
    ['ex_romanian_deadlift', 'Romanian Deadlift', 'Hamstrings', 3, 8, 10, 120],
    ['ex_leg_press', 'Leg Press', 'Quadriceps', 3, 10, 15, 120],
    ['ex_lying_leg_curl', 'Lying Leg Curl', 'Hamstrings', 3, 12, 15, 60],
    ['ex_standing_calf_raise', 'Standing Calf Raise', 'Calves', 4, 12, 20, 45],
  ]);

  const goal: Goal = {
    id: uid('goal'),
    userId,
    type: 'workouts',
    title: 'Train 3 times this week',
    target: 3,
    unit: 'workouts',
    period: 'week',
    startDate: toDateKey(),
    endDate: null,
    progress: 0,
    status: 'active',
    createdAt: stamp,
    completedAt: null,
  };

  const settings: UserSettings = {
    userId,
    unit: 'kg',
    theme: 'dark',
    defaultRestSec: 90,
    autoRestTimer: true,
    showRpe: false,
    rpeEnabled: false,
    weekStart: 'monday',
    timeFormat: '24',
    dateFormat: 'iso',
    equipmentProfileId: 'eqp_commercial',
    cues: { sound: true, haptics: true },
    digest: { enabled: false, muted: [] },
    wakeLock: false,
    restNotification: false,
    notifications: {
      workoutReminders: true,
      prAlerts: true,
      friendActivity: true,
      likesAndComments: true,
    },
    privacy: { defaultPostVisibility: 'public', shareWorkoutsByDefault: true },
    updatedAt: stamp,
  };

  write((d) => {
    if (!d.routines.some((r) => r.userId === userId)) d.routines.push(push, pull, legs);
    if (!d.goals.some((g) => g.userId === userId)) d.goals.push(goal);
    if (!d.settings.some((s) => s.userId === userId)) d.settings.push(settings);
  });
}

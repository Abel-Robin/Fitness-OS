import type { MuscleGroup, WeekStart, Workout, WorkoutExercise } from '../types';
import { db } from '../store';
import { toDateKey } from '../utils';
import { addCalendarDays, startOfWeekFor } from '../week';
import { settingsFor } from './settings';

export function completedWorkouts(userId: string): Workout[] {
  return db()
    .workouts.filter((w) => w.userId === userId && w.status === 'completed')
    .sort((a, b) => (a.endedAt ?? a.startedAt).localeCompare(b.endedAt ?? b.startedAt));
}

export function workoutVolume(w: Workout): number {
  return w.exercises.reduce(
    (total, ex) =>
      total + ex.sets.reduce((s, set) => s + (set.completed ? set.weight * set.reps : 0), 0),
    0,
  );
}

export function completedSets(w: Workout): number {
  return w.exercises.reduce((n, ex) => n + ex.sets.filter((s) => s.completed).length, 0);
}

export function completedReps(w: Workout): number {
  return w.exercises.reduce(
    (n, ex) => n + ex.sets.filter((s) => s.completed).reduce((a, s) => a + s.reps, 0),
    0,
  );
}

export function workoutDurationSec(w: Workout): number {
  if (!w.endedAt) return 0;
  const total = new Date(w.endedAt).getTime() - new Date(w.startedAt).getTime();
  return Math.max(0, Math.round(total / 1000 - w.pausedMs / 1000));
}

export interface RangeStats {
  workouts: number;
  volume: number;
  sets: number;
  reps: number;
  durationSec: number;
}

export function statsForRange(userId: string, from: Date, to: Date): RangeStats {
  const fromMs = from.getTime();
  const toMs = to.getTime();
  const rows = completedWorkouts(userId).filter((w) => {
    const t = new Date(w.endedAt ?? w.startedAt).getTime();
    return t >= fromMs && t <= toMs;
  });
  return {
    workouts: rows.length,
    volume: rows.reduce((a, w) => a + workoutVolume(w), 0),
    sets: rows.reduce((a, w) => a + completedSets(w), 0),
    reps: rows.reduce((a, w) => a + completedReps(w), 0),
    durationSec: rows.reduce((a, w) => a + workoutDurationSec(w), 0),
  };
}

/** Week boundaries from the shared helper, using the configured week start. */
export function weekBounds(offsetWeeks = 0, weekStart: WeekStart = 'monday', now = new Date()) {
  const start = addCalendarDays(startOfWeekFor(now, weekStart), offsetWeeks * 7);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

export function weekStartForUser(userId: string): WeekStart {
  return settingsFor(userId).weekStart;
}

export function weeklyStats(userId: string, offsetWeeks = 0) {
  const weekStart = weekStartForUser(userId);
  const { start, end } = weekBounds(offsetWeeks, weekStart);
  const current = statsForRange(userId, start, end);
  const prev = statsForRange(
    userId,
    weekBounds(offsetWeeks - 1, weekStart).start,
    weekBounds(offsetWeeks - 1, weekStart).end,
  );
  return { ...current, start, end, previous: prev };
}

/** Consecutive weeks with at least one session, from the configured week start. */
export function weeklyStreak(userId: string, weekStart: WeekStart): number {
  const trained = new Set(
    completedWorkouts(userId).map((w) =>
      toDateKey(startOfWeekFor(new Date(w.endedAt ?? w.startedAt), weekStart)),
    ),
  );
  let streak = 0;
  let cursor = startOfWeekFor(new Date(), weekStart);
  if (!trained.has(toDateKey(cursor))) cursor = addCalendarDays(cursor, -7);
  while (trained.has(toDateKey(cursor))) {
    streak++;
    cursor = addCalendarDays(cursor, -7);
  }
  return streak;
}

export interface VolumePoint {
  label: string;
  volume: number;
  workouts: number;
  sets: number;
}

export function weeklyVolumeSeries(userId: string, weeks = 8): VolumePoint[] {
  const weekStart = weekStartForUser(userId);
  const out: VolumePoint[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const { start, end } = weekBounds(-i, weekStart);
    const s = statsForRange(userId, start, end);
    out.push({
      label: start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      volume: Math.round(s.volume),
      workouts: s.workouts,
      sets: s.sets,
    });
  }
  return out;
}

export function monthlySeries(userId: string, months = 6) {
  const out: {
    label: string;
    volume: number;
    workouts: number;
    sets: number;
    durationMin: number;
  }[] = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
    const s = statsForRange(userId, start, end);
    out.push({
      label: start.toLocaleDateString('en-US', { month: 'short' }),
      volume: Math.round(s.volume),
      workouts: s.workouts,
      sets: s.sets,
      durationMin: Math.round(s.durationSec / 60),
    });
  }
  return out;
}

export function weekdayFrequency(userId: string): { day: string; workouts: number }[] {
  const weekStart = weekStartForUser(userId);
  const start = weekStart === 'sunday' ? 0 : 1;
  const base = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const counts = new Array(7).fill(0);
  completedWorkouts(userId).forEach((w) => {
    const d = new Date(w.endedAt ?? w.startedAt);
    counts[(d.getDay() - start + 7) % 7]++;
  });
  return Array.from({ length: 7 }, (_, i) => ({
    day: base[(start + i) % 7],
    workouts: counts[i],
  }));
}

export function muscleDistribution(userId: string): { group: MuscleGroup; sets: number }[] {
  const map = new Map<string, number>();
  completedWorkouts(userId).forEach((w) => {
    w.exercises.forEach((ex) => {
      const n = ex.sets.filter((s) => s.completed).length;
      if (!n) return;
      map.set(ex.muscleGroup, (map.get(ex.muscleGroup) ?? 0) + n);
    });
  });
  return [...map.entries()]
    .map(([group, sets]) => ({ group: group as MuscleGroup, sets }))
    .sort((a, b) => b.sets - a.sets);
}

export function topExercises(userId: string, limit = 6) {
  const map = new Map<string, { name: string; sets: number; volume: number }>();
  completedWorkouts(userId).forEach((w) => {
    w.exercises.forEach((ex) => {
      const sets = ex.sets.filter((s) => s.completed);
      if (!sets.length) return;
      const entry = map.get(ex.exerciseId) ?? { name: ex.name, sets: 0, volume: 0 };
      entry.sets += sets.length;
      entry.volume += sets.reduce((a, s) => a + s.weight * s.reps, 0);
      map.set(ex.exerciseId, entry);
    });
  });
  return [...map.values()].sort((a, b) => b.volume - a.volume).slice(0, limit);
}

export interface ExercisePoint {
  date: string;
  topWeight: number;
  volume: number;
  best1rm: number;
}

export function exerciseProgression(userId: string, exerciseId: string): ExercisePoint[] {
  const points: ExercisePoint[] = [];
  completedWorkouts(userId).forEach((w) => {
    const ex = w.exercises.find((e) => e.exerciseId === exerciseId);
    if (!ex) return;
    const sets = ex.sets.filter((s) => s.completed && s.weight > 0);
    if (!sets.length) return;
    const topWeight = Math.max(...sets.map((s) => s.weight));
    const volume = sets.reduce((a, s) => a + s.weight * s.reps, 0);
    const best1rm = Math.max(...sets.map((s) => s.weight * (1 + s.reps / 30)));
    points.push({
      date: new Date(w.endedAt ?? w.startedAt).toISOString(),
      topWeight: Math.round(topWeight * 10) / 10,
      volume: Math.round(volume),
      best1rm: Math.round(best1rm * 10) / 10,
    });
  });
  return points;
}

export function trainedDates(userId: string): Set<string> {
  const set = new Set<string>();
  completedWorkouts(userId).forEach((w) => set.add(toDateKey(w.endedAt ?? w.startedAt)));
  return set;
}

export function currentStreak(userId: string): number {
  const days = trainedDates(userId);
  let streak = 0;
  const cursor = new Date();
  // Allow the streak to continue if today is a rest day but yesterday was trained.
  if (!days.has(toDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (days.has(toDateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function bestStreak(userId: string): number {
  const dates = [...trainedDates(userId)].sort();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const d of dates) {
    const cur = new Date(d + 'T00:00:00');
    if (prev && (cur.getTime() - prev.getTime()) / 86400000 === 1) run++;
    else run = 1;
    best = Math.max(best, run);
    prev = cur;
  }
  return best;
}

export function totalVolume(userId: string): number {
  return completedWorkouts(userId).reduce((a, w) => a + workoutVolume(w), 0);
}

export function totalSets(userId: string): number {
  return completedWorkouts(userId).reduce((a, w) => a + completedSets(w), 0);
}

export function distinctExercises(userId: string): number {
  const set = new Set<string>();
  completedWorkouts(userId).forEach((w) => w.exercises.forEach((e) => set.add(e.exerciseId)));
  return set.size;
}

export function volumeForMuscle(userId: string, group: MuscleGroup): number {
  return completedWorkouts(userId).reduce(
    (total, w) =>
      total +
      w.exercises
        .filter((e) => e.muscleGroup === group)
        .reduce(
          (a, e) =>
            a + e.sets.reduce((s, set) => s + (set.completed ? set.weight * set.reps : 0), 0),
          0,
        ),
    0,
  );
}

export function exerciseHistory(userId: string, exerciseId: string) {
  const rows: { workout: Workout; exercise: WorkoutExercise }[] = [];
  completedWorkouts(userId).forEach((w) => {
    const ex = w.exercises.find((e) => e.exerciseId === exerciseId);
    if (ex) rows.push({ workout: w, exercise: ex });
  });
  return rows.reverse();
}

export function lastPerformance(userId: string, exerciseId: string) {
  const rows = exerciseHistory(userId, exerciseId);
  const row = rows[0];
  if (!row) return null;
  const sets = row.exercise.sets.filter((s) => s.completed);
  return {
    date: row.workout.endedAt ?? row.workout.startedAt,
    topWeight: sets.length ? Math.max(...sets.map((s) => s.weight)) : 0,
    sets,
    workoutId: row.workout.id,
  };
}

export function weeklyFrequencyCount(userId: string): number {
  return weeklyStats(userId).workouts;
}

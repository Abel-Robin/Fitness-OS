import type { Routine, RoutineExercise, ScheduledWorkout } from '../types';
import { db, filterBy, findBy, write } from '../store';
import { nowISO, toDateKey, uid } from '../utils';

export function routinesFor(userId: string): Routine[] {
  return filterBy('routines', (r) => r.userId === userId).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

export function routineById(id: string): Routine | undefined {
  return findBy('routines', (r) => r.id === id);
}

export interface RoutineInput {
  name: string;
  description: string;
  color: string;
  exercises: Omit<RoutineExercise, 'id'>[];
}

export function createRoutine(userId: string, input: RoutineInput): Routine {
  const now = nowISO();
  const routine: Routine = {
    id: uid('rt'),
    userId,
    name: input.name.trim() || 'Untitled routine',
    description: input.description.trim(),
    color: input.color,
    exercises: input.exercises.map((e) => ({ ...e, id: uid('rte') })),
    createdAt: now,
    updatedAt: now,
  };
  write((d) => d.routines.push(routine));
  return routine;
}

export function updateRoutine(routineId: string, input: RoutineInput): Routine | null {
  let result: Routine | null = null;
  write((d) => {
    const r = d.routines.find((x) => x.id === routineId);
    if (!r) return;
    r.name = input.name.trim() || r.name;
    r.description = input.description.trim();
    r.color = input.color;
    r.exercises = input.exercises.map((e) => ({
      ...e,
      id: (e as RoutineExercise).id ?? uid('rte'),
    }));
    r.updatedAt = nowISO();
    result = r;
  });
  return result;
}

export function duplicateRoutine(routineId: string): Routine | null {
  const source = routineById(routineId);
  if (!source) return null;
  const now = nowISO();
  const copy: Routine = {
    ...source,
    id: uid('rt'),
    name: `${source.name} copy`,
    exercises: source.exercises.map((e) => ({ ...e, id: uid('rte') })),
    createdAt: now,
    updatedAt: now,
  };
  write((d) => d.routines.push(copy));
  return copy;
}

export function deleteRoutine(routineId: string) {
  write((d) => {
    d.routines = d.routines.filter((r) => r.id !== routineId);
    d.schedule = d.schedule.filter((s) => s.routineId !== routineId);
  });
}

/* --------------------------- Scheduling --------------------------- */

export function scheduleWorkout(
  userId: string,
  date: string,
  routineId: string | null,
  name?: string,
): ScheduledWorkout {
  const routine = routineId ? routineById(routineId) : undefined;
  const existing = db().schedule.find(
    (s) =>
      s.userId === userId &&
      s.date === date &&
      s.routineId === routineId &&
      s.status === 'scheduled',
  );
  if (existing) return existing;
  const row: ScheduledWorkout = {
    id: uid('sch'),
    userId,
    routineId,
    name: name ?? routine?.name ?? 'Training session',
    date,
    status: 'scheduled',
    workoutId: null,
    createdAt: nowISO(),
  };
  write((d) => d.schedule.push(row));
  return row;
}

export function unschedule(id: string) {
  write((d) => {
    d.schedule = d.schedule.filter((s) => s.id !== id);
  });
}

export function skipScheduled(id: string) {
  write((d) => {
    const row = d.schedule.find((s) => s.id === id);
    if (row) row.status = 'skipped';
  });
}

export function scheduledFor(userId: string, date?: string): ScheduledWorkout[] {
  return filterBy('schedule', (s) => s.userId === userId && (!date || s.date === date)).sort(
    (a, b) => a.date.localeCompare(b.date),
  );
}

export function todaySchedule(userId: string): ScheduledWorkout | null {
  const today = toDateKey();
  return specifiedToday(userId, today) ?? null;
}

function specifiedToday(userId: string, date: string) {
  return db().schedule.find(
    (s) => s.userId === userId && s.date === date && s.status === 'scheduled',
  );
}

export function upcomingSchedule(userId: string, days = 7): ScheduledWorkout[] {
  const today = toDateKey();
  const limit = toDateKey(new Date(Date.now() + days * 86400000));
  return filterBy(
    'schedule',
    (s) => s.userId === userId && s.status === 'scheduled' && s.date >= today && s.date <= limit,
  ).sort((a, b) => a.date.localeCompare(b.date));
}

export function weekSchedule(userId: string, weekStart: Date): ScheduledWorkout[] {
  const startKey = toDateKey(weekStart);
  const endKey = toDateKey(new Date(weekStart.getTime() + 6 * 86400000));
  return filterBy(
    'schedule',
    (s) => s.userId === userId && s.date >= startKey && s.date <= endKey,
  ).sort((a, b) => a.date.localeCompare(b.date));
}

/** Copy this week's plan onto next week. */
export function repeatWeek(userId: string, weekStart: Date, targetWeekStart: Date) {
  const rows = weekSchedule(userId, weekStart);
  rows.forEach((row) => {
    const target = new Date(targetWeekStart);
    const offset = Math.round(
      (new Date(row.date + 'T00:00:00').getTime() - weekStart.getTime()) / 86400000,
    );
    target.setDate(target.getDate() + offset);
    scheduleWorkout(userId, toDateKey(target), row.routineId, row.name);
  });
}

export function scheduleCountForRoutine(routineId: string): number {
  return db().schedule.filter((s) => s.routineId === routineId && s.status === 'scheduled').length;
}

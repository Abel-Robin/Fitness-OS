import type {
  Exercise,
  MuscleGroup,
  PersonalRecord,
  PRType,
  Routine,
  Workout,
  WorkoutExercise,
  WorkoutSet,
  WorkoutSummary,
} from '../types';
import { db, filterBy, findBy, write } from '../store';
import { completionXpForSets, estimate1RM, nowISO, toDateKey, uid } from '../utils';
import {
  completedSets,
  completedReps,
  currentStreak,
  bestStreak,
  workoutDurationSec,
  workoutVolume,
} from './analytics';
import { notify } from './notifications';
import { awardXp, evaluateAchievements, syncChallenges, syncGoals } from './gamification';
import { settingsFor } from './settings';
import { parseTagInput } from '../search';
import { copySetPrescription } from '../prescriptions';
import type { IntervalResult, WorkoutMode } from '../types';

const inFlight = new Set<string>();

export function activeWorkout(userId: string): Workout | null {
  return (
    db().workouts.find(
      (w) => w.userId === userId && (w.status === 'active' || w.status === 'paused'),
    ) ?? null
  );
}

function blankSet(index: number, targetReps: number): WorkoutSet {
  return {
    id: uid('set'),
    weight: 0,
    reps: targetReps,
    rpe: undefined,
    completed: false,
    type: index === 0 ? 'warmup' : 'normal',
  };
}

function workoutExerciseFrom(
  exerciseId: string,
  name: string,
  muscleGroup: MuscleGroup,
  sets: number,
  reps: number,
  prescription?: { tempo?: string; targetRpe?: number },
): WorkoutExercise {
  return {
    id: uid('wex'),
    exerciseId,
    name,
    muscleGroup,
    notes: '',
    sets: Array.from({ length: Math.max(1, sets) }, (_, i) => ({
      ...blankSet(i, reps),
      ...(prescription?.tempo ? { tempo: prescription.tempo } : {}),
      ...(typeof prescription?.targetRpe === 'number' ? { targetRpe: prescription.targetRpe } : {}),
    })),
  };
}

export interface StartOptions {
  name?: string;
  routineId?: string | null;
  scheduleId?: string | null;
  exercises?: { exercise: Exercise; sets?: number; reps?: number }[];
}

export function startWorkout(userId: string, opts: StartOptions = {}): Workout {
  const existing = activeWorkout(userId);
  if (existing) return existing;

  let routine: Routine | undefined;
  if (opts.routineId)
    routine = db().routines.find((r) => r.id === opts.routineId && r.userId === userId);

  let exercises: WorkoutExercise[] = [];
  if (routine) {
    exercises = routine.exercises.map((re) =>
      workoutExerciseFrom(
        re.exerciseId,
        re.name,
        re.muscleGroup,
        re.targetSets,
        Math.round((re.targetRepsMin + re.targetRepsMax) / 2),
        {
          ...(re.tempo ? { tempo: re.tempo } : {}),
          ...(typeof re.targetRpe === 'number' ? { targetRpe: re.targetRpe } : {}),
        },
      ),
    );
  } else if (opts.exercises?.length) {
    exercises = opts.exercises.map((e) =>
      workoutExerciseFrom(
        e.exercise.id,
        e.exercise.name,
        e.exercise.muscleGroup,
        e.sets ?? 3,
        e.reps ?? 10,
      ),
    );
  }

  const workout: Workout = {
    id: uid('wkt'),
    userId,
    name: opts.name ?? routine?.name ?? 'Freestyle Session',
    status: 'active',
    startedAt: nowISO(),
    endedAt: null,
    pausedAt: null,
    pausedMs: 0,
    notes: '',
    routineId: routine?.id ?? null,
    scheduleId: opts.scheduleId ?? null,
    exercises,
    summary: null,
    tags: [],
    mode: 'standard',
    interval: null,
    createdAt: nowISO(),
  };
  write((d) => d.workouts.push(workout));
  return workout;
}

function mutate(workoutId: string, fn: (w: Workout) => void): Workout | null {
  let result: Workout | null = null;
  write((d) => {
    const w = d.workouts.find((x) => x.id === workoutId);
    if (!w) return;
    fn(w);
    result = w;
  });
  return result;
}

export function getWorkout(id: string): Workout | undefined {
  return findBy('workouts', (w) => w.id === id);
}

export function addExercise(workoutId: string, exercise: Exercise, sets = 3, reps = 10) {
  return mutate(workoutId, (w) => {
    if (w.status === 'completed') return;
    w.exercises.push(
      workoutExerciseFrom(exercise.id, exercise.name, exercise.muscleGroup, sets, reps),
    );
  });
}

export function removeExercise(workoutId: string, workoutExerciseId: string) {
  return mutate(workoutId, (w) => {
    w.exercises = w.exercises.filter((e) => e.id !== workoutExerciseId);
  });
}

export function moveExercise(workoutId: string, workoutExerciseId: string, direction: -1 | 1) {
  return mutate(workoutId, (w) => {
    const idx = w.exercises.findIndex((e) => e.id === workoutExerciseId);
    const next = idx + direction;
    if (idx < 0 || next < 0 || next >= w.exercises.length) return;
    const [row] = w.exercises.splice(idx, 1);
    w.exercises.splice(next, 0, row);
  });
}

export function addSet(workoutId: string, workoutExerciseId: string, copyLast = true) {
  return mutate(workoutId, (w) => {
    const ex = w.exercises.find((e) => e.id === workoutExerciseId);
    if (!ex) return;
    const last = ex.sets[ex.sets.length - 1];
    ex.sets.push({
      id: uid('set'),
      weight: copyLast && last ? last.weight : 0,
      reps: copyLast && last ? last.reps : 10,
      completed: false,
      type: 'normal',
    });
  });
}

export function updateSet(
  workoutId: string,
  workoutExerciseId: string,
  setId: string,
  patch: Partial<WorkoutSet>,
) {
  return mutate(workoutId, (w) => {
    const ex = w.exercises.find((e) => e.id === workoutExerciseId);
    const set = ex?.sets.find((s) => s.id === setId);
    if (set) Object.assign(set, patch);
  });
}

export function removeSet(workoutId: string, workoutExerciseId: string, setId: string) {
  return mutate(workoutId, (w) => {
    const ex = w.exercises.find((e) => e.id === workoutExerciseId);
    if (!ex || ex.sets.length <= 1) return;
    ex.sets = ex.sets.filter((s) => s.id !== setId);
  });
}

export function toggleSetComplete(workoutId: string, workoutExerciseId: string, setId: string) {
  return mutate(workoutId, (w) => {
    const ex = w.exercises.find((e) => e.id === workoutExerciseId);
    const set = ex?.sets.find((s) => s.id === setId);
    if (!set) return;
    set.completed = !set.completed;
    if (
      set.completed &&
      set.type === 'warmup' &&
      !ex?.sets.some((s) => s.completed && s.type !== 'warmup')
    ) {
      // Keep the first working set as normal once a warmup is logged.
      const firstWorking = ex?.sets.find((s) => s.type === 'normal');
      if (firstWorking) firstWorking.type = 'normal';
    }
  });
}

export function setExerciseNotes(workoutId: string, workoutExerciseId: string, notes: string) {
  return mutate(workoutId, (w) => {
    const ex = w.exercises.find((e) => e.id === workoutExerciseId);
    if (ex) ex.notes = notes;
  });
}

export function updateWorkoutName(workoutId: string, name: string) {
  return mutate(workoutId, (w) => {
    w.name = name;
  });
}

export function updateWorkoutNotes(workoutId: string, notes: string) {
  return mutate(workoutId, (w) => {
    w.notes = notes;
  });
}

export function pauseWorkout(workoutId: string) {
  return mutate(workoutId, (w) => {
    if (w.status !== 'active') return;
    w.status = 'paused';
    w.pausedAt = nowISO();
  });
}

export function resumeWorkout(workoutId: string) {
  return mutate(workoutId, (w) => {
    if (w.status !== 'paused') return;
    const pausedMs = w.pausedAt ? Date.now() - new Date(w.pausedAt).getTime() : 0;
    w.pausedMs += Math.max(0, pausedMs);
    w.pausedAt = null;
    w.status = 'active';
  });
}

export function discardWorkout(workoutId: string) {
  write((d) => {
    d.workouts = d.workouts.filter((w) => w.id !== workoutId);
  });
}

export function elapsedSeconds(w: Workout, tick = 0): number {
  const end = w.endedAt ? new Date(w.endedAt).getTime() : Date.now() + tick;
  const paused =
    w.pausedMs + (w.pausedAt ? Math.max(0, Date.now() - new Date(w.pausedAt).getTime()) : 0);
  return Math.max(0, Math.round((end - new Date(w.startedAt).getTime() - paused) / 1000));
}

/* --------------------------- PR evaluation --------------------------- */

interface PRCandidate {
  exerciseId: string;
  exerciseName: string;
  type: PRType;
  value: number;
  weight: number;
  reps: number;
}

function candidatesFor(workout: Workout): PRCandidate[] {
  const out: PRCandidate[] = [];
  workout.exercises.forEach((ex) => {
    const sets = ex.sets.filter((s) => s.completed && s.weight > 0 && s.reps > 0);
    if (!sets.length) return;
    const heaviest = sets.reduce((a, s) => (s.weight > a.weight ? s : a), sets[0]);
    out.push({
      exerciseId: ex.exerciseId,
      exerciseName: ex.name,
      type: 'weight',
      value: heaviest.weight,
      weight: heaviest.weight,
      reps: heaviest.reps,
    });
    const mostReps = sets.reduce((a, s) => (s.reps > a.reps ? s : a), sets[0]);
    out.push({
      exerciseId: ex.exerciseId,
      exerciseName: ex.name,
      type: 'reps',
      value: mostReps.reps,
      weight: mostReps.weight,
      reps: mostReps.reps,
    });
    const bestVolume = sets.reduce(
      (a, s) => (s.weight * s.reps > a.weight * a.reps ? s : a),
      sets[0],
    );
    out.push({
      exerciseId: ex.exerciseId,
      exerciseName: ex.name,
      type: 'volume',
      value: bestVolume.weight * bestVolume.reps,
      weight: bestVolume.weight,
      reps: bestVolume.reps,
    });
    const best1rm = sets.reduce(
      (a, s) => (estimate1RM(s.weight, s.reps) > estimate1RM(a.weight, a.reps) ? s : a),
      sets[0],
    );
    out.push({
      exerciseId: ex.exerciseId,
      exerciseName: ex.name,
      type: 'est1rm',
      value: estimate1RM(best1rm.weight, best1rm.reps),
      weight: best1rm.weight,
      reps: best1rm.reps,
    });
  });
  return out;
}

export function prsForExercise(userId: string, exerciseId: string) {
  return filterBy('records', (r) => r.userId === userId && r.exerciseId === exerciseId);
}

export function bestPr(
  userId: string,
  exerciseId: string,
  type: PRType,
): PersonalRecord | undefined {
  return filterBy(
    'records',
    (r) => r.userId === userId && r.exerciseId === exerciseId && r.type === type,
  ).sort((a, b) => b.value - a.value)[0];
}

export function allPRs(userId: string): PersonalRecord[] {
  const latest = new Map<string, PersonalRecord>();
  filterBy('records', (r) => r.userId === userId)
    .sort((a, b) => b.achievedAt.localeCompare(a.achievedAt))
    .forEach((r) => {
      const key = `${r.exerciseId}:${r.type}`;
      if (!latest.has(key)) latest.set(key, r);
    });
  return [...latest.values()].sort((a, b) => b.achievedAt.localeCompare(a.achievedAt));
}

function evaluatePRs(workout: Workout): PersonalRecord[] {
  const candidates = candidatesFor(workout);
  const created: PersonalRecord[] = [];
  const bestByKey = new Map<string, number>();
  filterBy('records', (r) => r.userId === workout.userId).forEach((r) => {
    const key = `${r.exerciseId}:${r.type}`;
    bestByKey.set(key, Math.max(bestByKey.get(key) ?? 0, r.value));
  });
  candidates.forEach((c) => {
    const key = `${c.exerciseId}:${c.type}`;
    const best = bestByKey.get(key) ?? 0;
    if (c.value <= best) return;
    bestByKey.set(key, c.value);
    created.push({
      id: uid('pr'),
      userId: workout.userId,
      exerciseId: c.exerciseId,
      exerciseName: c.exerciseName,
      type: c.type,
      value: Math.round(c.value * 10) / 10,
      weight: c.weight,
      reps: c.reps,
      workoutId: workout.id,
      achievedAt: nowISO(),
    });
  });
  if (created.length) write((d) => d.records.push(...created));
  return created;
}

/* ------------------------- Completion pipeline ------------------------- */

export interface CompletionResult {
  workout: Workout;
  summary: WorkoutSummary;
  prs: PersonalRecord[];
  achievements: string[];
  goalsCompleted: string[];
  challengesCompleted: string[];
  alreadyCompleted: boolean;
}

export function completeWorkout(workoutId: string): CompletionResult {
  const existing = getWorkout(workoutId);
  if (!existing) throw new Error('Workout not found.');
  if (existing.status === 'completed' && existing.summary) {
    return {
      workout: existing,
      summary: existing.summary,
      prs: filterBy('records', (r) => r.workoutId === workoutId),
      achievements: [],
      goalsCompleted: [],
      challengesCompleted: [],
      alreadyCompleted: true,
    };
  }
  if (inFlight.has(workoutId)) throw new Error('This workout is already being saved.');
  inFlight.add(workoutId);

  try {
    const endedAt = nowISO();
    let completed: Workout = { ...existing, endedAt, status: 'completed' };
    completed = {
      ...completed,
      pausedMs:
        completed.pausedMs +
        (completed.pausedAt ? Math.max(0, Date.now() - new Date(completed.pausedAt).getTime()) : 0),
      pausedAt: null,
    };

    const prs = evaluatePRs(completed);
    const sets = completedSets(completed);
    const volume = workoutVolume(completed);
    const durationSec = workoutDurationSec(completed);

    const baseXp =
      completionXpForSets(sets) + Math.min(60, prs.length * 25) + (durationSec >= 1200 ? 20 : 0);
    const xpEarned = awardXp(
      completed.userId,
      Math.min(baseXp, 400),
      `Workout: ${completed.name}`,
      `workout:${completed.id}`,
    );

    const achievements = evaluateAchievements(completed.userId);

    const summary: WorkoutSummary = {
      durationSec,
      volume,
      sets,
      reps: completedReps(completed),
      exercises: completed.exercises.length,
      xpEarned,
      prCount: prs.length,
      newAchievements: achievements,
      completedAt: endedAt,
    };

    write((d) => {
      const w = d.workouts.find((x) => x.id === workoutId);
      if (w) {
        w.status = 'completed';
        w.endedAt = endedAt;
        w.pausedAt = null;
        w.pausedMs = completed.pausedMs;
        w.summary = summary;
      }
      const profile = d.profiles.find((p) => p.id === completed.userId);
      if (profile) {
        profile.totalWorkouts += 1;
        profile.lastWorkoutAt = endedAt;
        profile.streak = currentStreak(completed.userId);
        profile.bestStreak = Math.max(profile.bestStreak, bestStreak(completed.userId));
      }
      if (completed.scheduleId) {
        const s = d.schedule.find((x) => x.id === completed.scheduleId);
        if (s) {
          s.status = 'completed';
          s.workoutId = workoutId;
        }
      } else {
        const today = toDateKey(endedAt);
        const due = d.schedule.find(
          (x) =>
            x.userId === completed.userId &&
            x.date === today &&
            x.status === 'scheduled' &&
            (!completed.routineId || x.routineId === completed.routineId),
        );
        if (due) {
          due.status = 'completed';
          due.workoutId = workoutId;
        }
      }
    });

    const goalsCompleted = syncGoals(completed.userId).map((g) => g.id);
    const challengesCompleted = syncChallenges(completed.userId);
    const finalAchievements = evaluateAchievements(completed.userId);
    const allAchievements = [...new Set([...achievements, ...finalAchievements])];

    const settings = settingsFor(completed.userId);

    if (settings.notifications.workoutReminders) {
      notify(
        completed.userId,
        'workout',
        'Session complete',
        `${completed.name} · ${Math.round(volume)} kg volume · ${sets} sets · +${xpEarned} XP`,
        `/history/${completed.id}`,
      );
    }
    if (settings.notifications.prAlerts) {
      prs
        .filter((p) => p.type === 'weight')
        .forEach((p) =>
          notify(
            completed.userId,
            'pr',
            `New PR — ${p.exerciseName}`,
            `${p.value} kg × ${p.reps} reps`,
            '/records',
          ),
        );
    }

    // Publish to the community feed when the member allows it.
    if (settings.privacy.shareWorkoutsByDefault) {
      write((d) => {
        d.posts.push({
          id: uid('post'),
          userId: completed.userId,
          kind: 'workout',
          body: completed.notes || `Logged ${completed.name}.`,
          workoutId: completed.id,
          visibility: settings.privacy.defaultPostVisibility,
          meta: {
            volume: Math.round(volume),
            durationSec,
            sets,
            exercises: completed.exercises.length,
            label: completed.name,
          },
          createdAt: endedAt,
          deletedAt: null,
        });
      });
    }

    const finalWorkout = getWorkout(workoutId)!;
    return {
      workout: finalWorkout,
      summary,
      prs,
      achievements: allAchievements,
      goalsCompleted,
      challengesCompleted,
      alreadyCompleted: false,
    };
  } finally {
    inFlight.delete(workoutId);
  }
}

/* ------------------------------ History ------------------------------ */

export function historyFor(userId: string): Workout[] {
  return filterBy('workouts', (w) => w.userId === userId && w.status === 'completed').sort((a, b) =>
    (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? a.startedAt),
  );
}

export function repeatWorkout(userId: string, workoutId: string): Workout {
  const source = getWorkout(workoutId);
  if (!source) throw new Error('Workout not found.');
  const existing = activeWorkout(userId);
  if (existing) return existing;
  const workout: Workout = {
    id: uid('wkt'),
    userId,
    name: `${source.name} (repeat)`,
    status: 'active',
    startedAt: nowISO(),
    endedAt: null,
    pausedAt: null,
    pausedMs: 0,
    notes: '',
    routineId: source.routineId,
    scheduleId: null,
    exercises: source.exercises.map((ex) => ({
      id: uid('wex'),
      exerciseId: ex.exerciseId,
      name: ex.name,
      muscleGroup: ex.muscleGroup,
      notes: ex.notes,
      ...(ex.supersetId ? { supersetId: ex.supersetId } : {}),
      ...(typeof ex.supersetRestSec === 'number' ? { supersetRestSec: ex.supersetRestSec } : {}),
      sets: ex.sets.map((s) => ({
        id: uid('set'),
        ...copySetPrescription(s),
        completed: false,
      })),
    })),
    tags: [...(source.tags ?? [])],
    mode: source.mode ?? 'standard',
    interval: null,
    summary: null,
    createdAt: nowISO(),
  };
  write((d) => d.workouts.push(workout));
  return workout;
}

export function workoutSearch(
  userId: string,
  opts: { query?: string; from?: string; to?: string; routineId?: string } = {},
) {
  const q = opts.query?.trim().toLowerCase() ?? '';
  return historyFor(userId).filter((w) => {
    if (
      q &&
      !w.name.toLowerCase().includes(q) &&
      !w.exercises.some((e) => e.name.toLowerCase().includes(q))
    )
      return false;
    const day = toDateKey(w.endedAt ?? w.startedAt);
    if (opts.from && day < opts.from) return false;
    if (opts.to && day > opts.to) return false;
    if (opts.routineId && w.routineId !== opts.routineId) return false;
    return true;
  });
}

/* ----------------------- Prescriptions, tags, modes ----------------------- */

/** Replace a session's tags, normalised and de-duplicated. */
export function setWorkoutTags(workoutId: string, raw: string | string[]) {
  const tags = Array.isArray(raw) ? parseTagInput(raw.join(',')) : parseTagInput(raw);
  return mutate(workoutId, (w) => {
    w.tags = tags;
  });
}

/** Set a summary-level mode; AMRAP/EMOM results are stored separately. */
export function setWorkoutMode(workoutId: string, mode: WorkoutMode) {
  return mutate(workoutId, (w) => {
    w.mode = mode;
  });
}

export function recordIntervalResult(workoutId: string, result: IntervalResult) {
  return mutate(workoutId, (w) => {
    w.interval = result;
  });
}

/** Group 2–4 exercises into a superset with one shared rest period. */
export function groupSuperset(workoutId: string, workoutExerciseIds: string[], restSec?: number) {
  if (workoutExerciseIds.length < 2 || workoutExerciseIds.length > 4) {
    throw new Error('A superset needs 2 to 4 exercises.');
  }
  const supersetId = uid('ss');
  return mutate(workoutId, (w) => {
    workoutExerciseIds.forEach((id) => {
      const ex = w.exercises.find((e) => e.id === id);
      if (!ex) return;
      ex.supersetId = supersetId;
      if (typeof restSec === 'number') ex.supersetRestSec = restSec;
    });
  });
}

export function ungroupSuperset(workoutId: string, supersetId: string) {
  return mutate(workoutId, (w) => {
    w.exercises.forEach((ex) => {
      if (ex.supersetId !== supersetId) return;
      delete ex.supersetId;
      delete ex.supersetRestSec;
    });
  });
}

/**
 * Swap an exercise after part of the session. Logged sets stay on the row and
 * PR attribution follows the performed exercise (`exerciseId`), never the
 * original.
 */
export function substituteExercise(
  workoutId: string,
  workoutExerciseId: string,
  replacement: Exercise,
) {
  return mutate(workoutId, (w) => {
    const ex = w.exercises.find((e) => e.id === workoutExerciseId);
    if (!ex || w.status === 'completed') return;
    ex.substitutedFor = ex.substitutedFor ?? ex.exerciseId;
    ex.exerciseId = replacement.id;
    ex.name = replacement.name;
    ex.muscleGroup = replacement.muscleGroup;
  });
}

export function volumeTrendLabel(userId: string): string | null {
  const rows = historyFor(userId);
  if (rows.length < 2) return null;
  const last = workoutVolume(rows[0]);
  const prev = workoutVolume(rows[1]);
  if (!prev) return null;
  const delta = ((last - prev) / prev) * 100;
  return `${delta >= 0 ? '+' : ''}${Math.round(delta)}% vs last session`;
}

import type { BodyweightEntry, Equipment, Exercise, PainFlag, UserSettings } from '../types';
import { db, filterBy, findBy, write } from '../store';
import { nowISO, toDateKey, uid } from '../utils';
import { activeFlags, isPainActive } from '../pain';
import { filterExercisesForEquipment } from '../equipment';
import { PAIN_FLAG_DAYS, painExpiry } from '../pain';
import type { PainSeverity } from '../types';
import { awardXp } from './gamification';
import { allExercises, exerciseById } from './exercises';
import { activeEquipmentTags, settingsFor } from './settings';
import { completedWorkouts, workoutVolume } from './analytics';
import { allPRs, historyFor } from './workouts';
import { notificationsFor } from './notifications';
import { buildDigest } from '../digest';
import { plateauWatchlist, type PlateauExerciseInput, type PlateauEntry } from '../plateau';
import { acuteChronicRatio, weeklyMuscleSets, type AcwrResult } from '../volume';
import { hallOfFame, type ExerciseFame } from '../records';
import { buildYearGrid, monthlyRecap, type YearGrid } from '../calendar';
import { searchSessions, type SearchOptions } from '../search';
import type { Goal, Workout } from '../types';
import { estimateOneRm } from '../plateau';
import { standardLiftFor, strengthStandard, type StandardOutcome } from '../standards';
import { projectTarget, weeklyBests, type ProjectionResult } from '../projection';
import { keyToLocalDate, startOfWeekFor } from '../week';
import { exerciseHistory } from './analytics';

/* --------------------------- Equipment profiles --------------------------- */

export function equipmentProfiles() {
  return [...db().equipmentProfiles];
}

export function equipmentProfilesFor(userId: string) {
  return db().equipmentProfiles.filter((p) => !p.userId || p.userId === userId);
}

export function exercisesForActiveEquipment(userId: string): Exercise[] {
  return filterExercisesForEquipment(allExercises(userId), activeEquipmentTags(userId));
}

export function saveEquipmentProfile(input: {
  userId: string;
  id?: string;
  name: string;
  tags: Equipment[];
}): void {
  const now = nowISO();
  write((d) => {
    const existing = input.id ? d.equipmentProfiles.find((p) => p.id === input.id) : undefined;
    if (existing && existing.userId === input.userId) {
      existing.name = input.name.trim() || existing.name;
      existing.tags = [...input.tags];
      existing.updatedAt = now;
      return;
    }
    d.equipmentProfiles.push({
      id: input.id ?? uid('eqp'),
      name: input.name.trim() || 'Custom profile',
      preset: 'custom',
      tags: [...input.tags],
      userId: input.userId,
      createdAt: now,
      updatedAt: now,
    });
  });
}

/* -------------------------------- Pain flags -------------------------------- */

export function painFlagsFor(userId: string): PainFlag[] {
  return filterBy('painFlags', (f) => f.userId === userId && !f.revokedAt);
}

export function activePainFlagsFor(userId: string, now = new Date()): PainFlag[] {
  return activeFlags(painFlagsFor(userId), now);
}

export function flagPain(userId: string, exerciseId: string, severity: PainSeverity): PainFlag {
  const now = nowISO();
  const existing = findBy(
    'painFlags',
    (f) => f.userId === userId && f.exerciseId === exerciseId && !f.revokedAt && !f.clearedAt,
  );
  if (existing) {
    write((d) => {
      const row = d.painFlags.find((f) => f.id === existing.id);
      if (!row) return;
      row.severity = severity;
      row.expiresAt = painExpiry(now);
      row.updatedAt = now;
    });
    return { ...existing, severity, expiresAt: painExpiry(now), updatedAt: now };
  }
  const row: PainFlag = {
    id: uid('pain'),
    userId,
    exerciseId,
    severity,
    createdAt: now,
    expiresAt: painExpiry(now, PAIN_FLAG_DAYS),
    revokedAt: null,
    clearedAt: null,
    updatedAt: now,
  };
  write((d) => d.painFlags.push(row));
  return row;
}

export function revokePainFlag(userId: string, exerciseId: string) {
  write((d) => {
    d.painFlags
      .filter((f) => f.userId === userId && f.exerciseId === exerciseId && !f.revokedAt)
      .forEach((f) => {
        f.revokedAt = nowISO();
        f.updatedAt = f.revokedAt;
      });
  });
}

/** Severe flags only stop excluding after this explicit action. */
export function clearSeverePainFlag(userId: string, exerciseId: string) {
  write((d) => {
    d.painFlags
      .filter((f) => f.userId === userId && f.exerciseId === exerciseId && !f.revokedAt)
      .forEach((f) => {
        f.clearedAt = nowISO();
        f.updatedAt = f.clearedAt;
      });
  });
}

export function painFlagState(flag: PainFlag, now = new Date()): 'active' | 'expired' | 'revoked' {
  if (flag.revokedAt) return 'revoked';
  if (isPainActive(flag, now)) return 'active';
  return 'expired';
}

/* ------------------------------- Bodyweight ------------------------------- */

export function bodyweightsFor(userId: string): BodyweightEntry[] {
  return filterBy('bodyweights', (b) => b.userId === userId).sort((a, b) =>
    b.date.localeCompare(a.date),
  );
}

export function addBodyweight(userId: string, kg: number, date = toDateKey()) {
  if (!(kg > 0)) throw new Error('Bodyweight must be greater than zero.');
  const now = nowISO();
  write((d) => {
    const existing = d.bodyweights.find((b) => b.userId === userId && b.date === date);
    if (existing) {
      existing.kg = kg;
      existing.updatedAt = now;
      return;
    }
    d.bodyweights.push({
      id: uid('bw'),
      userId,
      kg,
      date,
      createdAt: now,
      updatedAt: now,
    });
  });
}

/* --------------------- Locale-aware settings shorthands --------------------- */

export function weekStartSetting(userId: string) {
  return settingsFor(userId).weekStart;
}

export function cueSettings(settings: UserSettings) {
  return settings.cues;
}

/** Gather per-exercise session bests for plateau detection. */
export function plateauEntriesFor(userId: string, now = new Date()): PlateauEntry[] {
  const byExercise = new Map<string, PlateauExerciseInput>();
  completedWorkouts(userId).forEach((w) => {
    w.exercises.forEach((ex) => {
      const best = ex.sets
        .filter((s) => s.completed && s.weight > 0 && s.reps > 0)
        .reduce((max, s) => Math.max(max, s.weight * (1 + s.reps / 30)), 0);
      if (!best) return;
      const input = byExercise.get(ex.exerciseId) ?? {
        exerciseId: ex.exerciseId,
        name: ex.name,
        sessions: [],
      };
      input.sessions.push({
        at: w.endedAt ?? w.startedAt,
        best1rm: Math.round(best * 10) / 10,
      });
      byExercise.set(ex.exerciseId, input);
    });
  });
  return plateauWatchlist([...byExercise.values()], now);
}

export function weeklyVolumeFor(userId: string, now = new Date()) {
  return weeklyMuscleSets(completedWorkouts(userId), {
    now,
    weekStart: settingsFor(userId).weekStart,
  });
}

export function acwrFor(userId: string, now = new Date()): AcwrResult {
  return acuteChronicRatio(completedWorkouts(userId), {
    now,
    weekStart: settingsFor(userId).weekStart,
  });
}

export function hallOfFameFor(userId: string, now = new Date()): ExerciseFame[] {
  return hallOfFame(allPRs(userId), now);
}

export function yearGridFor(userId: string, year: number, now = new Date()): YearGrid {
  const days = new Map<string, { volume: number; sessions: number }>();
  historyFor(userId).forEach((w) => {
    const key = toDateKey(w.endedAt ?? w.startedAt);
    const row = days.get(key) ?? { volume: 0, sessions: 0 };
    row.volume += workoutVolume(w);
    row.sessions += 1;
    days.set(key, row);
  });
  void now;
  return buildYearGrid(year, settingsFor(userId).weekStart, days);
}

export function recapFor(userId: string, year: number, month: number) {
  const workouts = historyFor(userId).map((w) => ({
    id: w.id,
    name: w.name,
    startedAt: w.startedAt,
    endedAt: w.endedAt,
    tags: w.tags,
    volume: workoutVolume(w),
  }));
  const records = allPRs(userId).map((r) => ({
    type: r.type,
    achievedAt: r.achievedAt,
    exerciseName: r.exerciseName,
  }));
  return monthlyRecap({
    year,
    month,
    workouts,
    records,
    includeNames: settingsFor(userId).privacy.shareWorkoutsByDefault,
  });
}

export function digestFor(userId: string, now = new Date()) {
  const settings = settingsFor(userId);
  return buildDigest({
    notifications: notificationsFor(userId),
    now,
    muted: settings.digest.muted,
  });
}

export function searchHistoryFor(userId: string, options: SearchOptions): Workout[] {
  const rows = historyFor(userId).map((w) => ({
    ...w,
    tags: w.tags ?? [],
    exercises: w.exercises.map((e) => ({ exerciseId: e.exerciseId, name: e.name })),
  }));
  const ids = new Set(searchSessions(rows, options).map((w) => w.id));
  return historyFor(userId).filter((w) => ids.has(w.id));
}

export function exerciseNameFor(id: string): string {
  return exerciseById(id)?.name ?? id;
}

/** Best estimated 1RM for each of the five standard lifts, with its date. */
export function standardsSummary(userId: string, now = new Date()) {
  const bodyweights = bodyweightsFor(userId);
  const best = new Map<string, { exerciseId: string; name: string; e1rm: number; date: string }>();
  historyFor(userId).forEach((w) => {
    w.exercises.forEach((ex) => {
      if (!standardLiftFor(ex)) return;
      const top = ex.sets
        .filter((s) => s.completed && s.weight > 0 && s.reps > 0)
        .reduce((max, s) => Math.max(max, estimateOneRm(s.weight, s.reps)), 0);
      if (!top) return;
      const existing = best.get(ex.exerciseId);
      if (!existing || top > existing.e1rm) {
        best.set(ex.exerciseId, {
          exerciseId: ex.exerciseId,
          name: ex.name,
          e1rm: top,
          date: w.endedAt ?? w.startedAt,
        });
      }
    });
  });
  return [...best.values()]
    .map((row) => ({
      row,
      outcome: strengthStandard({
        exercise: { id: row.exerciseId, name: row.name },
        estimated1rmKg: row.e1rm,
        bodyweights,
        sessionDate: new Date(row.date),
      }),
    }))
    .sort((a, b) => a.row.name.localeCompare(b.row.name));
}

export type StandardsRow = {
  row: { exerciseId: string; name: string; e1rm: number; date: string };
  outcome: StandardOutcome;
};

/** Projection for a strength goal (exercise best) or a bodyweight goal. */
export function projectionForGoal(
  userId: string,
  goal: Goal,
  now = new Date(),
): ProjectionResult | null {
  const weekStart = settingsFor(userId).weekStart;
  if (goal.type === 'bodyweight') {
    const samples = bodyweightsFor(userId).map((b) => ({
      at: keyToLocalDate(b.date),
      value: b.kg,
    }));
    const points = weeklyBests(samples, (d) => startOfWeekFor(d, weekStart));
    return projectTarget({ points, target: goal.target, now, higherIsBetter: false });
  }
  if (goal.exerciseId) {
    const samples = exerciseHistory(userId, goal.exerciseId).map(({ workout, exercise }) => {
      const best = exercise.sets
        .filter((s) => s.completed && s.weight > 0 && s.reps > 0)
        .reduce((max, s) => Math.max(max, estimateOneRm(s.weight, s.reps)), 0);
      return { at: new Date(workout.endedAt ?? workout.startedAt), value: best };
    });
    const points = weeklyBests(
      samples.filter((s) => s.value > 0),
      (d) => startOfWeekFor(d, weekStart),
    );
    return projectTarget({ points, target: goal.target, now });
  }
  return null;
}

/** Block-completion award: once per program instance through the ledger. */
export function awardProgramCompletion(userId: string, programId: string): number {
  return awardXp(userId, 300, 'Program block completed', `program:${programId}`);
}

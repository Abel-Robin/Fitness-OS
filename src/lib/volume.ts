import { MUSCLE_GROUPS, type MuscleGroup, type WeekStart } from './types';
import { addCalendarDays, startOfWeekFor } from './week';

/**
 * Weekly working-set volume per muscle group and the acute:chronic workload
 * ratio. Warm-up sets never count. A primary muscle scores 1.0 per set and a
 * secondary muscle 0.5 per set.
 */

export const VOLUME_TARGET_LOW = 10;
export const VOLUME_TARGET_HIGH = 20;
export const VOLUME_UNDERTRAINED_BELOW = 6;
export const VOLUME_HIGH_ABOVE = 25;

export type VolumeBand = 'none' | 'undertrained' | 'low' | 'optimal' | 'elevated' | 'high';

interface VolumeSet {
  completed: boolean;
  type: 'normal' | 'warmup' | 'drop';
  weight: number;
  reps: number;
}

export interface VolumeExercise {
  muscleGroup: MuscleGroup;
  secondary?: MuscleGroup[];
  sets: VolumeSet[];
}

export interface VolumeWorkout {
  startedAt: string;
  endedAt: string | null;
  exercises: VolumeExercise[];
}

function workoutTime(w: VolumeWorkout): number {
  return new Date(w.endedAt ?? w.startedAt).getTime();
}

function inRange(w: VolumeWorkout, start: Date, end: Date): boolean {
  const t = workoutTime(w);
  return t >= start.getTime() && t <= end.getTime();
}

function workingSets(ex: VolumeExercise): VolumeSet[] {
  return ex.sets.filter((s) => s.completed && s.type !== 'warmup');
}

export function emptyMuscleSets(): Record<MuscleGroup, number> {
  return Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as Record<MuscleGroup, number>;
}

/** Working sets per muscle group within an explicit window. */
export function muscleSetsBetween(
  workouts: VolumeWorkout[],
  start: Date,
  end: Date,
): Record<MuscleGroup, number> {
  const out = emptyMuscleSets();
  workouts
    .filter((w) => inRange(w, start, end))
    .forEach((w) => {
      w.exercises.forEach((ex) => {
        const count = workingSets(ex).length;
        if (!count) return;
        out[ex.muscleGroup] += count;
        (ex.secondary ?? []).forEach((group) => {
          out[group] += count * 0.5;
        });
      });
    });
  for (const key of Object.keys(out) as MuscleGroup[]) out[key] = Math.round(out[key] * 10) / 10;
  return out;
}

export function weeklyMuscleSets(
  workouts: VolumeWorkout[],
  options: { now: Date; weekStart?: WeekStart; offsetWeeks?: number },
): Record<MuscleGroup, number> {
  const weekStart = options.weekStart ?? 'monday';
  const start = addCalendarDays(
    startOfWeekFor(options.now, weekStart),
    (options.offsetWeeks ?? 0) * 7,
  );
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return muscleSetsBetween(workouts, start, end);
}

export function volumeBand(sets: number): VolumeBand {
  if (sets <= 0) return 'none';
  if (sets < VOLUME_UNDERTRAINED_BELOW) return 'undertrained';
  if (sets < VOLUME_TARGET_LOW) return 'low';
  if (sets <= VOLUME_TARGET_HIGH) return 'optimal';
  if (sets <= VOLUME_HIGH_ABOVE) return 'elevated';
  return 'high';
}

export const VOLUME_BAND_LABEL: Record<VolumeBand, string> = {
  none: 'No working sets',
  undertrained: 'Undertrained',
  low: 'Below target',
  optimal: 'In target band',
  elevated: 'Above target',
  high: 'High',
};

/* ----------------------------- ACWR ----------------------------- */

export type AcwrBand = 'undertraining' | 'optimal' | 'caution' | 'spike';

export const ACWR_MIN_WEEKS = 4;

export function acwrBand(ratio: number): AcwrBand {
  if (ratio < 0.8) return 'undertraining';
  if (ratio <= 1.3) return 'optimal';
  if (ratio <= 1.5) return 'caution';
  return 'spike';
}

function tonnage(w: VolumeWorkout): number {
  return w.exercises.reduce(
    (total, ex) =>
      total +
      workingSets(ex).reduce((sum, s) => sum + Math.max(0, s.weight) * Math.max(0, s.reps), 0),
    0,
  );
}

function weekTonnage(
  workouts: VolumeWorkout[],
  now: Date,
  weekStart: WeekStart,
  offsetWeeks: number,
): { total: number; sessions: number } {
  const start = addCalendarDays(startOfWeekFor(now, weekStart), offsetWeeks * 7);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  const rows = workouts.filter((w) => inRange(w, start, end));
  return { total: rows.reduce((a, w) => a + tonnage(w), 0), sessions: rows.length };
}

export interface AcwrResult {
  ratio: number | null;
  band: AcwrBand | null;
  acute: number;
  chronic: number;
  available: boolean;
  reason?: string;
}

/**
 * This week's tonnage over the mean tonnage of the trailing four weeks.
 * Unavailable until four complete previous weeks each contain a session.
 */
export function acuteChronicRatio(
  workouts: VolumeWorkout[],
  options: { now: Date; weekStart?: WeekStart },
): AcwrResult {
  const weekStart = options.weekStart ?? 'monday';
  const acute = weekTonnage(workouts, options.now, weekStart, 0).total;
  const trailing: number[] = [];
  for (let i = 1; i <= ACWR_MIN_WEEKS; i++) {
    const week = weekTonnage(workouts, options.now, weekStart, -i);
    if (week.sessions === 0) {
      return {
        ratio: null,
        band: null,
        acute,
        chronic: 0,
        available: false,
        reason: `Four full weeks of history are required — week −${i} has no sessions.`,
      };
    }
    trailing.push(week.total);
  }
  const chronic = trailing.reduce((a, b) => a + b, 0) / trailing.length;
  if (chronic <= 0) {
    return {
      ratio: null,
      band: null,
      acute,
      chronic,
      available: false,
      reason: 'Four full weeks of tonnage are required before a ratio can be shown.',
    };
  }
  const ratio = Math.round((acute / chronic) * 100) / 100;
  return { ratio, band: acwrBand(ratio), acute, chronic, available: true };
}

export const ACWR_BAND_LABEL: Record<AcwrBand, string> = {
  undertraining: 'Undertraining',
  optimal: 'Optimal',
  caution: 'Caution',
  spike: 'Spike',
};

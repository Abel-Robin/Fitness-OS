import type { BodyweightEntry } from './types';
import { dayKey } from './week';

/**
 * Strength standards as an estimated-1RM multiple of bodyweight.
 *
 * These are a rough heuristic for orientation, not a ranking, federation
 * classification or comparison with other people. Threshold order is
 * beginner, intermediate, advanced, elite; a value exactly on a threshold
 * lands in the higher band.
 */

export type StandardLift = 'squat' | 'bench' | 'deadlift' | 'press' | 'row';
export type StrengthBand = 'untrained' | 'beginner' | 'intermediate' | 'advanced' | 'elite';

export const STRENGTH_STANDARDS: Record<StandardLift, readonly [number, number, number, number]> = {
  squat: [0.75, 1.25, 1.75, 2.25],
  bench: [0.5, 1.0, 1.5, 2.0],
  deadlift: [1.0, 1.5, 2.0, 2.5],
  press: [0.35, 0.6, 0.9, 1.2],
  row: [0.5, 0.8, 1.1, 1.4],
};

export const STRENGTH_STANDARD_DISCLAIMER =
  'Estimate, not a ranking — a rough bodyweight-multiple heuristic for orientation only.';

export const STANDARD_LIFT_LABEL: Record<StandardLift, string> = {
  squat: 'Back squat',
  bench: 'Bench press',
  deadlift: 'Deadlift',
  press: 'Overhead press',
  row: 'Barbell row',
};

const LIFT_BY_ID: Record<string, StandardLift> = {
  ex_back_squat: 'squat',
  ex_barbell_bench_press: 'bench',
  ex_conventional_deadlift: 'deadlift',
  ex_overhead_barbell_press: 'press',
  ex_barbell_bent_over_row: 'row',
};

const LIFT_BY_NAME: [RegExp, StandardLift][] = [
  [/^back squat$/i, 'squat'],
  [/^barbell bench press$/i, 'bench'],
  [/^conventional deadlift$/i, 'deadlift'],
  [/^overhead barbell press$/i, 'press'],
  [/^barbell bent-over row$/i, 'row'],
];

export function standardLiftFor(exercise: { id: string; name: string }): StandardLift | null {
  if (LIFT_BY_ID[exercise.id]) return LIFT_BY_ID[exercise.id];
  for (const [re, lift] of LIFT_BY_NAME) if (re.test(exercise.name)) return lift;
  return null;
}

export function bandForRatio(lift: StandardLift, ratio: number): StrengthBand {
  const thresholds = STRENGTH_STANDARDS[lift];
  if (ratio >= thresholds[3]) return 'elite';
  if (ratio >= thresholds[2]) return 'advanced';
  if (ratio >= thresholds[1]) return 'intermediate';
  if (ratio >= thresholds[0]) return 'beginner';
  return 'untrained';
}

/** Latest bodyweight entry on or before a calendar date. */
export function bodyweightOnOrBefore(
  entries: Pick<BodyweightEntry, 'kg' | 'date'>[],
  date: string,
): Pick<BodyweightEntry, 'kg' | 'date'> | null {
  const eligible = entries
    .filter((e) => e.date <= date && e.kg > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  return eligible[0] ?? null;
}

export interface StandardResult {
  lift: StandardLift;
  ratio: number;
  band: StrengthBand;
  bodyweightKg: number;
  bodyweightDate: string;
  thresholds: readonly [number, number, number, number];
  disclaimer: string;
}

export type StandardOutcome =
  | { ok: true; result: StandardResult }
  | { ok: false; reason: 'unknown_lift' | 'no_bodyweight' | 'no_estimate'; message: string };

export function strengthStandard(input: {
  exercise: { id: string; name: string };
  estimated1rmKg: number;
  bodyweights: Pick<BodyweightEntry, 'kg' | 'date'>[];
  sessionDate: Date;
}): StandardOutcome {
  const lift = standardLiftFor(input.exercise);
  if (!lift) {
    return { ok: false, reason: 'unknown_lift', message: 'No strength standard for this lift.' };
  }
  if (!(input.estimated1rmKg > 0)) {
    return { ok: false, reason: 'no_estimate', message: 'Log a weighted set to estimate 1RM.' };
  }
  const entry = bodyweightOnOrBefore(input.bodyweights, dayKey(input.sessionDate));
  if (!entry) {
    return {
      ok: false,
      reason: 'no_bodyweight',
      message: 'No bodyweight entry on or before this session date.',
    };
  }
  const ratio = Math.round((input.estimated1rmKg / entry.kg) * 100) / 100;
  return {
    ok: true,
    result: {
      lift,
      ratio,
      band: bandForRatio(lift, ratio),
      bodyweightKg: entry.kg,
      bodyweightDate: entry.date,
      thresholds: STRENGTH_STANDARDS[lift],
      disclaimer: STRENGTH_STANDARD_DISCLAIMER,
    },
  };
}

/** A bodyweight multiple is unitless, so the same ratio displays in both units. */
export function ratioDisplay(ratio: number): string {
  return `${ratio.toFixed(2)}× bodyweight`;
}

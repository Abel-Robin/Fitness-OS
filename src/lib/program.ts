import type { Program, ProgramWeek, ProgressionRule } from './types';

/**
 * Multi-week program prescriptions. Pure maths only: the planner calls these
 * numbers, history is never rewritten, and a deload reduces prescribed sets by
 * 40% (×0.6) in the planner alone.
 */

export const PROGRAM_MIN_WEEKS = 3;
export const PROGRAM_MAX_WEEKS = 12;
export const DELOAD_SETS_MULTIPLIER = 0.6;

export const PROGRESSION_LABEL: Record<ProgressionRule['kind'], string> = {
  linear_percent: 'Linear load increase (%)',
  linear_absolute: 'Linear load increase (kg)',
  add_reps_then_load: 'Add reps, then load',
  percent_wave: 'Percentage wave',
  rpe_target: 'RPE target',
};

export function validateProgramWeeks(weeks: number): { ok: boolean; error?: string } {
  if (!Number.isInteger(weeks) || weeks < PROGRAM_MIN_WEEKS || weeks > PROGRAM_MAX_WEEKS) {
    return {
      ok: false,
      error: `A program must be ${PROGRAM_MIN_WEEKS}–${PROGRAM_MAX_WEEKS} weeks.`,
    };
  }
  return { ok: true };
}

/** Wave multipliers anchored to the configured percentage step. */
export function waveMultipliers(percent: number): number[] {
  const step = Math.max(0, percent) / 100;
  return [1 - step, 1 - step / 2, 1, 1 - step / 2];
}

export function buildProgramWeeks(
  program: Pick<Program, 'weeks' | 'progression' | 'deloadWeek'>,
): ProgramWeek[] {
  const rule = program.progression;
  return Array.from({ length: program.weeks }, (_, i) => {
    const week = i + 1;
    const deload = program.deloadWeek === week;
    let loadMultiplier = 1;
    let loadDeltaKg = 0;
    let repsDelta = 0;
    let targetRpe = 7;

    switch (rule.kind) {
      case 'linear_percent':
        loadMultiplier = 1 + (rule.percent / 100) * i;
        break;
      case 'linear_absolute':
        loadDeltaKg = rule.incrementKg * i;
        break;
      case 'add_reps_then_load': {
        const cycle = Math.max(1, rule.maxReps - 8);
        repsDelta = i % cycle;
        loadDeltaKg = rule.incrementKg * Math.floor(i / cycle);
        break;
      }
      case 'percent_wave': {
        const waves = waveMultipliers(rule.percent);
        loadMultiplier = waves[i % waves.length];
        break;
      }
      case 'rpe_target':
        targetRpe = rule.startRpe + rule.step * i;
        break;
    }

    return {
      week,
      loadMultiplier: Math.round(loadMultiplier * 1000) / 1000,
      loadDeltaKg,
      repsDelta,
      targetRpe: Math.round(targetRpe * 10) / 10,
      deload,
      setsMultiplier: deload ? DELOAD_SETS_MULTIPLIER : 1,
    } as ProgramWeek;
  });
}

export interface PrescribedSet {
  week: number;
  sets: number;
  reps: number;
  loadKg: number | null;
  targetRpe: number;
  deload: boolean;
}

/**
 * Apply one week's prescription to a routine exercise. `baseLoadKg` is null for
 * bodyweight work, in which case percentage/absolute load rules cannot apply.
 */
export function prescribeWeek(input: {
  week: ProgramWeek;
  baseSets: number;
  baseReps: number;
  baseLoadKg: number | null;
}): PrescribedSet {
  const { week } = input;
  const sets = Math.max(1, Math.round(input.baseSets * week.setsMultiplier));
  const reps = Math.max(1, input.baseReps + week.repsDelta);
  const loadKg =
    input.baseLoadKg === null
      ? null
      : Math.round((input.baseLoadKg * week.loadMultiplier + week.loadDeltaKg) * 10) / 10;
  return {
    week: week.week,
    sets,
    reps,
    loadKg,
    targetRpe: week.targetRpe,
    deload: week.deload,
  };
}

/** Weeks after which a session already exists are never regenerated silently. */
export function weeksWithCompletedSessions(sessions: { week: number; status: string }[]): number[] {
  return [...new Set(sessions.filter((s) => s.status === 'completed').map((s) => s.week))].sort(
    (a, b) => a - b,
  );
}

export function editImpact(input: {
  program: Pick<Program, 'weeks' | 'progression' | 'deloadWeek'>;
  completedWeeks: number[];
}): { futureWeeks: number[]; requiresConfirmation: boolean } {
  const latest = input.completedWeeks.length ? Math.max(...input.completedWeeks) : 0;
  const futureWeeks = buildProgramWeeks(input.program)
    .map((w) => w.week)
    .filter((w) => w > latest && !input.completedWeeks.includes(w));
  return { futureWeeks, requiresConfirmation: input.completedWeeks.length > 0 };
}

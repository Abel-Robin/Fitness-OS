/**
 * Lift plateau detection.
 *
 * An exercise is plateaued when the trend of its best estimated 1RM across its
 * last four sessions moved less than 1%. The trend is a least-squares slope, so
 * one anomalous session cannot create or clear a flag. Exercises with fewer
 * than four sessions, or whose most recent session is more than six weeks old,
 * are ignored.
 */

export const PLATEAU_WINDOW = 4;
export const PLATEAU_THRESHOLD_PCT = 1;
export const PLATEAU_MAX_GAP_DAYS = 42;

export interface PlateauSession {
  at: string; // ISO
  best1rm: number;
}

export interface PlateauExerciseInput {
  exerciseId: string;
  name: string;
  sessions: PlateauSession[];
}

export type PlateauStatus = 'plateaued' | 'progressing' | 'insufficient' | 'stale';

export interface PlateauAssessment {
  status: PlateauStatus;
  changePct: number;
  sessionsStalled: number;
  windowSessions: number;
  lastSessionAt: string | null;
}

export function estimateOneRm(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

function slope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  values.forEach((y, i) => {
    num += (i - meanX) * (y - meanY);
    den += (i - meanX) ** 2;
  });
  return den === 0 ? 0 : num / den;
}

/** Sessions after the most recent all-time best, i.e. how long progress has stalled. */
function sessionsStalled(sessions: PlateauSession[]): number {
  let best = -Infinity;
  let bestIndex = 0;
  sessions.forEach((s, i) => {
    if (s.best1rm > best) {
      best = s.best1rm;
      bestIndex = i;
    }
  });
  return sessions.length - 1 - bestIndex;
}

export function assessPlateau(
  input: PlateauExerciseInput,
  now: Date,
  options: { window?: number; thresholdPct?: number; maxGapDays?: number } = {},
): PlateauAssessment {
  const window = options.window ?? PLATEAU_WINDOW;
  const threshold = options.thresholdPct ?? PLATEAU_THRESHOLD_PCT;
  const maxGap = options.maxGapDays ?? PLATEAU_MAX_GAP_DAYS;
  const sessions = [...input.sessions].sort((a, b) => a.at.localeCompare(b.at));
  if (sessions.length < window) {
    return {
      status: 'insufficient',
      changePct: 0,
      sessionsStalled: 0,
      windowSessions: sessions.length,
      lastSessionAt: sessions.length ? sessions[sessions.length - 1].at : null,
    };
  }
  const last = sessions[sessions.length - 1];
  const gapDays = (now.getTime() - new Date(last.at).getTime()) / 86400000;
  if (gapDays > maxGap) {
    return {
      status: 'stale',
      changePct: 0,
      sessionsStalled: 0,
      windowSessions: window,
      lastSessionAt: last.at,
    };
  }
  const slice = sessions.slice(-window);
  const values = slice.map((s) => s.best1rm);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const changePct = mean > 0 ? ((slope(values) * (window - 1)) / mean) * 100 : 0;
  const rounded = Math.round(changePct * 100) / 100;
  return {
    status: Math.abs(rounded) < threshold ? 'plateaued' : 'progressing',
    changePct: rounded,
    sessionsStalled: sessionsStalled(sessions),
    windowSessions: window,
    lastSessionAt: last.at,
  };
}

export interface PlateauEntry {
  exerciseId: string;
  name: string;
  changePct: number;
  sessionsStalled: number;
  lastSessionAt: string;
}

export function plateauWatchlist(
  inputs: PlateauExerciseInput[],
  now: Date,
  options?: { window?: number; thresholdPct?: number; maxGapDays?: number },
): PlateauEntry[] {
  return inputs
    .map((input) => ({ input, assessment: assessPlateau(input, now, options) }))
    .filter((row) => row.assessment.status === 'plateaued')
    .map((row) => ({
      exerciseId: row.input.exerciseId,
      name: row.input.name,
      changePct: row.assessment.changePct,
      sessionsStalled: row.assessment.sessionsStalled,
      lastSessionAt: row.assessment.lastSessionAt ?? '',
    }))
    .sort(
      (a, b) =>
        b.sessionsStalled - a.sessionsStalled ||
        a.changePct - b.changePct ||
        a.name.localeCompare(b.name),
    );
}

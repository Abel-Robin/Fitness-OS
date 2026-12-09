import { addCalendarDays, dayKey } from './week';

/**
 * Goal projections by least-squares regression over the last eight weeks of
 * weekly best values. At least six data points and a positive slope are
 * required; otherwise the caller gets a documented reason instead of a guess.
 */

export const PROJECTION_WINDOW_WEEKS = 8;
export const PROJECTION_MIN_POINTS = 6;

export interface ProjectionPoint {
  /** YYYY-MM-DD of the week (or sample) the value belongs to. */
  date: string;
  value: number;
}

export function linearRegression(points: ProjectionPoint[]): { slope: number; intercept: number } {
  const n = points.length;
  if (n === 0) return { slope: 0, intercept: 0 };
  const xs = points.map((p) => new Date(p.date + 'T00:00:00').getTime() / 86400000);
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = points.reduce((a, p) => a + p.value, 0) / n;
  let num = 0;
  let den = 0;
  points.forEach((p, i) => {
    num += (xs[i] - meanX) * (p.value - meanY);
    den += (xs[i] - meanX) ** 2;
  });
  const slope = den === 0 ? 0 : num / den;
  return { slope, intercept: meanY - slope * meanX };
}

export type ProjectionFailure =
  'not_enough_points' | 'flat_slope' | 'negative_slope' | 'wrong_direction' | 'invalid_target';

export interface ProjectionSuccess {
  ok: true;
  date: string;
  weeksRemaining: number;
  alreadyReached: boolean;
  dataPoints: number;
  windowLabel: string;
  explanation: string;
}

export interface ProjectionFailureResult {
  ok: false;
  reason: ProjectionFailure;
  message: string;
}

export type ProjectionResult = ProjectionSuccess | ProjectionFailureResult;

const MESSAGES: Record<ProjectionFailure, string> = {
  not_enough_points: 'At least six weeks of data are needed before a date can be projected.',
  flat_slope: 'Progress has been flat over the recent window, so no date can be projected.',
  negative_slope: 'The recent trend is downward, so a completion date would be misleading.',
  wrong_direction: 'The recent trend is moving away from this target, so no date can be projected.',
  invalid_target: 'Set a target higher than zero to project a date.',
};

const DAY_MS = 86400000;

export function projectTarget(input: {
  points: ProjectionPoint[];
  target: number;
  now: Date;
  windowWeeks?: number;
  higherIsBetter?: boolean;
}): ProjectionResult {
  if (!(input.target > 0))
    return { ok: false, reason: 'invalid_target', message: MESSAGES.invalid_target };
  const windowWeeks = input.windowWeeks ?? PROJECTION_WINDOW_WEEKS;
  const nowMs = input.now.getTime();
  const cutoff = nowMs - windowWeeks * 7 * DAY_MS;
  const series = [...input.points]
    .filter((p) => {
      const t = new Date(p.date + 'T00:00:00').getTime();
      return t >= cutoff && t <= nowMs;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  if (series.length < PROJECTION_MIN_POINTS) {
    return { ok: false, reason: 'not_enough_points', message: MESSAGES.not_enough_points };
  }
  const { slope } = linearRegression(series);
  const latest = series[series.length - 1].value;
  const higherIsBetter = input.higherIsBetter ?? true;
  const direction = higherIsBetter ? 1 : -1;
  if (direction * (latest - input.target) >= 0) {
    return {
      ok: true,
      date: dayKey(input.now),
      weeksRemaining: 0,
      alreadyReached: true,
      dataPoints: series.length,
      windowLabel: `${series.length} points across the last ${windowWeeks} weeks`,
      explanation: `Target already reached — based on ${series.length} weekly bests.`,
    };
  }
  if (slope === 0) return { ok: false, reason: 'flat_slope', message: MESSAGES.flat_slope };
  if (direction * slope < 0) {
    return {
      ok: false,
      reason: higherIsBetter ? 'negative_slope' : 'wrong_direction',
      message: higherIsBetter ? MESSAGES.negative_slope : MESSAGES.wrong_direction,
    };
  }
  const remaining = (input.target - latest) / slope;
  const weeksRemaining = Math.ceil(remaining / 7);
  const date = dayKey(addCalendarDays(input.now, Math.ceil(remaining)));
  return {
    ok: true,
    date,
    weeksRemaining,
    alreadyReached: false,
    dataPoints: series.length,
    windowLabel: `${series.length} weekly bests over the last ${windowWeeks} weeks`,
    explanation: `Projected from ${series.length} weekly bests across the last ${windowWeeks} weeks.`,
  };
}

/** Weekly best (highest) value per calendar week, using the shared week start. */
export function weeklyBests(
  samples: { at: Date; value: number }[],
  weekStarts: (date: Date) => Date,
): ProjectionPoint[] {
  const map = new Map<string, number>();
  samples.forEach((s) => {
    const key = dayKey(weekStarts(s.at));
    map.set(key, Math.max(map.get(key) ?? -Infinity, s.value));
  });
  return [...map.entries()]
    .map(([date, value]) => ({ date, value }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

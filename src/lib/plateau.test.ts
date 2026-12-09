import { describe, expect, it } from 'vitest';
import { assessPlateau, plateauWatchlist, type PlateauExerciseInput } from './plateau';

const now = new Date(2026, 1, 1, 12, 0, 0); // 1 Feb 2026

function input(bests: number[], end = now): PlateauExerciseInput {
  return {
    exerciseId: 'ex_bench',
    name: 'Bench',
    sessions: bests.map((best1rm, i) => {
      const at = new Date(end);
      at.setDate(at.getDate() - (bests.length - 1 - i) * 7);
      return { at: at.toISOString(), best1rm };
    }),
  };
}

describe('plateau detection', () => {
  it('flags exactly four flat sessions and five flat sessions', () => {
    expect(assessPlateau(input([100, 100, 100, 100]), now).status).toBe('plateaued');
    expect(assessPlateau(input([100, 100, 100, 100, 100]), now).status).toBe('plateaued');
  });

  it('does not flag a clear upward trend', () => {
    // slope = 1 per session; mean = 101.5; (1 × 3) / 101.5 = 2.96%.
    const result = assessPlateau(input([100, 101, 102, 103]), now);
    expect(result.changePct).toBe(2.96);
    expect(result.status).toBe('progressing');
  });

  it('needs four sessions and ignores a stale exercise', () => {
    expect(assessPlateau(input([100, 100, 100]), now).status).toBe('insufficient');
    const staleEnd = new Date(now.getTime() - 50 * 86400000);
    expect(assessPlateau(input([100, 100, 100, 100], staleEnd), now).status).toBe('stale');
  });

  it('is not fooled by one anomalous session', () => {
    // [100,100,100,140]: slope 12, change 12×3/110 = 32.7% → progressing, not flagged.
    expect(assessPlateau(input([100, 100, 100, 140]), now).status).toBe('progressing');
    // [140,100,100,100]: slope −12 → a single early spike cannot create a flag either.
    expect(assessPlateau(input([140, 100, 100, 100]), now).status).toBe('progressing');
    expect(assessPlateau(input([100, 100, 100, 100]), now).sessionsStalled).toBe(3);
  });

  it('ranks the watchlist by sessions stalled', () => {
    const a = input([100, 100, 100, 100]);
    const b: PlateauExerciseInput = {
      ...input([100, 100, 100, 100]),
      exerciseId: 'ex_squat',
      name: 'Squat',
      // 100 → 100.2 then flat: best lands on session 2, so two sessions stalled.
      sessions: input([100, 100.2, 100, 100]).sessions,
    };
    const list = plateauWatchlist([b, a], now);
    // Bench never improved (3 sessions stalled); squat's best is one session in (2).
    expect(list.map((e) => e.exerciseId)).toEqual(['ex_bench', 'ex_squat']);
    expect(list.map((e) => e.sessionsStalled)).toEqual([3, 2]);
  });

  it('hides itself with an empty list', () => {
    expect(plateauWatchlist([], now)).toEqual([]);
    expect(plateauWatchlist([input([100, 101, 102, 103])], now)).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { linearRegression, projectTarget, type ProjectionPoint } from './projection';

const now = new Date(2026, 1, 16, 12, 0, 0); // 16 Feb 2026

function weekly(values: number[], startKey = '2026-01-05'): ProjectionPoint[] {
  const start = new Date(startKey + 'T00:00:00');
  return values.map((value, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i * 7);
    return {
      date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      value,
    };
  });
}

describe('goal projections', () => {
  it('projects a perfect linear series to an exact date', () => {
    // Weekly bests 100…105 from 5 Jan: +1 per week = 1/7 per day. Latest 105
    // on 9 Feb; target 110 needs 5 more weeks → 23 Mar 2026.
    const result = projectTarget({
      points: weekly([100, 101, 102, 103, 104, 105]),
      target: 110,
      now,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.date).toBe('2026-03-23');
    expect(result.weeksRemaining).toBe(5);
    expect(result.dataPoints).toBe(6);
    expect(result.explanation).toContain('6 weekly bests');
  });

  it('refuses to guess with too few points, a flat slope or a negative slope', () => {
    expect(
      projectTarget({ points: weekly([100, 101, 102, 103, 104]), target: 110, now }),
    ).toMatchObject({
      ok: false,
      reason: 'not_enough_points',
    });
    expect(
      projectTarget({ points: weekly([100, 100, 100, 100, 100, 100]), target: 110, now }),
    ).toMatchObject({
      ok: false,
      reason: 'flat_slope',
    });
    expect(
      projectTarget({ points: weekly([105, 104, 103, 102, 101, 100]), target: 110, now }),
    ).toMatchObject({
      ok: false,
      reason: 'negative_slope',
    });
  });

  it('returns today when the target is already met and recomputes for a new target', () => {
    const already = projectTarget({
      points: weekly([100, 101, 102, 103, 104, 105]),
      target: 100,
      now,
    });
    expect(already.ok).toBe(true);
    if (!already.ok) return;
    expect(already.alreadyReached).toBe(true);
    expect(already.date).toBe('2026-02-16');

    const first = projectTarget({
      points: weekly([100, 101, 102, 103, 104, 105]),
      target: 110,
      now,
    });
    const second = projectTarget({
      points: weekly([100, 101, 102, 103, 104, 105]),
      target: 120,
      now,
    });
    if (!first.ok || !second.ok) throw new Error('expected projections');
    expect(first.date).toBe('2026-03-23');
    // 120 − 105 = 15 weeks → 105 days → 1 Jun 2026.
    expect(second.date).toBe('2026-06-01');
  });

  it('computes the least-squares line from hand-checked points', () => {
    const regression = linearRegression([
      { date: '2026-01-01', value: 0 },
      { date: '2026-01-02', value: 2 },
      { date: '2026-01-03', value: 4 },
    ]);
    expect(regression.slope).toBe(2);
  });
});

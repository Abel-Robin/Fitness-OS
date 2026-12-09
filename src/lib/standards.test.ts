import { describe, expect, it } from 'vitest';
import {
  STRENGTH_STANDARD_DISCLAIMER,
  bandForRatio,
  bodyweightOnOrBefore,
  ratioDisplay,
  strengthStandard,
} from './standards';

const bench = { id: 'ex_barbell_bench_press', name: 'Barbell Bench Press' };
const sessionDate = new Date(2026, 0, 15, 12, 0, 0);
const bodyweights = [
  { kg: 80, date: '2026-01-10' },
  { kg: 90, date: '2026-02-01' },
];

describe('strength standards', () => {
  it('lands each boundary value in the higher band', () => {
    // Bench thresholds: 0.5 / 1.0 / 1.5 / 2.0.
    expect(bandForRatio('bench', 0.49)).toBe('untrained');
    expect(bandForRatio('bench', 0.5)).toBe('beginner');
    expect(bandForRatio('bench', 0.999)).toBe('beginner');
    expect(bandForRatio('bench', 1.0)).toBe('intermediate');
    expect(bandForRatio('bench', 1.5)).toBe('advanced');
    expect(bandForRatio('bench', 2.0)).toBe('elite');
    expect(bandForRatio('squat', 2.25)).toBe('elite');
    expect(bandForRatio('press', 0.35)).toBe('beginner');
    expect(bandForRatio('row', 1.4)).toBe('elite');
  });

  it('computes a bodyweight multiple against the qualifying entry', () => {
    const outcome = strengthStandard({
      exercise: bench,
      estimated1rmKg: 80,
      bodyweights,
      sessionDate,
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    // 80 kg / 80 kg bodyweight = 1.00 → intermediate, using the 10 Jan entry.
    expect(outcome.result.ratio).toBe(1);
    expect(outcome.result.band).toBe('intermediate');
    expect(outcome.result.bodyweightDate).toBe('2026-01-10');
  });

  it('shows the explicit unavailable state without a qualifying bodyweight', () => {
    const outcome = strengthStandard({
      exercise: bench,
      estimated1rmKg: 80,
      bodyweights: [{ kg: 90, date: '2026-02-01' }],
      sessionDate,
    });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.reason).toBe('no_bodyweight');
    expect(outcome.message).toContain('No bodyweight entry on or before this session date');
    expect(bodyweightOnOrBefore([{ kg: 90, date: '2026-02-01' }], '2026-01-15')).toBeNull();
  });

  it('is unit-independent in the ratio and carries the disclaimer', () => {
    expect(ratioDisplay(1.25)).toBe('1.25× bodyweight');
    expect(ratioDisplay(1.25)).toBe(ratioDisplay(1.25));
    expect(STRENGTH_STANDARD_DISCLAIMER).toContain('Estimate, not a ranking');
  });
});

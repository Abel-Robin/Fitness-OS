import { describe, expect, it } from 'vitest';
import {
  buildProgramWeeks,
  editImpact,
  prescribeWeek,
  validateProgramWeeks,
  waveMultipliers,
} from './program';

const base = { weeks: 4, deloadWeek: null };

describe('program progression rules', () => {
  it('applies a linear percentage increase', () => {
    const weeks = buildProgramWeeks({
      ...base,
      progression: { kind: 'linear_percent', percent: 10 },
    });
    expect(weeks.map((w) => w.loadMultiplier)).toEqual([1, 1.1, 1.2, 1.3]);
    const prescribed = prescribeWeek({ week: weeks[1], baseSets: 5, baseReps: 5, baseLoadKg: 100 });
    expect(prescribed.loadKg).toBe(110);
    expect(prescribed.sets).toBe(5);
    expect(prescribed.reps).toBe(5);
  });

  it('applies an absolute increment', () => {
    const weeks = buildProgramWeeks({
      ...base,
      progression: { kind: 'linear_absolute', incrementKg: 2.5 },
    });
    expect(weeks.map((w) => w.loadDeltaKg)).toEqual([0, 2.5, 5, 7.5]);
    expect(
      prescribeWeek({ week: weeks[2], baseSets: 5, baseReps: 5, baseLoadKg: 100 }).loadKg,
    ).toBe(105);
  });

  it('adds reps first, then load', () => {
    const weeks = buildProgramWeeks({
      ...base,
      progression: { kind: 'add_reps_then_load', maxReps: 12, incrementKg: 5 },
    });
    // cycle = 12 − 8 = 4: reps +0,+1,+2,+3 then reset with +5 kg.
    expect(weeks.map((w) => w.repsDelta)).toEqual([0, 1, 2, 3]);
    const long = buildProgramWeeks({
      weeks: 5,
      deloadWeek: null,
      progression: { kind: 'add_reps_then_load', maxReps: 12, incrementKg: 5 },
    });
    expect(long.map((w) => w.repsDelta)).toEqual([0, 1, 2, 3, 0]);
    expect(long.map((w) => w.loadDeltaKg)).toEqual([0, 0, 0, 0, 5]);
  });

  it('waves percentages around the base load', () => {
    expect(waveMultipliers(10)).toEqual([0.9, 0.95, 1, 0.95]);
    const weeks = buildProgramWeeks({
      ...base,
      progression: { kind: 'percent_wave', percent: 10 },
    });
    expect(weeks.map((w) => w.loadMultiplier)).toEqual([0.9, 0.95, 1, 0.95]);
  });

  it('steps a target RPE', () => {
    const weeks = buildProgramWeeks({
      ...base,
      progression: { kind: 'rpe_target', startRpe: 6.5, step: 0.5 },
    });
    expect(weeks.map((w) => w.targetRpe)).toEqual([6.5, 7, 7.5, 8]);
  });

  it('reduces deload sets by exactly 40% and only in the planner', () => {
    const weeks = buildProgramWeeks({
      weeks: 4,
      deloadWeek: 3,
      progression: { kind: 'linear_percent', percent: 5 },
    });
    const deload = prescribeWeek({ week: weeks[2], baseSets: 5, baseReps: 5, baseLoadKg: 100 });
    expect(deload.deload).toBe(true);
    expect(deload.sets).toBe(3); // 5 × 0.6 = 3, a 40% reduction
    expect(deload.reps).toBe(5);
    expect(prescribeWeek({ week: weeks[1], baseSets: 5, baseReps: 5, baseLoadKg: 100 }).sets).toBe(
      5,
    );
  });

  it('validates the block length and describes edit impact', () => {
    expect(validateProgramWeeks(2).ok).toBe(false);
    expect(validateProgramWeeks(3).ok).toBe(true);
    expect(validateProgramWeeks(13).ok).toBe(false);
    const impact = editImpact({
      program: { ...base, progression: { kind: 'linear_percent', percent: 5 } },
      completedWeeks: [1, 2],
    });
    expect(impact.requiresConfirmation).toBe(true);
    expect(impact.futureWeeks).toEqual([3, 4]);
    expect(
      editImpact({
        program: { ...base, progression: { kind: 'linear_percent', percent: 5 } },
        completedWeeks: [],
      }),
    ).toEqual({ futureWeeks: [1, 2, 3, 4], requiresConfirmation: false });
  });
});

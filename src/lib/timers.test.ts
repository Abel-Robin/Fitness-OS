import { describe, expect, it } from 'vitest';
import {
  INTERVAL_CAP_SEC,
  advanceSuperset,
  amrapStatus,
  completeAmrap,
  createSupersetRound,
  dueMinutes,
  elapsedMinutes,
  intervalComplete,
  intervalRemainingSec,
  isLastInRound,
  restFiresAfter,
  restoreSuperset,
  serialiseSuperset,
  startInterval,
} from './timers';

describe('superset rounds', () => {
  it('fires rest only after the final exercise of the round', () => {
    let state = createSupersetRound(3);
    expect(restFiresAfter(state)).toBe(false);
    state = advanceSuperset(state);
    expect(restFiresAfter(state)).toBe(false);
    state = advanceSuperset(state);
    expect(isLastInRound(state)).toBe(true);
    expect(restFiresAfter(state)).toBe(true);
    // The round then cycles back to the first exercise.
    expect(advanceSuperset(state).position).toBe(0);
  });

  it('restores the position in the round after a reload', () => {
    const state = advanceSuperset(createSupersetRound(4));
    expect(restoreSuperset(serialiseSuperset(state))).toEqual(state);
    expect(restoreSuperset('{"roundLength":4,"position":9}')).toBeNull();
    expect(restoreSuperset('{"roundLength":1,"position":0}')).toBeNull();
    expect(restoreSuperset('not json')).toBeNull();
  });

  it('rejects rounds outside 2–4 exercises', () => {
    expect(() => createSupersetRound(1)).toThrow('A superset needs 2 to 4 exercises.');
    expect(() => createSupersetRound(5)).toThrow('A superset needs 2 to 4 exercises.');
  });
});

describe('EMOM clock', () => {
  const start = new Date(2026, 0, 10, 18, 0, 0).getTime();

  it('fires each minute boundary exactly once across a clock jump', () => {
    const clock = startInterval(start, 600);
    const now = start + 3 * 60000 + 42000; // 3 minutes 42 seconds later
    expect(elapsedMinutes(clock, now)).toBe(3);
    expect(dueMinutes(clock, now, 0)).toEqual([1, 2, 3]);
    // After advancing the cursor, no boundary fires again.
    expect(dueMinutes(clock, now, 3)).toEqual([]);
  });

  it('is capped at sixty minutes and completes at the cap', () => {
    const clock = startInterval(start, 24 * 3600);
    expect(clock.capSec).toBe(INTERVAL_CAP_SEC);
    const long = startInterval(start, 120);
    expect(intervalComplete(long, start + 119000)).toBe(false);
    expect(intervalComplete(long, start + 120000)).toBe(true);
    expect(intervalRemainingSec(long, start + 60000)).toBe(60);
    expect(elapsedMinutes(long, start + 999000)).toBe(2);
  });
});

describe('AMRAP', () => {
  it('records rounds plus partial reps and completes at the cap', () => {
    const start = new Date(2026, 0, 10, 18, 0, 0).getTime();
    const clock = startInterval(start, 300);
    const mid = amrapStatus(clock, start + 120000, { rounds: 3, partialReps: 4 });
    expect(mid.complete).toBe(false);
    expect(mid.remainingSec).toBe(180);
    const done = amrapStatus(clock, start + 300000, { rounds: 5, partialReps: 7 });
    expect(done.complete).toBe(true);
    expect(completeAmrap({ rounds: 5, partialReps: 7 })).toEqual({
      rounds: 5,
      partialReps: 7,
      totalReps: 12,
    });
  });
});

/**
 * Timer state machines for supersets, EMOM and AMRAP.
 *
 * Everything is expressed as pure transitions over an injected `now`, so the
 * component only ticks a clock and the behaviour is testable under frozen time.
 */

export interface SupersetRound {
  roundLength: number;
  position: number; // 0-based index inside the round
}

export function createSupersetRound(roundLength: number): SupersetRound {
  if (roundLength < 2 || roundLength > 4) {
    throw new Error('A superset needs 2 to 4 exercises.');
  }
  return { roundLength, position: 0 };
}

export function isLastInRound(state: SupersetRound): boolean {
  return state.position === state.roundLength - 1;
}

/** Rest only fires after the final exercise of the round. */
export function restFiresAfter(state: SupersetRound): boolean {
  return isLastInRound(state);
}

export function advanceSuperset(state: SupersetRound): SupersetRound {
  const next = (state.position + 1) % state.roundLength;
  return { ...state, position: next };
}

export function supersetProgress(state: SupersetRound): string {
  return `${state.position + 1} of ${state.roundLength}`;
}

/** Serialise for reload recovery; validates on the way back in. */
export function serialiseSuperset(state: SupersetRound): string {
  return JSON.stringify({ roundLength: state.roundLength, position: state.position });
}

export function restoreSuperset(raw: string): SupersetRound | null {
  try {
    const parsed = JSON.parse(raw) as { roundLength?: number; position?: number };
    if (
      typeof parsed.roundLength !== 'number' ||
      parsed.roundLength < 2 ||
      parsed.roundLength > 4 ||
      typeof parsed.position !== 'number' ||
      parsed.position < 0 ||
      parsed.position >= parsed.roundLength
    ) {
      return null;
    }
    return { roundLength: parsed.roundLength, position: parsed.position };
  } catch {
    return null;
  }
}

/* ------------------------------- EMOM ------------------------------- */

export const INTERVAL_CAP_SEC = 60 * 60;

export interface IntervalClock {
  startedAt: number; // epoch ms
  capSec: number;
}

export function startInterval(now: number, capSec = INTERVAL_CAP_SEC): IntervalClock {
  return { startedAt: now, capSec: Math.min(Math.max(1, capSec), INTERVAL_CAP_SEC) };
}

/** Whole minutes elapsed, clamped to the cap. */
export function elapsedMinutes(clock: IntervalClock, now: number): number {
  const secs = Math.max(0, (now - clock.startedAt) / 1000);
  return Math.min(Math.floor(secs / 60), Math.floor(clock.capSec / 60));
}

export function intervalRemainingSec(clock: IntervalClock, now: number): number {
  return Math.max(0, clock.capSec - Math.floor((now - clock.startedAt) / 1000));
}

/**
 * Minute boundaries crossed since `lastFired`. Returns one entry per boundary,
 * so a clock jump of several minutes still fires each minute exactly once when
 * the consumer advances the cursor.
 */
export function dueMinutes(clock: IntervalClock, now: number, lastFired: number): number[] {
  const current = elapsedMinutes(clock, now);
  const out: number[] = [];
  for (let m = lastFired + 1; m <= current; m++) out.push(m);
  return out;
}

export function intervalComplete(clock: IntervalClock, now: number): boolean {
  return now - clock.startedAt >= clock.capSec * 1000;
}

/* ------------------------------- AMRAP ------------------------------- */

export interface AmrapState {
  rounds: number;
  partialReps: number;
}

export function amrapStatus(
  clock: IntervalClock,
  now: number,
  state: AmrapState,
): { remainingSec: number; complete: boolean; rounds: number; partialReps: number } {
  const complete = intervalComplete(clock, now);
  return {
    remainingSec: intervalRemainingSec(clock, now),
    complete,
    rounds: state.rounds,
    partialReps: state.partialReps,
  };
}

export function completeAmrap(state: AmrapState): {
  rounds: number;
  partialReps: number;
  totalReps: number;
} {
  return {
    rounds: state.rounds,
    partialReps: state.partialReps,
    totalReps: state.rounds + state.partialReps,
  };
}

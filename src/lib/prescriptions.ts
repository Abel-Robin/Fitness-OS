import type { RoutineExercise, WorkoutSet } from './types';

/**
 * Per-set prescriptions: tempo, target RPE and a per-set rest override.
 * Every field is optional and defaults to "unchanged", so sets written before
 * these fields existed behave exactly as they did.
 */

export interface TempoResult {
  ok: boolean;
  value?: string;
  error?: string;
}

/** Four digits: eccentric, pause, concentric, pause. 0 is a valid digit. */
export function validateTempo(input: string): TempoResult {
  const value = input.trim();
  if (!value) return { ok: false, error: 'Tempo cannot be empty.' };
  if (!/^\d{4}$/.test(value)) {
    return { ok: false, error: 'Tempo must be four digits, e.g. 3010 (seconds per phase).' };
  }
  return { ok: true, value };
}

export function formatTempo(value: string | undefined): string {
  return value ? value.split('').join('-') : '—';
}

export function validateTargetRpe(input: number): { ok: boolean; error?: string } {
  if (!Number.isFinite(input) || input < 1 || input > 10) {
    return { ok: false, error: 'Target RPE must be between 1 and 10.' };
  }
  return { ok: true };
}

/** 0 is a real override (immediate next set), distinct from "no override". */
export function validateRestOverride(input: number): { ok: boolean; error?: string } {
  if (!Number.isFinite(input) || input < 0 || input > 900) {
    return { ok: false, error: 'Rest override must be between 0 and 900 seconds.' };
  }
  return { ok: true };
}

export function resolveRestSec(set: Pick<WorkoutSet, 'restSec'>, fallbackSec: number): number {
  return typeof set.restSec === 'number' ? set.restSec : fallbackSec;
}

export function hasRestOverride(set: Pick<WorkoutSet, 'restSec'>): boolean {
  return typeof set.restSec === 'number';
}

/** Copy a set for a repeated workout, preserving every prescription field. */
export function copySetPrescription(
  source: Pick<WorkoutSet, 'weight' | 'reps' | 'type' | 'tempo' | 'targetRpe' | 'restSec'>,
): Pick<WorkoutSet, 'weight' | 'reps' | 'type' | 'tempo' | 'targetRpe' | 'restSec'> {
  return {
    weight: source.weight,
    reps: source.reps,
    type: source.type,
    ...(source.tempo ? { tempo: source.tempo } : {}),
    ...(typeof source.targetRpe === 'number' ? { targetRpe: source.targetRpe } : {}),
    ...(typeof source.restSec === 'number' ? { restSec: source.restSec } : {}),
  };
}

export type PrescriptionSource = Pick<
  RoutineExercise,
  'targetSets' | 'targetRepsMin' | 'targetRepsMax' | 'tempo' | 'targetRpe'
>;

/** Prescription values copied onto a freshly loaded set (all optional). */
export function prescriptionForSet(source: PrescriptionSource): {
  tempo?: string;
  targetRpe?: number;
} {
  return {
    ...(source.tempo ? { tempo: source.tempo } : {}),
    ...(typeof source.targetRpe === 'number' ? { targetRpe: source.targetRpe } : {}),
  };
}

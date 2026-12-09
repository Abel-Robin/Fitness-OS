import type { Equipment, Exercise, PainFlag, PainSeverity } from './types';
import { movementPattern, profileSatisfies, requiredEquipment } from './equipment';

/**
 * Pain flags and injury-aware substitution.
 *
 * A flag excludes its exercise from suggestions, generators and substitutions
 * while active. Mild and moderate flags expire automatically after fourteen
 * days. A severe flag stays excluded after expiry until the user explicitly
 * re-enables it, which is the documented difference between severities.
 */

export const PAIN_FLAG_DAYS = 14;

export const PAIN_SEVERITY_LABEL: Record<PainSeverity, string> = {
  mild: 'Mild',
  moderate: 'Moderate',
  severe: 'Severe',
};

export function painExpiry(createdAt: string, days = PAIN_FLAG_DAYS): string {
  const d = new Date(createdAt);
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

export function isPainActive(flag: PainFlag, now: Date): boolean {
  if (flag.revokedAt) return false;
  if (flag.clearedAt) return false;
  const nowMs = now.getTime();
  if (nowMs < new Date(flag.expiresAt).getTime()) return true;
  // Expired: severe flags require explicit re-enablement to stop excluding.
  return flag.severity === 'severe';
}

export function activeFlags(flags: PainFlag[], now: Date): PainFlag[] {
  return flags.filter((f) => isPainActive(f, now));
}

export function flaggedExerciseIds(flags: PainFlag[], now: Date): Set<string> {
  return new Set(activeFlags(flags, now).map((f) => f.exerciseId));
}

export function isExerciseFlagged(flags: PainFlag[], exerciseId: string, now: Date): boolean {
  return activeFlags(flags, now).some((f) => f.exerciseId === exerciseId);
}

export interface SubstitutionCandidate {
  exercise: Exercise;
  reasons: string[];
  score: number;
}

/**
 * Rank alternatives by primary muscle group (3), then equipment match (2),
 * then movement pattern (1). Excluded exercises never appear. Ties break by
 * name so the ranking is deterministic.
 */
export function rankSubstitutes(input: {
  source: Exercise;
  candidates: Exercise[];
  flags: PainFlag[];
  equipmentTags: Equipment[];
  now: Date;
  limit?: number;
}): SubstitutionCandidate[] {
  const banned = flaggedExerciseIds(input.flags, input.now);
  const pattern = movementPattern(input.source);
  const rows: SubstitutionCandidate[] = [];
  input.candidates.forEach((ex) => {
    if (ex.id === input.source.id || banned.has(ex.id)) return;
    if (!profileSatisfies(requiredEquipment(ex), input.equipmentTags)) return;
    let score = 0;
    const reasons: string[] = [];
    if (ex.muscleGroup === input.source.muscleGroup) {
      score += 3;
      reasons.push(`Same primary muscle (${ex.muscleGroup})`);
    }
    if (ex.equipment === input.source.equipment) {
      score += 2;
      reasons.push(`Same equipment (${ex.equipment})`);
    }
    const exPattern = movementPattern(ex);
    if (exPattern === pattern) {
      score += 1;
      reasons.push(`Same movement pattern (${pattern})`);
    }
    if (score === 0) return;
    rows.push({ exercise: ex, reasons, score });
  });
  return rows
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.exercise.name.localeCompare(b.exercise.name) ||
        a.exercise.id.localeCompare(b.exercise.id),
    )
    .slice(0, input.limit ?? 5);
}

import { EQUIPMENT, type Equipment, type Exercise } from './types';

/**
 * Equipment requirements derived from the existing seed.
 *
 * Every exercise needs at least the tag it was seeded with. A small documented
 * set of movements physically needs a second piece of kit as well (a bar to
 * hang from, parallel bars to dip on); those are listed here rather than
 * guessed from names at runtime.
 */
const SECOND_PIECE: Record<string, Equipment[]> = {
  ex_pull_up: ['Barbell'],
  ex_hanging_leg_raise: ['Barbell'],
  ex_dips_chest_bias: ['Machine'],
};

export function requiredEquipment(exercise: Exercise): Equipment[] {
  const extra = SECOND_PIECE[exercise.id] ?? [];
  return [...new Set<Equipment>([exercise.equipment, ...extra])];
}

/** True when the profile provides every piece the exercise needs. */
export function profileSatisfies(required: Equipment[], tags: Equipment[]): boolean {
  if (!tags.length) return true; // unknown/empty profile falls back to everything
  return required.every((tag) => tags.includes(tag));
}

export function exerciseAvailable(exercise: Exercise, tags: Equipment[]): boolean {
  return profileSatisfies(requiredEquipment(exercise), tags);
}

export function filterExercisesForEquipment(exercises: Exercise[], tags: Equipment[]): Exercise[] {
  return exercises.filter((ex) => exerciseAvailable(ex, tags));
}

export function isEquipmentTag(value: unknown): value is Equipment {
  return typeof value === 'string' && (EQUIPMENT as readonly string[]).includes(value);
}

/** Reject unknown tags instead of silently dropping them. */
export function assertEquipmentTags(tags: unknown[]): Equipment[] {
  const unknown = tags.filter((t) => !isEquipmentTag(t));
  if (unknown.length) {
    throw new Error(`Unknown equipment tag: ${unknown.map((t) => String(t)).join(', ')}`);
  }
  return tags as Equipment[];
}

export type MovementPattern =
  'squat' | 'hinge' | 'push' | 'pull' | 'lunge' | 'curl' | 'raise' | 'core' | 'carry' | 'other';

const PATTERN_RULES: [RegExp, MovementPattern][] = [
  [/squat/i, 'squat'],
  [/(deadlift|good morning|hip thrust|kickback|swing|hinge)/i, 'hinge'],
  [/(lunge|step-up|split squat)/i, 'lunge'],
  [/(bench|press|dip|push-up|pushdown|extension|thruster)/i, 'push'],
  [/(row|pulldown|pull-up|pullup|face pull|pulldown|shrug)/i, 'pull'],
  [/curl/i, 'curl'],
  [/(raise|fly|flye|abduction)/i, 'raise'],
  [/(plank|crunch|rollout|twist|dead bug|leg raise)/i, 'core'],
  [/carry/i, 'carry'],
];

export function movementPattern(exercise: Pick<Exercise, 'name'>): MovementPattern {
  for (const [re, pattern] of PATTERN_RULES) {
    if (re.test(exercise.name)) return pattern;
  }
  return 'other';
}

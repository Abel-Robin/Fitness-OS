import type { Equipment, Exercise, MuscleGroup } from './types';
import { createRng } from './prng';
import { exerciseAvailable } from './equipment';

/**
 * Deterministic routine generator. The PRNG is seeded from the input tuple, so
 * identical inputs always produce byte-identical output. Flagged exercises and
 * unavailable equipment are excluded; generated weekly volume per muscle group
 * stays inside the 10–20 set band whenever the chosen split allows it.
 */

export type GeneratorGoal = 'strength' | 'hypertrophy' | 'general' | 'fatloss';
export type GeneratorExperience = 'beginner' | 'intermediate' | 'advanced';

export interface GeneratorInput {
  daysPerWeek: number;
  goal: GeneratorGoal;
  experience: GeneratorExperience;
  equipmentTags: Equipment[];
  sessionMinutes: number;
  exercises: Exercise[];
  flaggedExerciseIds?: string[];
}

export interface GeneratedExercise {
  exerciseId: string;
  name: string;
  muscleGroup: MuscleGroup;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSec: number;
}

export interface GeneratedDay {
  index: number;
  name: string;
  focus: string[];
  exercises: GeneratedExercise[];
  estimatedMinutes: number;
  explanation: string;
}

export interface GeneratedProgram {
  splitName: string;
  days: GeneratedDay[];
  weeklyVolume: Record<string, number>;
  volumeWarnings: string[];
}

export type GeneratorResult =
  { ok: true; program: GeneratedProgram } | { ok: false; error: string };

interface TemplateDay {
  name: string;
  groups: MuscleGroup[];
}

const TEMPLATES: Record<number, { splitName: string; days: TemplateDay[] }> = {
  2: {
    splitName: 'Two-day full body',
    days: [
      { name: 'Full body A', groups: ['Quadriceps', 'Chest', 'Back', 'Abs'] },
      { name: 'Full body B', groups: ['Hamstrings', 'Shoulders', 'Back', 'Glutes'] },
    ],
  },
  3: {
    splitName: 'Three-day push / pull / legs',
    days: [
      { name: 'Push', groups: ['Chest', 'Shoulders', 'Triceps'] },
      { name: 'Pull', groups: ['Back', 'Biceps', 'Forearms'] },
      { name: 'Legs', groups: ['Quadriceps', 'Hamstrings', 'Glutes', 'Calves'] },
    ],
  },
  4: {
    splitName: 'Four-day upper / lower',
    days: [
      { name: 'Upper A', groups: ['Chest', 'Back', 'Shoulders', 'Triceps'] },
      { name: 'Lower A', groups: ['Quadriceps', 'Hamstrings', 'Glutes', 'Abs'] },
      { name: 'Upper B', groups: ['Back', 'Chest', 'Biceps', 'Shoulders'] },
      { name: 'Lower B', groups: ['Hamstrings', 'Quadriceps', 'Calves', 'Glutes'] },
    ],
  },
  5: {
    splitName: 'Five-day push / pull / legs + upper / lower',
    days: [
      { name: 'Push', groups: ['Chest', 'Shoulders', 'Triceps'] },
      { name: 'Pull', groups: ['Back', 'Biceps'] },
      { name: 'Legs', groups: ['Quadriceps', 'Hamstrings', 'Glutes'] },
      { name: 'Upper', groups: ['Chest', 'Back', 'Shoulders'] },
      { name: 'Lower', groups: ['Quadriceps', 'Hamstrings', 'Calves'] },
    ],
  },
  6: {
    splitName: 'Six-day push / pull / legs twice',
    days: [
      { name: 'Push A', groups: ['Chest', 'Shoulders', 'Triceps'] },
      { name: 'Pull A', groups: ['Back', 'Biceps'] },
      { name: 'Legs A', groups: ['Quadriceps', 'Hamstrings', 'Glutes'] },
      { name: 'Push B', groups: ['Shoulders', 'Chest', 'Triceps'] },
      { name: 'Pull B', groups: ['Back', 'Biceps', 'Forearms'] },
      { name: 'Legs B', groups: ['Hamstrings', 'Quadriceps', 'Calves'] },
    ],
  },
};

const GOAL_PROFILE: Record<
  GeneratorGoal,
  { targetWeeklySets: number; repsMin: number; repsMax: number; restSec: number }
> = {
  strength: { targetWeeklySets: 12, repsMin: 3, repsMax: 5, restSec: 180 },
  hypertrophy: { targetWeeklySets: 16, repsMin: 8, repsMax: 12, restSec: 90 },
  general: { targetWeeklySets: 12, repsMin: 8, repsMax: 12, restSec: 90 },
  fatloss: { targetWeeklySets: 10, repsMin: 12, repsMax: 15, restSec: 60 },
};

const EXPERIENCE_SETS: Record<GeneratorExperience, number> = {
  beginner: -1,
  intermediate: 0,
  advanced: 1,
};

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

export function generatorSeed(
  input: Omit<GeneratorInput, 'exercises' | 'flaggedExerciseIds'>,
): string {
  return [
    input.daysPerWeek,
    input.goal,
    input.experience,
    [...input.equipmentTags].sort().join('|'),
    input.sessionMinutes,
  ].join('::');
}

export function generateProgram(input: GeneratorInput): GeneratorResult {
  if (input.daysPerWeek < 2 || input.daysPerWeek > 6) {
    return { ok: false, error: 'Choose between 2 and 6 training days per week.' };
  }
  const template = TEMPLATES[input.daysPerWeek];
  const profile = GOAL_PROFILE[input.goal];
  const flagged = new Set(input.flaggedExerciseIds ?? []);

  const pool = input.exercises
    .filter((ex) => !flagged.has(ex.id))
    .filter((ex) => exerciseAvailable(ex, input.equipmentTags))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

  // Frequency of each group across the week drives the per-exercise set count.
  const frequency = new Map<MuscleGroup, number>();
  template.days.forEach((day) =>
    day.groups.forEach((g) => frequency.set(g, (frequency.get(g) ?? 0) + 1)),
  );

  for (const [group, count] of frequency) {
    const available = pool.filter((ex) => ex.muscleGroup === group);
    if (available.length < 2) {
      return {
        ok: false,
        error: `Not enough available exercises for ${group} (${available.length} of 2 required with this equipment).`,
      };
    }
  }

  const rng = createRng(generatorSeed(input));
  const shuffled = rng.shuffle(pool);
  const used = new Set<string>();
  const weeklyVolume: Record<string, number> = {};

  function pickFor(group: MuscleGroup, perDay: number): Exercise[] {
    const candidates = shuffled.filter((ex) => ex.muscleGroup === group);
    const fresh = candidates.filter((ex) => !used.has(ex.id));
    const ordered =
      fresh.length >= perDay ? fresh : [...fresh, ...candidates.filter((ex) => used.has(ex.id))];
    const picks = ordered.slice(0, perDay);
    picks.forEach((p) => used.add(p.id));
    return picks;
  }

  const days: GeneratedDay[] = template.days.map((day, dayIndex) => {
    // Always two movements per targeted group: one is usually not enough to
    // reach the 10-set weekly band for a group trained once per week.
    const perGroup = 2;
    const exercises: GeneratedExercise[] = [];
    day.groups.forEach((group) => {
      const freq = frequency.get(group) ?? 1;
      const sets = clamp(
        Math.round(profile.targetWeeklySets / (perGroup * freq)) +
          EXPERIENCE_SETS[input.experience],
        2,
        6,
      );
      pickFor(group, perGroup).forEach((ex) => {
        exercises.push({
          exerciseId: ex.id,
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          sets,
          repsMin: profile.repsMin,
          repsMax: profile.repsMax,
          restSec: profile.restSec,
        });
        weeklyVolume[group] = (weeklyVolume[group] ?? 0) + sets;
      });
    });

    const estimatedMinutes =
      Math.round((exercises.reduce((a, e) => a + e.sets * (e.restSec + 35), 0) / 60) * 10) / 10;
    return {
      index: dayIndex,
      name: day.name,
      focus: day.groups,
      exercises,
      estimatedMinutes,
      explanation: `${template.splitName} — ${day.name}: ${day.groups.join(', ')} focus, ${exercises.length} exercises, about ${Math.round(estimatedMinutes)} min.`,
    };
  });

  const volumeWarnings: string[] = [];
  for (const [group, sets] of Object.entries(weeklyVolume)) {
    if (sets < 10) volumeWarnings.push(`${group}: ${sets} weekly sets is below the 10-set band.`);
    else if (sets > 20)
      volumeWarnings.push(`${group}: ${sets} weekly sets is above the 20-set band.`);
  }

  return {
    ok: true,
    program: { splitName: template.splitName, days, weeklyVolume, volumeWarnings },
  };
}

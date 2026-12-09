import { describe, expect, it } from 'vitest';
import { generateProgram, generatorSeed, type GeneratorInput } from './generator';
import { seedExercises } from './seed/exercises';
import { HOTEL_ROOM_TAGS, HOME_GYM_TAGS, COMMERCIAL_GYM_TAGS } from './seed/equipmentProfiles';

const seed = seedExercises();

function input(over: Partial<GeneratorInput> = {}): GeneratorInput {
  return {
    daysPerWeek: 3,
    goal: 'hypertrophy',
    experience: 'intermediate',
    equipmentTags: COMMERCIAL_GYM_TAGS,
    sessionMinutes: 60,
    exercises: seed,
    ...over,
  };
}

describe('routine generator', () => {
  it('produces byte-identical output for identical inputs', () => {
    const a = generateProgram(input());
    const b = generateProgram(input());
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(JSON.stringify(a.program)).toBe(JSON.stringify(b.program));
    expect(generatorSeed(input())).toBe(generatorSeed(input()));
  });

  it('builds the documented split for each day count', () => {
    for (let days = 2; days <= 6; days++) {
      const result = generateProgram(input({ daysPerWeek: days, sessionMinutes: 75 }));
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      expect(result.program.days).toHaveLength(days);
      result.program.days.forEach((day) => {
        // Within a day each muscle group is trained once.
        expect(new Set(day.focus).size).toBe(day.focus.length);
        expect(day.explanation).toContain('about');
      });
    }
    expect(generateProgram(input({ daysPerWeek: 2 }))).toMatchObject({
      ok: true,
      program: { splitName: 'Two-day full body' },
    });
  });

  it('keeps generated weekly volume inside the 10–20 band where possible', () => {
    const result = generateProgram(input({ daysPerWeek: 3 }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // Two exercises per group, capped at six sets each: 6 × 2 = 12 weekly sets.
    expect(result.program.weeklyVolume.Chest).toBe(12);
    expect(result.program.weeklyVolume.Quadriceps).toBe(12);
    expect(result.program.volumeWarnings).toEqual([]);
    Object.values(result.program.weeklyVolume).forEach((sets) => {
      expect(sets).toBeGreaterThanOrEqual(10);
      expect(sets).toBeLessThanOrEqual(20);
    });
  });

  it('excludes flagged exercises and unavailable equipment', () => {
    const flagged = generateProgram(
      input({
        daysPerWeek: 2,
        equipmentTags: HOME_GYM_TAGS,
        flaggedExerciseIds: ['ex_barbell_bench_press'],
      }),
    );
    expect(flagged.ok).toBe(true);
    if (!flagged.ok) return;
    const ids = flagged.program.days.flatMap((d) => d.exercises.map((e) => e.exerciseId));
    expect(ids).not.toContain('ex_barbell_bench_press');
    ids.forEach((id) => {
      expect(['Cable', 'Machine', 'Smith Machine']).not.toContain(
        seed.find((e) => e.id === id)?.equipment,
      );
    });
  });

  it('refuses to run when a targeted group lacks two available exercises', () => {
    // A hotel room has no quadriceps or biceps movements in the seed.
    const result = generateProgram(
      input({ daysPerWeek: 3, equipmentTags: HOTEL_ROOM_TAGS, sessionMinutes: 45 }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain('Not enough available exercises');
  });

  it('uses the home-gym tag set without cables or machines', () => {
    const result = generateProgram(input({ daysPerWeek: 2, equipmentTags: HOME_GYM_TAGS }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const ids = result.program.days.flatMap((d) => d.exercises.map((e) => e.exerciseId));
    ids.forEach((id) => {
      const equipment = seed.find((e) => e.id === id)?.equipment;
      expect(['Cable', 'Machine', 'Smith Machine']).not.toContain(equipment);
    });
  });
});

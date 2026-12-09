import { describe, expect, it } from 'vitest';
import {
  assertEquipmentTags,
  exerciseAvailable,
  filterExercisesForEquipment,
  movementPattern,
  profileSatisfies,
  requiredEquipment,
} from './equipment';
import { seedExercises } from './seed/exercises';
import { HOTEL_ROOM_TAGS, HOME_GYM_TAGS, COMMERCIAL_GYM_TAGS } from './seed/equipmentProfiles';

const seed = seedExercises();
const byId = (id: string) => seed.find((e) => e.id === id)!;

describe('equipment profiles', () => {
  it('maps the three presets to existing seed tags', () => {
    expect(COMMERCIAL_GYM_TAGS).toHaveLength(10);
    expect(HOTEL_ROOM_TAGS).toEqual(['Bodyweight', 'Bands']);
    expect(HOME_GYM_TAGS).not.toContain('Cable');
    expect(HOME_GYM_TAGS).not.toContain('Machine');
  });

  it('excludes barbell-only work in a hotel room but keeps bodyweight work', () => {
    expect(exerciseAvailable(byId('ex_back_squat'), HOTEL_ROOM_TAGS)).toBe(false);
    expect(exerciseAvailable(byId('ex_push_up'), HOTEL_ROOM_TAGS)).toBe(true);
    const hotel = filterExercisesForEquipment(seed, HOTEL_ROOM_TAGS);
    const hotelGroups = new Set(hotel.map((e) => e.equipment));
    // The seed contains no band exercises today, so only bodyweight survives.
    expect([...hotelGroups].sort()).toEqual(['Bodyweight']);
    expect(hotel.some((e) => e.id === 'ex_back_squat')).toBe(false);
  });

  it('requires both pieces when an exercise needs two', () => {
    // A pull-up needs a free body plus a bar; bodyweight alone is not enough.
    expect(requiredEquipment(byId('ex_pull_up'))).toEqual(['Bodyweight', 'Barbell']);
    expect(profileSatisfies(requiredEquipment(byId('ex_pull_up')), ['Bodyweight'])).toBe(false);
    expect(profileSatisfies(requiredEquipment(byId('ex_pull_up')), ['Bodyweight', 'Barbell'])).toBe(
      true,
    );
    expect(exerciseAvailable(byId('ex_pull_up'), HOTEL_ROOM_TAGS)).toBe(false);
    expect(exerciseAvailable(byId('ex_pull_up'), HOME_GYM_TAGS)).toBe(true);
  });

  it('falls back to everything for an empty profile and rejects unknown tags', () => {
    expect(profileSatisfies(['Barbell', 'Machine'], [])).toBe(true);
    expect(() => assertEquipmentTags(['Barbell', 'Space Station'])).toThrow(
      'Unknown equipment tag: Space Station',
    );
    expect(assertEquipmentTags(['Dumbbell', 'Bands'])).toEqual(['Dumbbell', 'Bands']);
  });

  it('derives a stable movement pattern from names', () => {
    expect(movementPattern(byId('ex_back_squat'))).toBe('squat');
    expect(movementPattern(byId('ex_conventional_deadlift'))).toBe('hinge');
    expect(movementPattern(byId('ex_barbell_bench_press'))).toBe('push');
    expect(movementPattern(byId('ex_barbell_bent_over_row'))).toBe('pull');
    expect(movementPattern(byId('ex_walking_lunge'))).toBe('lunge');
  });
});

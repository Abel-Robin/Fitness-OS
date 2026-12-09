import type { Equipment, EquipmentProfile } from '../types';

/**
 * The three preset equipment profiles. Tags are exactly the `Equipment` values
 * already used by the exercise seed, so a profile is a plain allow-list.
 */
export const COMMERCIAL_GYM_TAGS: Equipment[] = [
  'Barbell',
  'Dumbbell',
  'Cable',
  'Machine',
  'Bodyweight',
  'Kettlebell',
  'Bands',
  'Smith Machine',
  'EZ Bar',
  'Other',
];

export const HOME_GYM_TAGS: Equipment[] = [
  'Barbell',
  'Dumbbell',
  'Kettlebell',
  'Bands',
  'Bodyweight',
  'EZ Bar',
  'Other',
];

export const HOTEL_ROOM_TAGS: Equipment[] = ['Bodyweight', 'Bands'];

export const EQUIPMENT_PROFILE_PRESETS: {
  id: string;
  name: string;
  preset: EquipmentProfile['preset'];
  tags: Equipment[];
}[] = [
  { id: 'eqp_commercial', name: 'Commercial gym', preset: 'commercial', tags: COMMERCIAL_GYM_TAGS },
  { id: 'eqp_home', name: 'Home gym', preset: 'home', tags: HOME_GYM_TAGS },
  { id: 'eqp_hotel', name: 'Hotel room', preset: 'hotel', tags: HOTEL_ROOM_TAGS },
];

const SEEDED_AT = '2024-01-01T00:00:00.000Z';

export function defaultEquipmentProfiles(): EquipmentProfile[] {
  return EQUIPMENT_PROFILE_PRESETS.map((p) => ({
    id: p.id,
    name: p.name,
    preset: p.preset,
    tags: [...p.tags],
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
  }));
}

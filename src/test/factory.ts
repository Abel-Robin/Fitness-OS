import { write } from '../lib/store';
import type { Profile, UserSettings } from '../lib/types';

export function makeProfile(id: string, over: Partial<Profile> = {}): Profile {
  return {
    id,
    username: id,
    usernameLower: id.toLowerCase(),
    displayName: `Member ${id}`,
    email: `${id}@example.com`,
    bio: '',
    accent: '#a8f21c',
    xp: 0,
    level: 1,
    streak: 0,
    bestStreak: 0,
    totalWorkouts: 0,
    weeklyGoal: 4,
    createdAt: new Date().toISOString(),
    lastWorkoutAt: null,
    privacy: { profile: 'public', activity: 'public', showWorkouts: true },
    ...over,
  };
}

export function makeSettings(userId: string, over: Partial<UserSettings> = {}): UserSettings {
  return {
    userId,
    unit: 'kg',
    theme: 'dark',
    defaultRestSec: 90,
    autoRestTimer: true,
    showRpe: false,
    rpeEnabled: false,
    weekStart: 'monday',
    timeFormat: '24',
    dateFormat: 'iso',
    equipmentProfileId: 'eqp_commercial',
    cues: { sound: true, haptics: true },
    digest: { enabled: false, muted: [] },
    wakeLock: false,
    restNotification: false,
    notifications: {
      workoutReminders: true,
      prAlerts: true,
      friendActivity: true,
      likesAndComments: true,
    },
    privacy: { defaultPostVisibility: 'public', shareWorkoutsByDefault: true },
    updatedAt: new Date().toISOString(),
    ...over,
  };
}

/** Insert profiles plus matching default settings rows in one write. */
export function seedUsers(
  ids: string[],
  over: Partial<Profile> = {},
  settings?: Partial<UserSettings>,
) {
  write((d) => {
    ids.forEach((id) => {
      d.profiles.push(makeProfile(id, over));
      d.settings.push(makeSettings(id, settings));
    });
  });
}

import type { Equipment, EquipmentProfile, UserSettings, WeightUnit } from '../types';
import { findBy, write } from '../store';
import { nowISO } from '../utils';
import { normaliseWeekStart } from '../week';

const DEFAULTS: Omit<UserSettings, 'userId' | 'updatedAt'> = {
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
};

export function defaultSettings(): Omit<UserSettings, 'userId' | 'updatedAt'> {
  return {
    ...DEFAULTS,
    cues: { ...DEFAULTS.cues },
    digest: { enabled: DEFAULTS.digest.enabled, muted: [...DEFAULTS.digest.muted] },
    notifications: { ...DEFAULTS.notifications },
    privacy: { ...DEFAULTS.privacy },
  };
}

export function settingsFor(userId: string): UserSettings {
  const found = findBy('settings', (s) => s.userId === userId);
  if (found) {
    return {
      ...DEFAULTS,
      ...found,
      weekStart: normaliseWeekStart(found.weekStart),
      cues: { ...DEFAULTS.cues, ...found.cues },
      digest: { ...DEFAULTS.digest, ...found.digest },
      notifications: { ...DEFAULTS.notifications, ...found.notifications },
      privacy: { ...DEFAULTS.privacy, ...found.privacy },
      userId,
    };
  }
  const row: UserSettings = { ...defaultSettings(), userId, updatedAt: nowISO() };
  write((d) => d.settings.push(row));
  return row;
}

export function updateSettings(userId: string, patch: Partial<UserSettings>) {
  write((d) => {
    const row = d.settings.find((s) => s.userId === userId);
    if (!row) {
      d.settings.push({ ...defaultSettings(), userId, updatedAt: nowISO(), ...patch });
      return;
    }
    Object.assign(row, patch, { updatedAt: nowISO() });
    if (patch.notifications) row.notifications = { ...row.notifications, ...patch.notifications };
    if (patch.privacy) row.privacy = { ...row.privacy, ...patch.privacy };
    if (patch.cues) row.cues = { ...row.cues, ...patch.cues };
    if (patch.digest) row.digest = { ...row.digest, ...patch.digest };
  });
}

/* ---------------------------- Locale helpers ---------------------------- */

export function weekStartFor(userId: string) {
  return normaliseWeekStart(settingsFor(userId).weekStart);
}

export function activeEquipmentProfile(userId: string): EquipmentProfile | undefined {
  const settings = settingsFor(userId);
  return (
    findBy('equipmentProfiles', (p) => p.id === settings.equipmentProfileId) ??
    findBy('equipmentProfiles', (p) => p.id === 'eqp_commercial')
  );
}

/** Tags of the active profile; an unknown profile falls back to all equipment. */
export function activeEquipmentTags(userId: string): Equipment[] {
  return activeEquipmentProfile(userId)?.tags ?? [];
}

export function setEquipmentProfile(userId: string, profileId: string) {
  const exists = findBy('equipmentProfiles', (p) => p.id === profileId);
  if (!exists) throw new Error('Unknown equipment profile.');
  updateSettings(userId, { equipmentProfileId: profileId });
}

export function setUnit(userId: string, unit: WeightUnit) {
  updateSettings(userId, { unit });
}

export function updateProfile(userId: string, patch: Partial<import('../types').Profile>) {
  write((d) => {
    const p = d.profiles.find((x) => x.id === userId);
    if (!p) return;
    Object.assign(p, patch);
    if (patch.privacy) p.privacy = { ...p.privacy, ...patch.privacy };
  });
}

export function profileById(id: string): import('../types').Profile | undefined {
  return findBy('profiles', (p) => p.id === id && !p.deletedAt);
}

export function accountDeletion(userId: string, passwordConfirmed: boolean) {
  if (!passwordConfirmed) throw new Error('Password confirmation is required.');
  write((d) => {
    d.profiles = d.profiles.filter((p) => p.id !== userId);
    d.credentials = d.credentials.filter((c) => c.userId !== userId);
    d.sessions = d.sessions.filter((s) => s.userId !== userId);
    d.workouts = d.workouts.filter((w) => w.userId !== userId);
    d.routines = d.routines.filter((r) => r.userId !== userId);
    d.schedule = d.schedule.filter((s) => s.userId !== userId);
    d.records = d.records.filter((r) => r.userId !== userId);
    d.goals = d.goals.filter((g) => g.userId !== userId);
    d.achievements = d.achievements.filter((a) => a.userId !== userId);
    d.xp = d.xp.filter((x) => x.userId !== userId);
    d.challenges = d.challenges.filter((c) => c.userId !== userId);
    d.friendships = d.friendships.filter(
      (f) => f.requesterId !== userId && f.addresseeId !== userId,
    );
    d.posts = d.posts.filter((p) => p.userId !== userId);
    d.comments = d.comments.filter((c) => c.userId !== userId);
    d.likes = d.likes.filter((l) => l.userId !== userId);
    d.notifications = d.notifications.filter((n) => n.userId !== userId);
    d.settings = d.settings.filter((s) => s.userId !== userId);
    d.reports = d.reports.filter((r) => r.reporterId !== userId);
    d.exercises = d.exercises.filter((e) => !e.isCustom || e.ownerId !== userId);
    d.painFlags = d.painFlags.filter((f) => f.userId !== userId);
    d.programs = d.programs.filter((p) => p.userId !== userId);
    d.bodyweights = d.bodyweights.filter((b) => b.userId !== userId);
    d.equipmentProfiles = d.equipmentProfiles.filter((p) => !p.userId || p.userId !== userId);
  });
  localStorage.removeItem('forge.session.token');
}

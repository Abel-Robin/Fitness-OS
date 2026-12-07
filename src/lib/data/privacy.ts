import type { Workout } from '../types';
import { db } from '../store';
import { acceptedFriendship } from './community';
import { settingsFor } from './settings';

/** Workouts another member is allowed to see. */
export function workoutsVisibleTo(viewerId: string, ownerId: string): Workout[] {
  if (viewerId === ownerId) {
    return db()
      .workouts.filter((w) => w.userId === ownerId && w.status === 'completed')
      .sort((a, b) => (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? a.startedAt));
  }
  if (!settingsFor(ownerId).privacy.shareWorkoutsByDefault) return [];
  const friends = Boolean(acceptedFriendship(viewerId, ownerId));
  if (!friends) return [];
  return db()
    .workouts.filter((w) => w.userId === ownerId && w.status === 'completed')
    .sort((a, b) => (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? b.startedAt));
}

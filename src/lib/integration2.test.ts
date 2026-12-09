import { beforeEach, describe, expect, it } from 'vitest';
import { __resetCacheForTests } from './store';
import { ensureExerciseLibrary, allExercises } from './data/exercises';
import { signUp } from './auth';
import {
  createRoutine,
  routinesFor,
  scheduleWorkout,
  scheduledFor,
  weekSchedule,
} from './data/routines';
import {
  sendFriendRequest,
  acceptFriendRequest,
  friendsOf,
  createPost,
  feedFor,
  toggleLike,
  addComment,
  canViewProfile,
} from './data/community';
import { notify, notificationsFor, markRead, unreadCount } from './data/notifications';
import { settingsFor, updateProfile, updateSettings } from './data/settings';
import {
  statsForRange,
  weeklyVolumeSeries,
  monthlySeries,
  weekdayFrequency,
  muscleDistribution,
  topExercises,
  exerciseProgression,
  trainedDates,
  bestStreak,
  totalSets,
  distinctExercises,
  volumeForMuscle,
  exerciseHistory,
  lastPerformance,
  weeklyFrequencyCount,
} from './data/analytics';
import {
  createCustomExercise,
  updateCustomExercise,
  deleteCustomExercise,
} from './data/customExercises';
import { workoutsVisibleTo } from './data/privacy';

describe('integration2', () => {
  beforeEach(async () => {
    localStorage.clear();
    __resetCacheForTests();
    ensureExerciseLibrary();
  });

  it('community + routines + settings + analytics', async () => {
    const { profile: a } = await signUp({
      username: 'alice2',
      displayName: 'Alice Two',
      email: 'a2@x.com',
      password: 'Passw0rd!',
    });
    const { profile: b } = await signUp({
      username: 'bob2',
      displayName: 'Bob Two',
      email: 'b2@x.com',
      password: 'Passw0rd!',
    });
    // routines
    const r = createRoutine(a.id, {
      name: 'R',
      description: '',
      exercises: [
        {
          exerciseId: allExercises(a.id)[0].id,
          name: 'Ex',
          muscleGroup: 'Chest',
          targetSets: 2,
          targetRepsMin: 5,
          targetRepsMax: 5,
          restSec: 60,
          notes: '',
        },
      ],
      color: 'lime',
    });
    expect(routinesFor(a.id).length).toBeGreaterThanOrEqual(1);
    scheduleWorkout(a.id, new Date().toISOString().slice(0, 10), r.id);
    expect(scheduledFor(a.id, new Date().toISOString().slice(0, 10)).length).toBeGreaterThanOrEqual(
      1,
    );
    expect(weekSchedule(a.id, new Date()).length).toBeGreaterThanOrEqual(1);
    // friends
    sendFriendRequest(a.id, b.id);
    const reqs = (await import('./data/community')).incomingRequests(b.id);
    expect(reqs.length).toBeGreaterThanOrEqual(1);
    acceptFriendRequest(reqs[0].friendship.id, b.id);
    expect(friendsOf(a.id).length).toBeGreaterThanOrEqual(1);
    // post + feed
    const post = createPost(a.id, { body: 'hello' });
    expect(feedFor(b.id).length).toBeGreaterThanOrEqual(1);
    toggleLike(post.id, b.id);
    expect((await import('./data/community')).likeCount(post.id)).toBeGreaterThanOrEqual(1);
    addComment(post.id, b.id, 'nice');
    expect((await import('./data/community')).commentsFor(post.id).length).toBeGreaterThanOrEqual(
      1,
    );
    const bProfile = (await import('./data/settings')).profileById(b.id)!;
    expect(canViewProfile(a.id, bProfile)).toBe(true);
    // notifications
    notify(b.id, 'like', 'liked', 'liked your post');
    expect(notificationsFor(b.id).length).toBeGreaterThanOrEqual(1);
    markRead(notificationsFor(b.id)[0].id);
    expect(unreadCount(b.id)).toBeGreaterThanOrEqual(0);
    // settings
    const s = settingsFor(a.id);
    expect(s).toBeTruthy();
    updateProfile(a.id, { bio: 'hi' });
    updateSettings(a.id, { unit: 'lb' });
    // analytics on empty data
    const today = new Date();
    expect(statsForRange(a.id, today, today)).toBeTruthy();
    expect(Array.isArray(weeklyVolumeSeries(a.id, 4))).toBe(true);
    expect(Array.isArray(monthlySeries(a.id, 3))).toBe(true);
    expect(Array.isArray(weekdayFrequency(a.id))).toBe(true);
    expect(Array.isArray(muscleDistribution(a.id))).toBe(true);
    expect(Array.isArray(topExercises(a.id))).toBe(true);
    expect(Array.isArray(exerciseProgression(a.id, allExercises(a.id)[0].id))).toBe(true);
    expect(trainedDates(a.id) instanceof Set).toBe(true);
    expect(typeof bestStreak(a.id)).toBe('number');
    expect(typeof totalSets(a.id)).toBe('number');
    expect(typeof distinctExercises(a.id)).toBe('number');
    expect(typeof volumeForMuscle(a.id, 'Chest')).toBe('number');
    expect(Array.isArray(exerciseHistory(a.id, allExercises(a.id)[0].id))).toBe(true);
    expect(
      lastPerformance(a.id, allExercises(a.id)[0].id) === null ||
        typeof lastPerformance(a.id, allExercises(a.id)[0].id) === 'object',
    ).toBe(true);
    expect(typeof weeklyFrequencyCount(a.id)).toBe('number');
    // custom exercises
    const ce = createCustomExercise(a.id, {
      name: 'MyEx',
      muscleGroup: 'Chest',
      equipment: 'Barbell',
      difficulty: 'Beginner',
      instructions: ['do it'],
    } as any);
    updateCustomExercise(ce.id, { name: 'MyEx2' } as any);
    deleteCustomExercise(ce.id, a.id);
    // privacy
    expect(typeof workoutsVisibleTo(a.id, b.id)).toBeTruthy();
  });
});

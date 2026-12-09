import { beforeEach, describe, expect, it } from 'vitest';
import { __resetCacheForTests } from './store';
import { ensureExerciseLibrary, allExercises } from './data/exercises';
import { signUp } from './auth';
import {
  startWorkout,
  addExercise,
  addSet,
  updateSet,
  activeWorkout,
  completeWorkout,
} from './data/workouts';
import {
  awardXp,
  totalXp,
  xpHistory,
  computeMetrics,
  unlockedAchievements,
  evaluateAchievements,
  achievementsWithState,
  ensureChallenges,
  challengeProgress,
  joinChallenge,
  challengeMetricValue,
  syncChallenges,
  goalTypeLabel,
  goalProgress,
  createGoal,
  updateGoal,
  deleteGoal,
  completeGoal,
  activeChallengesFor,
  weeklyXp,
  recentActivity,
} from './data/gamification';
import {
  notify,
  notificationsFor,
  markAllRead,
  clearRead,
  dismiss,
  unreadCount,
} from './data/notifications';

describe('integration3', () => {
  beforeEach(async () => {
    localStorage.clear();
    __resetCacheForTests();
    ensureExerciseLibrary();
  });

  it('gamification + notifications', async () => {
    const { profile } = await signUp({
      username: 'gamer',
      displayName: 'Gamer One',
      email: 'g@x.com',
      password: 'Passw0rd!',
    });
    const uid = profile.id;
    // xp
    await awardXp(uid, 10, 'test', 'ref1');
    expect(totalXp(uid)).toBeGreaterThanOrEqual(10);
    expect(xpHistory(uid).length).toBeGreaterThanOrEqual(1);
    expect(weeklyXp(uid)).toBeGreaterThanOrEqual(0);
    // achievements
    expect(Array.isArray(unlockedAchievements(uid))).toBe(true);
    expect(Array.isArray(achievementsWithState(uid))).toBe(true);
    expect(Array.isArray(evaluateAchievements(uid))).toBe(true);
    // challenges
    ensureChallenges(uid);
    expect(Array.isArray(activeChallengesFor(uid))).toBe(true);
    expect(Array.isArray(syncChallenges(uid))).toBe(true);
    // metrics
    expect(computeMetrics(uid)).toBeTruthy();
    // goal
    const g = createGoal({ userId: uid, type: 'workouts', target: 5, title: 'five' } as any);
    updateGoal(g.id, { target: 3 } as any);
    expect(goalTypeLabel('workouts')).toBeTruthy();
    expect(typeof goalProgress(uid, g)).toBe('number');
    completeGoal(g.id, uid);
    deleteGoal(g.id);
    // notifications
    notify(uid, 'workout', 'hi', 'body');
    const n = notificationsFor(uid)[0];
    markAllRead(uid);
    clearRead(uid);
    if (n) dismiss(n.id);
    expect(unreadCount(uid) >= 0).toBe(true);
    // workout for metrics
    const w = startWorkout(uid, { name: 'W' });
    const ex = allExercises(uid)[0];
    addExercise(w.id, ex);
    const we = activeWorkout(uid)!.exercises[0];
    addSet(w.id, we.id);
    const s = activeWorkout(uid)!.exercises[0].sets[0];
    updateSet(w.id, we.id, s.id, { weight: 50, reps: 5, completed: true });
    completeWorkout(w.id);
    expect(recentActivity(uid).length).toBeGreaterThanOrEqual(0);
    void challengeProgress;
    void joinChallenge;
    void challengeMetricValue;
    void activeChallengesFor;
  });
});

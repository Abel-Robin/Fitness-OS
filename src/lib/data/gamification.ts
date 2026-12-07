import type { Challenge, ChallengeParticipant, Goal } from '../types';
import { db, filterBy, findBy, write } from '../store';
import { ACHIEVEMENTS, ACHIEVEMENT_BY_KEY, currentChallenges } from '../seed/achievements';
import { clamp, levelForXp, nowISO, toDateKey, uid } from '../utils';
import {
  bestStreak,
  completedSets,
  currentStreak,
  distinctExercises,
  exerciseProgression,
  monthlySeries,
  totalVolume,
  weeklyFrequencyCount,
  weeklyStats,
  completedWorkouts,
  workoutVolume,
  workoutDurationSec,
} from './analytics';
import { notify } from './notifications';

/** Award XP once per refId. Returns the credited amount (0 when already credited). */
export function awardXp(userId: string, amount: number, reason: string, refId: string): number {
  if (amount <= 0) return 0;
  const existing = findBy('xp', (t) => t.userId === userId && t.refId === refId);
  if (existing) return 0;
  write((d) => {
    d.xp.push({
      id: uid('xp'),
      userId,
      amount: Math.round(amount),
      reason,
      refId,
      createdAt: nowISO(),
    });
    const profile = d.profiles.find((p) => p.id === userId);
    if (profile) {
      profile.xp += Math.round(amount);
      profile.level = levelForXp(profile.xp);
    }
  });
  return amount;
}

export function totalXp(userId: string): number {
  return filterBy('xp', (t) => t.userId === userId).reduce((a, t) => a + t.amount, 0);
}

export function xpHistory(userId: string, limit = 20) {
  return filterBy('xp', (t) => t.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export interface GamificationMetrics {
  workouts: number;
  volume: number;
  maxSetWeight: number;
  prCount: number;
  streak: number;
  sets: number;
  exercises: number;
  earlyBird: number;
  weeklyFrequency: number;
  goalsCompleted: number;
  challengesCompleted: number;
  friends: number;
}

export function computeMetrics(userId: string): GamificationMetrics {
  const workouts = completedWorkouts(userId);
  let maxSetWeight = 0;
  let earlyBird = 0;
  workouts.forEach((w) => {
    w.exercises.forEach((ex) =>
      ex.sets.forEach((s) => {
        if (s.completed) maxSetWeight = Math.max(maxSetWeight, s.weight);
      }),
    );
    const hour = new Date(w.endedAt ?? w.startedAt).getHours();
    if (hour < 7) earlyBird++;
  });
  const friends = filterBy(
    'friendships',
    (f) => f.status === 'accepted' && (f.requesterId === userId || f.addresseeId === userId),
  ).length;
  return {
    workouts: workouts.length,
    volume: totalVolume(userId),
    maxSetWeight,
    prCount: filterBy('records', (r) => r.userId === userId).length,
    streak: Math.max(currentStreak(userId), bestStreak(userId) > 0 ? currentStreak(userId) : 0),
    sets: completedSetsAll(userId),
    exercises: distinctExercises(userId),
    earlyBird,
    weeklyFrequency: weeklyFrequencyCount(userId),
    goalsCompleted: filterBy('goals', (g) => g.userId === userId && g.status === 'completed')
      .length,
    challengesCompleted: filterBy(
      'challenges',
      (c) => c.userId === userId && Boolean(c.completedAt),
    ).length,
    friends,
  };
}

function completedSetsAll(userId: string): number {
  return completedWorkouts(userId).reduce((a, w) => a + completedSets(w), 0);
}

function metricValue(metric: string, m: GamificationMetrics, userId: string): number {
  switch (metric) {
    case 'workouts':
      return m.workouts;
    case 'volume_total':
      return m.volume;
    case 'volume_single':
      return m.maxSetWeight;
    case 'pr_count':
      return m.prCount;
    case 'streak':
      return currentStreak(userId);
    case 'sets':
      return m.sets;
    case 'distinct_exercises':
      return m.exercises;
    case 'early_bird':
      return m.earlyBird;
    case 'weekly_frequency':
      return m.weeklyFrequency;
    case 'goals_completed':
      return m.goalsCompleted;
    case 'challenges_completed':
      return m.challengesCompleted;
    case 'friends':
      return m.friends;
    default:
      return 0;
  }
}

export function unlockedAchievements(userId: string): string[] {
  return filterBy('achievements', (a) => a.userId === userId).map((a) => a.achievement);
}

/** Evaluate and unlock achievements. Idempotent. */
export function evaluateAchievements(userId: string): string[] {
  const metrics = computeMetrics(userId);
  const owned = new Set(unlockedAchievements(userId));
  const newlyUnlocked: string[] = [];
  ACHIEVEMENTS.forEach((a) => {
    if (owned.has(a.key)) return;
    const value = metricValue(a.metric, metrics, userId);
    if (value < a.threshold) return;
    write((d) => {
      d.achievements.push({
        id: uid('ach'),
        userId,
        achievement: a.key,
        unlockedAt: nowISO(),
      });
    });
    awardXp(userId, a.xp, `Achievement: ${a.name}`, `achievement:${a.key}`);
    notify(
      userId,
      'achievement',
      `Achievement unlocked — ${a.name}`,
      a.description,
      '/achievements',
    );
    newlyUnlocked.push(a.key);
  });
  return newlyUnlocked;
}

export function achievementsWithState(userId: string) {
  const metrics = computeMetrics(userId);
  const owned = new Map(
    filterBy('achievements', (a) => a.userId === userId).map((a) => [a.achievement, a.unlockedAt]),
  );
  return ACHIEVEMENTS.map((a) => {
    const value = metricValue(a.metric, metrics, userId);
    return {
      ...a,
      unlockedAt: owned.get(a.key) ?? null,
      progress: clamp(value, 0, a.threshold),
      value,
      complete: value >= a.threshold,
    };
  });
}

/** Ensure a participant row exists for every active challenge in the current period. */
export function ensureChallenges(userId: string): Challenge[] {
  const active = currentChallenges();
  const existingKeys = new Set(
    filterBy('challenges', (c) => c.userId === userId).map((c) => c.challengeKey),
  );
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const fresh = active.filter(
    (c) => !existingKeys.has(c.key) && new Date(c.endDate) >= startOfToday,
  );
  if (fresh.length) {
    write((d) => {
      fresh.forEach((c) => {
        const row: ChallengeParticipant = {
          id: uid('chp'),
          userId,
          challengeKey: c.key,
          progress: 0,
          joinedAt: nowISO(),
          completedAt: null,
        };
        d.challenges.push(row);
      });
    });
  }
  return active;
}

export function challengeProgress(
  userId: string,
  challenge: Challenge,
): ChallengeParticipant | null {
  return (
    findBy('challenges', (c) => c.userId === userId && c.challengeKey === challenge.key) ?? null
  );
}

export function joinChallenge(userId: string, challenge: Challenge) {
  if (challengeProgress(userId, challenge)) return;
  write((d) => {
    d.challenges.push({
      id: uid('chp'),
      userId,
      challengeKey: challenge.key,
      progress: 0,
      joinedAt: nowISO(),
      completedAt: null,
    });
  });
}

export function challengeMetricValue(userId: string, challenge: Challenge): number {
  const start = new Date(challenge.startDate);
  const end = new Date(challenge.endDate);
  end.setHours(23, 59, 59, 999);
  const rows = completedWorkouts(userId).filter((w) => {
    const t = new Date(w.endedAt ?? w.startedAt).getTime();
    return t >= start.getTime() && t <= end.getTime();
  });
  switch (challenge.metric) {
    case 'workouts':
      return rows.length;
    case 'volume':
      return Math.round(rows.reduce((a, w) => a + workoutVolume(w), 0));
    case 'sets':
      return rows.reduce((a, w) => a + completedSets(w), 0);
    case 'duration_min':
      return Math.round(rows.reduce((a, w) => a + workoutDurationSec(w), 0) / 60);
    default:
      return 0;
  }
}

/** Recompute challenge progress and award completion XP exactly once. */
export function syncChallenges(userId: string): string[] {
  const challenges = ensureChallenges(userId);
  const completedNow: string[] = [];
  challenges.forEach((challenge) => {
    const row = challengeProgress(userId, challenge);
    if (!row) return;
    const value = challengeMetricValue(userId, challenge);
    const done = value >= challenge.target;
    write((d) => {
      const rec = d.challenges.find((c) => c.id === row.id);
      if (!rec) return;
      rec.progress = Math.round(value);
      if (done && !rec.completedAt) rec.completedAt = nowISO();
    });
    if (done && !row.completedAt) {
      awardXp(userId, challenge.xp, `Challenge: ${challenge.title}`, `challenge:${challenge.key}`);
      notify(
        userId,
        'challenge',
        `Challenge complete — ${challenge.title}`,
        `+${challenge.xp} XP awarded.`,
        '/challenges',
      );
      completedNow.push(challenge.title);
    }
  });
  return completedNow;
}

/* ------------------------------ Goals ------------------------------ */

export function goalTypeLabel(type: Goal['type']) {
  switch (type) {
    case 'volume':
      return 'Training volume';
    case 'workouts':
      return 'Workouts';
    case 'duration':
      return 'Training minutes';
    case 'exercise_sets':
      return 'Exercise sets';
    case 'bodyweight':
      return 'Bodyweight';
  }
}

export function goalProgress(userId: string, goal: Goal): number {
  const now = new Date();
  let from = new Date(goal.startDate);
  if (goal.period === 'week') {
    const dow = (from.getDay() + 6) % 7;
    from = new Date(from.getFullYear(), from.getMonth(), from.getDate() - dow);
  } else if (goal.period === 'month') {
    from = new Date(from.getFullYear(), from.getMonth(), 1);
  } else {
    from = new Date(2020, 0, 1);
  }
  const end = goal.endDate ? new Date(goal.endDate) : now;
  const rows = completedWorkouts(userId).filter((w) => {
    const t = new Date(w.endedAt ?? w.startedAt).getTime();
    return t >= from.getTime() && t <= Math.max(end.getTime(), now.getTime());
  });
  switch (goal.type) {
    case 'workouts':
      return rows.length;
    case 'volume':
      return Math.round(rows.reduce((a, w) => a + workoutVolume(w), 0));
    case 'duration':
      return Math.round(rows.reduce((a, w) => a + workoutDurationSec(w), 0) / 60);
    case 'exercise_sets':
      return rows.reduce(
        (a, w) =>
          a +
          w.exercises
            .filter((e) => !goal.exerciseId || e.exerciseId === goal.exerciseId)
            .reduce((s, e) => s + e.sets.filter((x) => x.completed).length, 0),
        0,
      );
    case 'bodyweight':
      return 0;
    default:
      return 0;
  }
}

export function syncGoals(userId: string): Goal[] {
  const goals = filterBy('goals', (g) => g.userId === userId && g.status === 'active');
  const completed: Goal[] = [];
  goals.forEach((goal) => {
    const progress = goalProgress(userId, goal);
    const done = goal.type !== 'bodyweight' && progress >= goal.target;
    if (progress !== goal.progress || (done && goal.status === 'active')) {
      write((d) => {
        const g = d.goals.find((x) => x.id === goal.id);
        if (!g) return;
        g.progress = progress;
        if (done) {
          g.status = 'completed';
          g.completedAt = nowISO();
        }
      });
    }
    if (done) {
      completed.push(goal);
      awardXp(userId, 120, `Goal: ${goal.title}`, `goal:${goal.id}`);
      notify(userId, 'goal', 'Goal complete', goal.title, '/goals');
      evaluateAchievements(userId);
    }
  });
  return completed;
}

export function createGoal(
  input: Omit<Goal, 'id' | 'createdAt' | 'progress' | 'status' | 'completedAt'>,
) {
  const goal: Goal = {
    ...input,
    id: uid('goal'),
    progress: 0,
    status: 'active',
    createdAt: nowISO(),
    completedAt: null,
  };
  write((d) => d.goals.push(goal));
  syncGoals(input.userId);
  return goal;
}

export function updateGoal(id: string, patch: Partial<Goal>) {
  write((d) => {
    const g = d.goals.find((x) => x.id === id);
    if (g) Object.assign(g, patch);
  });
}

export function deleteGoal(id: string) {
  write((d) => {
    d.goals = d.goals.filter((g) => g.id !== id);
  });
}

export function completeGoal(id: string, userId: string) {
  write((d) => {
    const g = d.goals.find((x) => x.id === id && x.userId === userId);
    if (!g) return;
    g.status = 'completed';
    g.progress = Math.max(g.progress, g.target);
    g.completedAt = nowISO();
  });
  awardXp(userId, 120, 'Goal completed manually', `goal:${id}`);
  evaluateAchievements(userId);
}

export function activeChallengesFor(userId: string) {
  const challenges = ensureChallenges(userId);
  return challenges
    .filter((c) => new Date(c.endDate).getTime() >= Date.now() - 86400000)
    .map((challenge) => {
      const row = challengeProgress(userId, challenge);
      return {
        ...challenge,
        participant: row,
        value: challengeMetricValue(userId, challenge),
        joined: Boolean(row),
      };
    });
}

export function weeklyXp(userId: string): number {
  const start = new Date();
  start.setDate(start.getDate() - 6);
  start.setHours(0, 0, 0, 0);
  return filterBy('xp', (t) => t.userId === userId && new Date(t.createdAt) >= start).reduce(
    (a, t) => a + t.amount,
    0,
  );
}

export function recentActivity(userId: string, limit = 6) {
  return filterBy('xp', (t) => t.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export { ACHIEVEMENT_BY_KEY, monthlySeries, weeklyStats, exerciseProgression, toDateKey };

export type ID = string;
export type WeightUnit = 'kg' | 'lb';

export const MUSCLE_GROUPS = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Forearms',
  'Quadriceps',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Abs',
  'Full Body',
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const EQUIPMENT = [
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
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export type Difficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export interface Exercise {
  id: ID;
  name: string;
  muscleGroup: MuscleGroup;
  secondary: MuscleGroup[];
  equipment: Equipment;
  difficulty: Difficulty;
  instructions: string[];
  tips?: string;
  isCustom: boolean;
  ownerId?: ID;
  createdAt: string;
}

export interface WeightedHash {
  algo: 'pbkdf2-sha256';
  iterations: number;
  salt: string;
  hash: string;
}

export interface Profile {
  id: ID;
  username: string;
  usernameLower: string;
  displayName: string;
  email: string;
  bio: string;
  accent: string;
  xp: number;
  level: number;
  streak: number;
  bestStreak: number;
  totalWorkouts: number;
  weeklyGoal: number;
  sessionsRevokedAt?: number;
  updatedAt?: string;
  deletedAt?: string | null;
  createdAt: string;
  lastWorkoutAt: string | null;
  privacy: {
    profile: 'public' | 'friends' | 'private';
    activity: 'public' | 'friends' | 'private';
    showWorkouts: boolean;
  };
  banned?: boolean;
}

export interface Credential {
  userId: ID;
  usernameLower: string;
  emailLower: string;
  password: WeightedHash;
  code: WeightedHash | null;
  codePreview: string;
  codeCreatedAt: string | null;
  codeRevoked: boolean;
  failedAttempts: number;
  lockedUntil: string | null;
  updatedAt: string;
}

export interface Session {
  id: ID;
  userId: ID;
  tokenHash: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  device: string;
  issuedAt?: string;
}

export interface WorkoutSet {
  id: ID;
  weight: number;
  reps: number;
  rpe?: number;
  /** Optional four-digit tempo: eccentric-pause-concentric-pause, e.g. "3010". */
  tempo?: string;
  /** Prescribed effort, kept separate from the achieved `rpe`. */
  targetRpe?: number;
  /** Per-set rest override in seconds. 0 is a real override, not "unset". */
  restSec?: number;
  completed: boolean;
  type: 'normal' | 'warmup' | 'drop';
}

export interface WorkoutExercise {
  id: ID;
  exerciseId: ID;
  name: string;
  muscleGroup: MuscleGroup;
  notes: string;
  sets: WorkoutSet[];
  /** Groups 2–4 exercises; rest fires after the last exercise of the round. */
  supersetId?: string;
  supersetRestSec?: number;
  /** Original exercise when this row was swapped in after a pain flag. */
  substitutedFor?: ID;
}

export type WorkoutMode = 'standard' | 'emom' | 'amrap';

export interface IntervalResult {
  rounds: number;
  partialReps: number;
  capSec: number;
}

export type WorkoutStatus = 'active' | 'paused' | 'completed';

export interface Workout {
  id: ID;
  userId: ID;
  name: string;
  status: WorkoutStatus;
  startedAt: string;
  endedAt: string | null;
  pausedAt: string | null;
  pausedMs: number;
  notes: string;
  routineId: ID | null;
  scheduleId: ID | null;
  exercises: WorkoutExercise[];
  summary: WorkoutSummary | null;
  /** Free-form session tags, stored as a set union when documents merge. */
  tags?: string[];
  mode?: WorkoutMode;
  interval?: IntervalResult | null;
  createdAt: string;
}

export interface WorkoutSummary {
  durationSec: number;
  volume: number;
  sets: number;
  reps: number;
  exercises: number;
  xpEarned: number;
  prCount: number;
  newAchievements: string[];
  completedAt: string;
}

export interface RoutineExercise {
  id: ID;
  exerciseId: ID;
  name: string;
  muscleGroup: MuscleGroup;
  targetSets: number;
  targetRepsMin: number;
  targetRepsMax: number;
  restSec: number;
  notes: string;
  tempo?: string;
  targetRpe?: number;
}

export interface Routine {
  id: ID;
  userId: ID;
  name: string;
  description: string;
  color: string;
  exercises: RoutineExercise[];
  createdAt: string;
  updatedAt: string;
}

export type ScheduleStatus = 'scheduled' | 'completed' | 'skipped';

export interface ScheduledWorkout {
  id: ID;
  userId: ID;
  routineId: ID | null;
  name: string;
  date: string; // YYYY-MM-DD
  status: ScheduleStatus;
  workoutId: ID | null;
  programId?: ID;
  programWeek?: number;
  createdAt: string;
}

export type PRType = 'weight' | 'reps' | 'volume' | 'est1rm';

export interface PersonalRecord {
  id: ID;
  userId: ID;
  exerciseId: ID;
  exerciseName: string;
  type: PRType;
  value: number;
  weight: number;
  reps: number;
  workoutId: ID;
  achievedAt: string;
}

export type GoalType = 'volume' | 'workouts' | 'duration' | 'exercise_sets' | 'bodyweight';
export type GoalPeriod = 'week' | 'month' | 'all';

export interface Goal {
  id: ID;
  userId: ID;
  type: GoalType;
  title: string;
  target: number;
  unit: string;
  period: GoalPeriod;
  exerciseId?: ID;
  startDate: string;
  endDate: string | null;
  progress: number;
  status: 'active' | 'completed' | 'archived';
  createdAt: string;
  completedAt: string | null;
}

export interface Achievement {
  key: string;
  name: string;
  description: string;
  icon: string;
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  xp: number;
  metric:
    | 'workouts'
    | 'volume_total'
    | 'volume_single'
    | 'pr_count'
    | 'streak'
    | 'sets'
    | 'distinct_exercises'
    | 'early_bird'
    | 'weekly_frequency'
    | 'goals_completed'
    | 'challenges_completed'
    | 'friends';
  threshold: number;
}

export interface UserAchievement {
  id: ID;
  userId: ID;
  achievement: string; // achievement key
  unlockedAt: string;
}

export interface XpTransaction {
  id: ID;
  userId: ID;
  amount: number;
  reason: string;
  refId: string;
  createdAt: string;
}

export type ChallengeMetric = 'workouts' | 'volume' | 'sets' | 'duration_min';

export interface Challenge {
  id: ID;
  key: string;
  title: string;
  description: string;
  metric: ChallengeMetric;
  target: number;
  period: 'weekly' | 'monthly';
  xp: number;
  startDate: string;
  endDate: string;
}

export interface ChallengeParticipant {
  id: ID;
  userId: ID;
  challengeKey: string;
  progress: number;
  joinedAt: string;
  completedAt: string | null;
}

export type FriendshipStatus = 'pending' | 'accepted' | 'declined' | 'blocked';

export interface Friendship {
  id: ID;
  requesterId: ID;
  addresseeId: ID;
  status: FriendshipStatus;
  createdAt: string;
  updatedAt: string;
}

export type PostKind = 'workout' | 'pr' | 'achievement' | 'text' | 'goal';

export interface Post {
  id: ID;
  userId: ID;
  kind: PostKind;
  body: string;
  workoutId: ID | null;
  visibility: 'public' | 'friends' | 'private';
  meta: {
    volume?: number;
    durationSec?: number;
    sets?: number;
    exercises?: number;
    label?: string;
  };
  createdAt: string;
  deletedAt: string | null;
}

export interface Comment {
  id: ID;
  postId: ID;
  userId: ID;
  body: string;
  createdAt: string;
}

export interface Like {
  id: ID;
  postId: ID;
  userId: ID;
  createdAt: string;
}

export type NotificationType =
  | 'workout'
  | 'pr'
  | 'achievement'
  | 'goal'
  | 'challenge'
  | 'friend_request'
  | 'friend_accept'
  | 'like'
  | 'comment'
  | 'system';

export interface Notification {
  id: ID;
  userId: ID;
  type: NotificationType;
  title: string;
  body: string;
  href: string;
  read: boolean;
  actorId?: ID;
  createdAt: string;
}

export type WeekStart = 'monday' | 'sunday';
export type TimeFormat = '12' | '24';
export type DateFormat = 'iso' | 'mdy' | 'dmy';

export interface UserSettings {
  userId: ID;
  unit: WeightUnit;
  theme: 'dark' | 'midnight';
  defaultRestSec: number;
  autoRestTimer: boolean;
  showRpe: boolean;
  rpeEnabled: boolean;
  weekStart: WeekStart;
  timeFormat: TimeFormat;
  dateFormat: DateFormat;
  equipmentProfileId: ID;
  cues: { sound: boolean; haptics: boolean };
  digest: { enabled: boolean; muted: NotificationType[] };
  wakeLock: boolean;
  restNotification: boolean;
  notifications: {
    workoutReminders: boolean;
    prAlerts: boolean;
    friendActivity: boolean;
    likesAndComments: boolean;
  };
  privacy: {
    defaultPostVisibility: 'public' | 'friends' | 'private';
    shareWorkoutsByDefault: boolean;
  };
  updatedAt: string;
}

export interface EquipmentProfile {
  id: ID;
  name: string;
  preset: 'commercial' | 'home' | 'hotel' | 'custom';
  tags: Equipment[];
  userId?: ID;
  createdAt: string;
  updatedAt: string;
}

export type PainSeverity = 'mild' | 'moderate' | 'severe';

export interface PainFlag {
  id: ID;
  userId: ID;
  exerciseId: ID;
  severity: PainSeverity;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  /** Severe flags stay active after expiry until the user clears them explicitly. */
  clearedAt: string | null;
  updatedAt: string;
}

export type ProgressionRule =
  | { kind: 'linear_percent'; percent: number }
  | { kind: 'linear_absolute'; incrementKg: number }
  | { kind: 'add_reps_then_load'; maxReps: number; incrementKg: number }
  | { kind: 'percent_wave'; percent: number }
  | { kind: 'rpe_target'; startRpe: number; step: number };

export interface ProgramWeek {
  week: number;
  loadMultiplier: number;
  loadDeltaKg: number;
  repsDelta: number;
  targetRpe: number;
  deload: boolean;
  setsMultiplier: number;
}

export interface Program {
  id: ID;
  userId: ID;
  name: string;
  weeks: number;
  routineId: ID;
  progression: ProgressionRule;
  deloadWeek: number | null;
  startDate: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface BodyweightEntry {
  id: ID;
  userId: ID;
  kg: number;
  date: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export interface Report {
  id: ID;
  reporterId: ID;
  targetUserId: ID;
  reason: string;
  createdAt: string;
}

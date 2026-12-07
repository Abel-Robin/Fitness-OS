import type {
  Achievement,
  Challenge,
  Comment,
  Credential,
  Exercise,
  Friendship,
  Goal,
  Like,
  Notification,
  PersonalRecord,
  Post,
  Profile,
  Report,
  Routine,
  ScheduledWorkout,
  Session,
  UserAchievement,
  UserSettings,
  Workout,
  XpTransaction,
  ChallengeParticipant,
} from './types';

/**
 * Persistent client store.
 *
 * The app persists all domain records through this module. It mirrors the SQL
 * schema in /supabase/migrations so a hosted Postgres deployment can host the
 * same records. Records are versioned and written atomically per table.
 */

const DB_KEY = 'forge.db.v1';

export interface Database {
  profiles: Profile[];
  credentials: Credential[];
  sessions: Session[];
  exercises: Exercise[];
  workouts: Workout[];
  routines: Routine[];
  schedule: ScheduledWorkout[];
  records: PersonalRecord[];
  goals: Goal[];
  achievements: UserAchievement[];
  xp: XpTransaction[];
  challenges: ChallengeParticipant[];
  friendships: Friendship[];
  posts: Post[];
  comments: Comment[];
  likes: Like[];
  notifications: Notification[];
  settings: UserSettings[];
  reports: Report[];
  attempts: { key: string; at: number }[];
}

const empty = (): Database => ({
  profiles: [],
  credentials: [],
  sessions: [],
  exercises: [],
  workouts: [],
  routines: [],
  schedule: [],
  records: [],
  goals: [],
  achievements: [],
  xp: [],
  challenges: [],
  friendships: [],
  posts: [],
  comments: [],
  likes: [],
  notifications: [],
  settings: [],
  reports: [],
  attempts: [],
});

let cache: Database | null = null;
let version = 0;
const listeners = new Set<() => void>();
let persistListener: (() => void) | null = null;

/** Registered by the persistence backend to mirror writes (cloud sync). */
export function setPersistListener(fn: (() => void) | null) {
  persistListener = fn;
}

function load(): Database {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Database>;
      cache = { ...empty(), ...parsed };
    } else {
      cache = empty();
    }
  } catch {
    cache = empty();
  }
  return cache;
}

export function db(): Database {
  return load();
}

export function persist() {
  if (!cache) return;
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(cache));
  } catch (err) {
    console.error('Failed to persist database', err);
  }
  version++;
  listeners.forEach((l) => l());
  persistListener?.();
}

export function write<T>(fn: (d: Database) => T): T {
  const d = load();
  const result = fn(d);
  persist();
  return result;
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getVersion() {
  return version;
}

/** Replace the entire database (import / reset). */
export function replaceDatabase(next: Partial<Database>) {
  cache = { ...empty(), ...next };
  persist();
}

export function clearDatabase() {
  cache = empty();
  localStorage.removeItem(DB_KEY);
  persist();
}

export function table<K extends keyof Database>(name: K): Database[K] {
  return load()[name];
}

export function insertRow<K extends keyof Database>(name: K, row: Database[K][number]) {
  write((d) => {
    (d[name] as unknown[]).push(row);
  });
  return row;
}

export function updateRow<K extends keyof Database>(
  name: K,
  id: string,
  patch: Partial<Database[K][number]>,
) {
  write((d) => {
    const rows = d[name] as unknown as { id: string }[];
    const idx = rows.findIndex((r) => r.id === id);
    if (idx >= 0) Object.assign(rows[idx], patch);
  });
}

export function deleteRow<K extends keyof Database>(name: K, id: string) {
  write((d) => {
    const rows = d[name] as unknown as { id: string }[];
    d[name] = rows.filter((r) => r.id !== id) as Database[K];
  });
}

export function findBy<K extends keyof Database>(
  name: K,
  pred: (row: Database[K][number]) => boolean,
): Database[K][number] | undefined {
  return (load()[name] as Database[K][number][]).find(pred);
}

export function filterBy<K extends keyof Database>(
  name: K,
  pred: (row: Database[K][number]) => boolean,
): Database[K][number][] {
  return (load()[name] as Database[K][number][]).filter(pred);
}

/** Seed reference data once, preserving user data. */
export function seedOnce(key: string, fn: () => void) {
  const marker = `forge.seed.${key}`;
  if (localStorage.getItem(marker)) return;
  fn();
  localStorage.setItem(marker, '1');
}

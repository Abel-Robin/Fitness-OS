import type {
  Achievement,
  BodyweightEntry,
  Challenge,
  Comment,
  Credential,
  EquipmentProfile,
  Exercise,
  Friendship,
  Goal,
  Like,
  Notification,
  PainFlag,
  PersonalRecord,
  Post,
  Profile,
  Program,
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
import { defaultEquipmentProfiles } from './seed/equipmentProfiles';

/**
 * Persistent client store.
 *
 * The app persists all domain records through this module. It mirrors the SQL
 * schema in /supabase/migrations so a hosted Postgres deployment can host the
 * same records. Records are versioned and written atomically per table.
 *
 * Storage format: `{ schemaVersion, data }` under the original key
 * `forge.db.v1`. Documents written before the envelope existed (a bare
 * database object) are still readable: `migrateDocument` unwraps either shape
 * and fills every field added since. Exports intentionally serialise the bare
 * `Database` (see `exportDocument`) so older exports stay importable.
 */

const DB_KEY = 'forge.db.v1';

/** Bump when a persisted field or collection is added. */
export const SCHEMA_VERSION = 3;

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
  equipmentProfiles: EquipmentProfile[];
  painFlags: PainFlag[];
  programs: Program[];
  bodyweights: BodyweightEntry[];
  attempts: { key: string; at: number }[];
  outbox: { id: string; to: string; subject: string; body: string; createdAt: string }[];
  passwordResets: {
    id: string;
    emailLower: string;
    tokenHash: string;
    expiresAt: string;
    used: boolean;
    createdAt: string;
  }[];
}

export interface Envelope {
  schemaVersion: number;
  data: Database;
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
  equipmentProfiles: defaultEquipmentProfiles(),
  painFlags: [],
  programs: [],
  bodyweights: [],
  attempts: [],
  outbox: [],
  passwordResets: [],
});

/**
 * Lossless migration. Accepts a bare legacy database or an envelope and
 * returns a complete current document; every added field gets the value that
 * preserves the old behaviour.
 */
export function migrateDocument(parsed: unknown): Database {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return empty();
  const raw = parsed as Record<string, unknown>;
  const source =
    raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
      ? (raw.data as Record<string, unknown>)
      : raw;
  const base = empty();
  const doc = { ...base } as Record<string, unknown>;
  for (const key of Object.keys(base) as (keyof Database)[]) {
    const value = source[key];
    if (key === 'equipmentProfiles') {
      doc[key] =
        Array.isArray(value) && value.length
          ? (value as EquipmentProfile[])
          : defaultEquipmentProfiles();
      continue;
    }
    doc[key] = Array.isArray(value) ? value : base[key];
  }
  const workouts = (doc.workouts as Workout[]).map((w) => ({
    ...w,
    tags: Array.isArray(w.tags) ? w.tags : [],
    mode: w.mode ?? 'standard',
    interval: w.interval ?? null,
    exercises: (w.exercises ?? []).map((ex) => ({ ...ex, sets: ex.sets ?? [] })),
  }));
  doc.workouts = workouts;
  const settings = (doc.settings as UserSettings[]).map((s) => ({
    ...s,
    weekStart: s.weekStart ?? 'monday',
    timeFormat: s.timeFormat ?? '24',
    dateFormat: s.dateFormat ?? 'iso',
    equipmentProfileId: s.equipmentProfileId ?? 'eqp_commercial',
    cues: { sound: s.cues?.sound ?? true, haptics: s.cues?.haptics ?? true },
    digest: { enabled: s.digest?.enabled ?? false, muted: s.digest?.muted ?? [] },
    wakeLock: s.wakeLock ?? false,
    restNotification: s.restNotification ?? false,
  }));
  doc.settings = settings;
  return doc as unknown as Database;
}

export function exportDocument(doc: Database = db()): Database {
  return doc;
}

let cache: Database | null = null;
let version = 0;
const listeners = new Set<() => void>();
let persistListener: (() => void) | null = null;

/** Registered by the persistence backend to mirror writes (cloud sync). */
export function setPersistListener(fn: (() => void) | null) {
  persistListener = fn;
}

function isValidShape(parsed: unknown): boolean {
  return !!parsed && typeof parsed === 'object' && !Array.isArray(parsed);
}

function load(): Database {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        // unparsable: quarantine
        localStorage.setItem(`${DB_KEY}.corrupt.${Date.now()}`, raw);
        localStorage.removeItem(DB_KEY);
        window.dispatchEvent(new CustomEvent('forge:corrupt'));
        cache = empty();
        return cache;
      }
      if (!isValidShape(parsed)) {
        localStorage.setItem(`${DB_KEY}.corrupt.${Date.now()}`, raw);
        localStorage.removeItem(DB_KEY);
        window.dispatchEvent(new CustomEvent('forge:corrupt'));
        cache = empty();
        return cache;
      }
      cache = migrateDocument(parsed);
    } else {
      cache = empty();
    }
  } catch {
    cache = empty();
  }
  return cache;
}

// Cross-tab sync: re-read on storage events.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== DB_KEY) return;
    cache = null;
    try {
      const raw = e.newValue;
      cache = raw ? migrateDocument(JSON.parse(raw)) : empty();
    } catch {
      cache = empty();
    }
    listeners.forEach((l) => l());
  });
}

export function db(): Database {
  return load();
}

export function persist() {
  if (!cache) return;
  try {
    // Normalise on the way out too, so a record written by older code still
    // lands with every current field.
    const envelope: Envelope = { schemaVersion: SCHEMA_VERSION, data: migrateDocument(cache) };
    localStorage.setItem(DB_KEY, JSON.stringify(envelope));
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

/** Test-only: drop the in-memory cache so load() re-reads localStorage. */
export function __resetCacheForTests() {
  cache = null;
}

/** Replace the entire database (import / reset). Accepts legacy or envelope. */
export function replaceDatabase(next: Partial<Database> | Envelope) {
  const candidate =
    'data' in next && next.data && typeof next.data === 'object'
      ? (next as Envelope).data
      : (next as Partial<Database>);
  cache = migrateDocument(candidate);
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

/**
 * Pure, I/O-free three-way merge for the document store.
 *
 * Collections are split into:
 *   - append-only: attempts, posts, notifications, xp (id-union, no overwrite)
 *   - mutable: everything else (per-record newest-wins by updatedAt, tie-broken by deviceId)
 *
 * Tombstones (deletedAt) are kept for 30 days so a delete on one side beats an
 * older edit on the other; they are then compacted.
 *
 * Credentials, sessions and rate-limit attempts are never merged by callers.
 *
 * Progress photos are deliberately absent from this document: they live in
 * IndexedDB (`src/lib/photos.ts`) and are never exported, mirrored or merged.
 */

export const TOMBSTONE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const MERGE_SCHEMA_VERSION = 2;

export interface MergeRecord {
  id: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

export type MergeCollectionKind = 'append' | 'mutable';

export interface MergeInput<T extends MergeRecord> {
  ancestor: T[] | null;
  left: T[];
  right: T[];
  kind: MergeCollectionKind;
  now?: number; // ms epoch, for tombstone expiry
  leftDeviceId?: string;
  rightDeviceId?: string;
}

function ts(v: string | undefined | null): number {
  if (!v) return 0;
  const n = Date.parse(v);
  return Number.isFinite(n) ? n : 0;
}

function pickWinner<T extends MergeRecord>(a: T, b: T, tieBreakDeviceId?: string): T {
  const ta = ts(a.updatedAt ?? a.deletedAt ?? null);
  const tb = ts(b.updatedAt ?? b.deletedAt ?? null);
  if (ta !== tb) return ta > tb ? a : b;
  // tie-break: deterministic by deviceId (passed via record? use a stable field)
  // Records carry no deviceId; caller supplies via closure capture below.
  return a; // placeholder, overridden by mergeMutable
}

export function mergeAppendOnly<T extends MergeRecord>(left: T[], right: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const r of [...left, ...right]) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    out.push(r);
  }
  return out;
}

export function mergeMutable<T extends MergeRecord>(
  ancestor: T[] | null,
  left: T[],
  right: T[],
  now: number = Date.now(),
  leftDeviceId: string = '',
  rightDeviceId: string = '',
): T[] {
  const byId = new Map<string, { left?: T; right?: T; ancestor?: T }>();
  const ids = new Set<string>();
  for (const r of left) ids.add(r.id);
  for (const r of right) ids.add(r.id);
  if (ancestor) for (const r of ancestor) ids.add(r.id);

  const leftMap = new Map(left.map((r) => [r.id, r]));
  const rightMap = new Map(right.map((r) => [r.id, r]));
  const ancMap = new Map((ancestor || []).map((r) => [r.id, r]));

  const out: T[] = [];
  for (const id of ids) {
    const L = leftMap.get(id);
    const R = rightMap.get(id);
    const A = ancMap.get(id);

    // tombstone expiry: drop tombstones older than TTL
    const isExpiredTombstone = (r: T | undefined) => {
      if (!r || !r.deletedAt) return false;
      return now - ts(r.deletedAt) > TOMBSTONE_TTL_MS;
    };

    if (L && isExpiredTombstone(L) && !R) continue; // compacted
    if (R && isExpiredTombstone(R) && !L) continue;

    if (L && !R) {
      // deleted on right? check ancestor presence + tombstone on right already handled (R undefined means removed)
      // If ancestor had it and right deleted it, R would be a tombstone; here R undefined means never existed on right -> keep L
      out.push(L);
      continue;
    }
    if (!L && R) {
      out.push(R);
      continue;
    }
    if (!L || !R) continue;

    // both present
    // tombstone precedence: if either is a tombstone newer than the other's updatedAt, tombstone wins
    const lTomb = !!L.deletedAt;
    const rTomb = !!R.deletedAt;
    const lTime = ts(L.deletedAt ?? L.updatedAt);
    const rTime = ts(R.deletedAt ?? R.updatedAt);

    if (lTomb && !rTomb && lTime >= ts(R.updatedAt)) {
      if (isExpiredTombstone(L)) continue;
      out.push(L);
      continue;
    }
    if (rTomb && !lTomb && rTime >= ts(L.updatedAt)) {
      if (isExpiredTombstone(R)) continue;
      out.push(R);
      continue;
    }
    if (lTomb && rTomb) {
      const winner = lTime >= rTime ? L : R;
      if (isExpiredTombstone(winner)) continue;
      out.push(winner);
      continue;
    }

    // neither tombstone: newest updatedAt wins, tie-break by deviceId
    const lU = ts(L.updatedAt);
    const rU = ts(R.updatedAt);
    if (lU !== rU) {
      out.push(lU > rU ? L : R);
    } else {
      // tie-break: lower deviceId wins (deterministic)
      const ld = leftDeviceId || '';
      const rd = rightDeviceId || '';
      out.push(ld <= rd ? L : R);
    }
  }
  // compact: remove expired tombstones already skipped above
  return out;
}

/** Session tags merge as a set union per workout, independent of which side won. */
function mergeWorkoutTags<T extends MergeRecord & { tags?: string[] }>(
  merged: T[],
  left: T[],
  right: T[],
): T[] {
  const leftTags = new Map(left.map((r) => [r.id, r.tags ?? []]));
  const rightTags = new Map(right.map((r) => [r.id, r.tags ?? []]));
  return merged.map((row) => {
    const union = new Set<string>([
      ...(row.tags ?? []),
      ...(leftTags.get(row.id) ?? []),
      ...(rightTags.get(row.id) ?? []),
    ]);
    return { ...row, tags: [...union].sort() };
  });
}

export function mergeCollections<T extends MergeRecord>(
  kind: MergeCollectionKind,
  ancestor: T[] | null,
  left: T[],
  right: T[],
  now?: number,
  leftDeviceId?: string,
  rightDeviceId?: string,
): T[] {
  if (kind === 'append') return mergeAppendOnly(left, right);
  return mergeMutable(ancestor, left, right, now, leftDeviceId, rightDeviceId);
}

export function threeWayMerge<T extends Record<string, any>>(
  ancestor: T | null,
  left: T,
  right: T,
  now: number = Date.now(),
  leftDeviceId: string = '',
  rightDeviceId: string = '',
): T {
  const out: any = { ...left };
  // collection-level merge for known array fields
  const appendKeys = new Set(['attempts', 'posts', 'notifications', 'xp']);
  const mutableKeys = new Set([
    'profiles',
    'workouts',
    'routines',
    'schedule',
    'records',
    'goals',
    'achievements',
    'challenges',
    'friendships',
    'comments',
    'likes',
    'settings',
    'reports',
    'exercises',
    'credentials',
    'equipmentProfiles',
    'painFlags',
    'programs',
    'bodyweights',
  ]);
  for (const key of Object.keys({ ...left, ...right, ...(ancestor || {}) })) {
    const lv = left[key];
    const rv = right[key];
    const av = ancestor ? ancestor[key] : null;
    if (Array.isArray(lv) || Array.isArray(rv)) {
      const kind: MergeCollectionKind = appendKeys.has(key) ? 'append' : 'mutable';
      const L = Array.isArray(lv) ? lv : [];
      const R = Array.isArray(rv) ? rv : [];
      const A = Array.isArray(av) ? av : null;
      const merged = mergeCollections(kind, A, L, R, now, leftDeviceId, rightDeviceId);
      out[key] = key === 'workouts' ? mergeWorkoutTags(merged, L, R) : merged;
    } else if (lv !== undefined) {
      // scalar: newest by envelope updatedAt handled by caller; keep left
      out[key] = lv;
    } else {
      out[key] = rv;
    }
  }
  return out as T;
}

import type { PersonalRecord, PRType } from './types';
import { calendarDaysBetween, keyToLocalDate } from './week';

/**
 * PR hall of fame.
 *
 * A "current" record is the best value ever achieved for an exercise and PR
 * kind. Superseded attempts never accumulate: only the best row per
 * exercise+kind survives. Day counts use calendar dates, so they are
 * independent of the week-start setting and are zero on the day itself.
 */

export const PR_KIND_LABEL: Record<PRType, string> = {
  weight: 'Heaviest set',
  reps: 'Most reps',
  volume: 'Best set volume',
  est1rm: 'Estimated 1RM',
};

export const PR_KINDS: PRType[] = ['weight', 'reps', 'volume', 'est1rm'];

export function daysStanding(achievedAt: string, now: Date): number {
  const achieved = new Date(achievedAt);
  return Math.max(0, calendarDaysBetween(achieved, now));
}

export interface CurrentRecord {
  record: PersonalRecord;
  days: number;
}

export interface ExerciseFame {
  exerciseId: string;
  exerciseName: string;
  records: CurrentRecord[];
  latestAt: string;
}

function better(a: PersonalRecord, b: PersonalRecord): PersonalRecord {
  if (a.value !== b.value) return a.value > b.value ? a : b;
  return a.achievedAt > b.achievedAt ? a : b;
}

export function currentRecords(records: PersonalRecord[]): PersonalRecord[] {
  const map = new Map<string, PersonalRecord>();
  records.forEach((r) => {
    if (!PR_KINDS.includes(r.type)) return;
    const key = `${r.exerciseId}:${r.type}`;
    const existing = map.get(key);
    map.set(key, existing ? better(existing, r) : r);
  });
  return [...map.values()];
}

export function hallOfFame(records: PersonalRecord[], now: Date): ExerciseFame[] {
  const groups = new Map<string, PersonalRecord[]>();
  currentRecords(records).forEach((r) => {
    const rows = groups.get(r.exerciseId) ?? [];
    rows.push(r);
    groups.set(r.exerciseId, rows);
  });
  return [...groups.entries()]
    .map(([exerciseId, rows]) => {
      const ordered = [...rows].sort((a, b) => PR_KINDS.indexOf(a.type) - PR_KINDS.indexOf(b.type));
      const latestAt = ordered.reduce((max, r) => (r.achievedAt > max ? r.achievedAt : max), '');
      return {
        exerciseId,
        exerciseName: ordered[0].exerciseName,
        records: ordered.map((record) => ({ record, days: daysStanding(record.achievedAt, now) })),
        latestAt,
      };
    })
    .sort(
      (a, b) =>
        b.latestAt.localeCompare(a.latestAt) || a.exerciseName.localeCompare(b.exerciseName),
    );
}

/** Longest run of consecutive calendar days in a set of YYYY-MM-DD keys. */
export function bestStreakFromKeys(keys: Iterable<string>): number {
  const sorted = [...new Set(keys)].sort();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const key of sorted) {
    const cur = keyToLocalDate(key);
    run = prev && calendarDaysBetween(prev, cur) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = cur;
  }
  return best;
}

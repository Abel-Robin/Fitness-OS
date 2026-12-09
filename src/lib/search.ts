/**
 * History search over completed sessions. Runs entirely on local data, folds
 * case and accents, matches a tag only as a whole tag, and ranks matches by
 * field weight then recency. The index is built lazily on first use.
 */

export interface SearchableExercise {
  exerciseId: string;
  name: string;
}

export interface SearchableWorkout {
  id: string;
  name: string;
  notes: string;
  tags?: string[];
  startedAt: string;
  endedAt: string | null;
  exercises: SearchableExercise[];
}

export interface SearchOptions {
  query?: string;
  tag?: string;
  exerciseId?: string;
}

export interface SearchHit<T extends SearchableWorkout> {
  workout: T;
  score: number;
}

export function foldText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function normaliseTag(value: string): string {
  return foldText(value);
}

interface IndexEntry {
  name: string;
  notes: string;
  tags: Set<string>;
  exerciseNames: string;
  exerciseIds: Set<string>;
}

const indexCache = new WeakMap<object, Map<string, IndexEntry>>();

export function buildSearchIndex<T extends SearchableWorkout>(
  workouts: T[],
): Map<string, IndexEntry> {
  const map = new Map<string, IndexEntry>();
  workouts.forEach((w) => {
    map.set(w.id, {
      name: foldText(w.name),
      notes: foldText(w.notes ?? ''),
      tags: new Set((w.tags ?? []).map(normaliseTag)),
      exerciseNames: foldText(w.exercises.map((e) => e.name).join(' ')),
      exerciseIds: new Set(w.exercises.map((e) => e.exerciseId)),
    });
  });
  return map;
}

function indexFor<T extends SearchableWorkout>(workouts: T[]): Map<string, IndexEntry> {
  const cached = indexCache.get(workouts);
  if (cached) return cached;
  const built = buildSearchIndex(workouts);
  indexCache.set(workouts, built);
  return built;
}

function recency(w: SearchableWorkout): string {
  return w.endedAt ?? w.startedAt;
}

/**
 * Empty query returns the unfiltered list in its existing order. Any other
 * query returns matches ranked by score, then most recent first.
 */
export function searchSessions<T extends SearchableWorkout>(
  workouts: T[],
  options: SearchOptions = {},
): T[] {
  const query = foldText(options.query ?? '');
  const tag = options.tag ? normaliseTag(options.tag) : '';
  const index = indexFor(workouts);

  const filtered = workouts.filter((w) => {
    if (options.exerciseId && !index.get(w.id)?.exerciseIds.has(options.exerciseId)) return false;
    if (tag && !index.get(w.id)?.tags.has(tag)) return false;
    return true;
  });

  if (!query) return filtered;

  const hits: SearchHit<T>[] = [];
  filtered.forEach((w) => {
    const entry = index.get(w.id)!;
    let score = 0;
    if (entry.name === query) score += 5;
    else if (entry.name.includes(query)) score += 3;
    if (entry.exerciseNames.includes(query)) score += 2;
    if (entry.tags.has(query)) score += 2;
    if (entry.notes.includes(query)) score += 1;
    if (score > 0) hits.push({ workout: w, score });
  });

  return hits
    .sort(
      (a, b) =>
        b.score - a.score ||
        recency(b.workout).localeCompare(recency(a.workout)) ||
        a.workout.id.localeCompare(b.workout.id),
    )
    .map((h) => h.workout);
}

/** Parse a comma-separated tag field into a normalised, de-duplicated set union. */
export function parseTagInput(value: string): string[] {
  const seen = new Set<string>();
  return value
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .filter((t) => {
      const key = normaliseTag(t);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

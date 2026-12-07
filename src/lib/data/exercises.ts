import type { Exercise } from '../types';
import { db, filterBy, findBy, write } from '../store';
import { seedExercises } from '../seed/exercises';

/** Seed the shared exercise library on first run. */
export function ensureExerciseLibrary() {
  if (db().exercises.some((e) => !e.isCustom)) return;
  const rows = seedExercises();
  const existing = new Set(db().exercises.map((e) => e.id));
  const additions = rows.filter((r) => !existing.has(r.id));
  if (!additions.length) return;
  write((d) => d.exercises.push(...additions));
}

export function allExercises(userId: string | null): Exercise[] {
  return db()
    .exercises.filter((e) => !e.isCustom || (userId && e.ownerId === userId))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function exerciseById(id: string): Exercise | undefined {
  return findBy('exercises', (e) => e.id === id);
}

export function customExercises(userId: string): Exercise[] {
  return filterBy('exercises', (e) => e.isCustom && e.ownerId === userId);
}

export function searchExercises(
  userId: string | null,
  opts: {
    query?: string;
    group?: string;
    equipment?: string;
    difficulty?: string;
    customOnly?: boolean;
  } = {},
): Exercise[] {
  const q = opts.query?.trim().toLowerCase() ?? '';
  return allExercises(userId).filter((e) => {
    if (opts.customOnly && !e.isCustom) return false;
    if (opts.group && opts.group !== 'All' && e.muscleGroup !== opts.group) return false;
    if (opts.equipment && opts.equipment !== 'All' && e.equipment !== opts.equipment) return false;
    if (opts.difficulty && opts.difficulty !== 'All' && e.difficulty !== opts.difficulty)
      return false;
    if (!q) return true;
    return (
      e.name.toLowerCase().includes(q) ||
      e.muscleGroup.toLowerCase().includes(q) ||
      e.equipment.toLowerCase().includes(q) ||
      e.secondary.some((s) => s.toLowerCase().includes(q))
    );
  });
}

export function groupsAvailable(exercises: Exercise[]): string[] {
  return [...new Set(exercises.map((e) => e.muscleGroup))].sort();
}

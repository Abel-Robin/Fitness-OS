import type { Workout, WorkoutExercise } from './types';

/**
 * Print model for a workout sheet. It deliberately contains no timers, buttons
 * or logged results — only what goes on paper plus blank columns to fill in.
 */

export interface PrintRow {
  setNumber: number;
  setType: string;
  targetReps: string;
  tempo: string;
  targetRpe: string;
  blankReps: true;
  blankWeight: true;
}

export interface PrintExercise {
  name: string;
  muscleGroup: string;
  prescribedSets: number;
  tempo: string;
  rows: PrintRow[];
  notes: string;
}

export interface PrintSheet {
  title: string;
  date: string;
  mode: string;
  exercises: PrintExercise[];
  totalSets: number;
  interactiveState: false;
}

function tempoOf(ex: WorkoutExercise): string {
  const tempos = new Set((ex.sets ?? []).map((s) => s.tempo).filter(Boolean));
  return tempos.size ? [...tempos].join(', ') : '—';
}

export function printSheetModel(workout: Workout, date: string): PrintSheet {
  const exercises: PrintExercise[] = workout.exercises.map((ex) => ({
    name: ex.name,
    muscleGroup: ex.muscleGroup,
    prescribedSets: ex.sets.length,
    tempo: tempoOf(ex),
    notes: ex.notes,
    rows: ex.sets.map((set, i) => ({
      setNumber: i + 1,
      setType: set.type,
      targetReps: String(set.reps),
      tempo: set.tempo ?? '—',
      targetRpe: typeof set.targetRpe === 'number' ? String(set.targetRpe) : '—',
      blankReps: true as const,
      blankWeight: true as const,
    })),
  }));
  return {
    title: workout.name,
    date,
    mode: workout.mode ?? 'standard',
    exercises,
    totalSets: exercises.reduce((a, e) => a + e.prescribedSets, 0),
    interactiveState: false,
  };
}

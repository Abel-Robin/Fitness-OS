import type { Program, ProgressionRule, ScheduledWorkout } from '../types';
import { db, filterBy, findBy, write } from '../store';
import { nowISO, toDateKey, uid } from '../utils';
import { addCalendarDays, keyToLocalDate } from '../week';
import { awardProgramCompletion } from './insights';
import { buildProgramWeeks, validateProgramWeeks } from '../program';

export function programsFor(userId: string): Program[] {
  return filterBy('programs', (p) => p.userId === userId && !p.deletedAt).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

export function programById(id: string): Program | undefined {
  return findBy('programs', (p) => p.id === id && !p.deletedAt);
}

export interface ProgramInput {
  name: string;
  weeks: number;
  routineId: string;
  progression: ProgressionRule;
  deloadWeek: number | null;
  startDate: string;
}

export function createProgram(userId: string, input: ProgramInput): Program {
  const validation = validateProgramWeeks(input.weeks);
  if (!validation.ok) throw new Error(validation.error);
  if (!input.routineId) throw new Error('Choose a routine for the program.');
  const now = nowISO();
  const program: Program = {
    id: uid('pgm'),
    userId,
    name: input.name.trim() || 'Training block',
    weeks: input.weeks,
    routineId: input.routineId,
    progression: input.progression,
    deloadWeek: input.deloadWeek,
    startDate: input.startDate,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  write((d) => d.programs.push(program));
  return program;
}

export function updateProgram(id: string, patch: Partial<Program>, confirmReplace = false) {
  const existing = programById(id);
  if (!existing) throw new Error('Program not found.');
  const hasCompleted = programSessions(id).some((s) => s.status === 'completed');
  if (hasCompleted && !confirmReplace) {
    throw new Error('Sessions already exist — confirm before regenerating future weeks.');
  }
  write((d) => {
    const row = d.programs.find((p) => p.id === id);
    if (!row) return;
    Object.assign(row, patch, { updatedAt: nowISO() });
  });
}

/** Deleting a block leaves completed workout history untouched. */
export function deleteProgram(id: string) {
  write((d) => {
    const row = d.programs.find((p) => p.id === id);
    if (row) {
      row.deletedAt = nowISO();
      row.updatedAt = row.deletedAt;
    }
    d.schedule = d.schedule.filter((s) => s.programId !== id);
  });
}

export function programSessions(programId: string): ScheduledWorkout[] {
  return filterBy('schedule', (s) => s.programId === programId).sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}

/** Fill scheduled sessions for every week of the block from the weekly template. */
export function scheduleProgram(program: Program, weeklyDayOffsets: number[]): ScheduledWorkout[] {
  const routine = db().routines.find((r) => r.id === program.routineId);
  if (!routine) throw new Error('The program routine no longer exists.');
  const start = keyToLocalDate(program.startDate);
  const existing = new Set(programSessions(program.id).map((s) => s.date));
  const created: ScheduledWorkout[] = [];
  for (let week = 1; week <= program.weeks; week++) {
    weeklyDayOffsets.forEach((offset) => {
      const date = toDateKey(addCalendarDays(start, (week - 1) * 7 + offset));
      if (existing.has(date)) return;
      const row: ScheduledWorkout = {
        id: uid('sch'),
        userId: program.userId,
        routineId: program.routineId,
        name: `${program.name} · W${week} · ${routine.name}`,
        date,
        status: 'scheduled',
        workoutId: null,
        createdAt: nowISO(),
        programId: program.id,
        programWeek: week,
      };
      created.push(row);
    });
  }
  if (created.length) write((d) => d.schedule.push(...created));
  return created;
}

export function programWeeks(program: Program) {
  return buildProgramWeeks(program);
}

/**
 * Award the block only when every scheduled session is completed. The ledger
 * refId is the program id, so recomputing never pays twice.
 */
export function syncProgramCompletion(userId: string, programId: string): number {
  const program = programById(programId);
  if (!program) return 0;
  const sessions = programSessions(programId);
  if (!sessions.length) return 0;
  if (sessions.some((s) => s.status !== 'completed')) return 0;
  return awardProgramCompletion(userId, programId);
}

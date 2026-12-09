import { beforeEach, describe, expect, it } from 'vitest';
import { __resetCacheForTests, db, write } from '../store';
import { toDateKey } from '../utils';
import {
  createRoutine,
  deleteRoutine,
  duplicateRoutine,
  repeatWeek,
  routineById,
  routinesFor,
  scheduleCountForRoutine,
  scheduleWorkout,
  scheduledFor,
  skipScheduled,
  todaySchedule,
  unschedule,
  upcomingSchedule,
  updateRoutine,
  weekSchedule,
} from './routines';

const exRow = (id: string, name: string) => ({
  id,
  exerciseId: `ex_${id}`,
  name,
  muscleGroup: 'Chest' as const,
  targetSets: 3,
  targetRepsMin: 6,
  targetRepsMax: 10,
  restSec: 90,
  notes: '',
});

describe('routines', () => {
  beforeEach(() => {
    localStorage.clear();
    __resetCacheForTests();
  });

  it('creates, lists and reads routines', () => {
    const created = createRoutine('u1', {
      name: '  Upper  ',
      description: ' Press day ',
      color: '#fff',
      exercises: [exRow('a', 'Bench')],
    });
    expect(created.name).toBe('Upper');
    expect(created.description).toBe('Press day');
    expect(created.exercises[0].id).toMatch(/^rte/);

    createRoutine('u1', {
      name: '   ',
      description: '',
      color: '#000',
      exercises: [],
    });
    expect(routinesFor('u1').some((r) => r.name === 'Untitled routine')).toBe(true);
    expect(routinesFor('u2')).toHaveLength(0);
    expect(routineById(created.id)?.name).toBe('Upper');
    expect(routineById('nope')).toBeUndefined();
  });

  it('updates routines and tolerates missing ones', () => {
    const r = createRoutine('u1', {
      name: 'Pull',
      description: '',
      color: '#111',
      exercises: [exRow('a', 'Row')],
    });

    const updated = updateRoutine(r.id, {
      name: '   ',
      description: '   ',
      color: '#222',
      exercises: [
        { ...exRow('b', 'Curl'), id: 'keep-me' } as never,
        { ...exRow('c', 'Shrug'), id: undefined } as never,
        { ...exRow('d', 'Fly'), id: '' } as never,
      ],
    });
    expect(updated?.name).toBe('Pull');
    expect(updated?.description).toBe('');
    expect(updated?.color).toBe('#222');
    expect(updated?.exercises[0].id).toBe('keep-me');
    // `??` fills a missing id but keeps an explicit empty string.
    expect(updated?.exercises[1].id).toMatch(/^rte/);
    expect(updated?.exercises[2].id).toBe('');

    expect(
      updateRoutine('missing', { name: 'x', description: '', color: '', exercises: [] }),
    ).toBeNull();
  });

  it('duplicates and deletes routines including schedule rows', () => {
    const r = createRoutine('u1', {
      name: 'Legs',
      description: 'Squat',
      color: '#333',
      exercises: [exRow('a', 'Squat')],
    });
    const copy = duplicateRoutine(r.id)!;
    expect(copy.name).toBe('Legs copy');
    expect(copy.id).not.toBe(r.id);
    expect(copy.exercises[0].id).not.toBe(r.exercises[0].id);
    expect(duplicateRoutine('missing')).toBeNull();

    const date = toDateKey();
    scheduleWorkout('u1', date, r.id);
    expect(db().schedule).toHaveLength(1);
    deleteRoutine(r.id);
    expect(routineById(r.id)).toBeUndefined();
    expect(db().schedule).toHaveLength(0);
  });

  it('schedules sessions idempotently and derives names', () => {
    const r = createRoutine('u1', {
      name: 'Push',
      description: '',
      color: '#444',
      exercises: [],
    });
    const date = toDateKey();

    const first = scheduleWorkout('u1', date, r.id);
    expect(first.name).toBe('Push');
    const again = scheduleWorkout('u1', date, r.id);
    expect(again.id).toBe(first.id);

    const named = scheduleWorkout('u1', date, null, 'Custom Session');
    expect(named.name).toBe('Custom Session');
    // Dedupe keys on (user, date, routineId): a later call reuses the first row.
    const unnamed = scheduleWorkout('u1', date, null);
    expect(unnamed.id).toBe(named.id);
    expect(unnamed.name).toBe('Custom Session');

    expect(scheduleCountForRoutine(r.id)).toBe(1);
    expect(scheduledFor('u1')).toHaveLength(2);
    expect(scheduledFor('u1', date)).toHaveLength(2);
    expect(scheduledFor('u1', '1999-01-01')).toHaveLength(0);

    expect(todaySchedule('u1')?.date).toBe(date);
    skipScheduled(first.id);
    skipScheduled('missing');
    expect(db().schedule.find((s) => s.id === first.id)?.status).toBe('skipped');
    expect(scheduleCountForRoutine(r.id)).toBe(0);

    unschedule(named.id);
    expect(scheduledFor('u1')).toHaveLength(1);
    expect(todaySchedule('u2')).toBeNull();

    // Only a skipped routine row remains, so there is no session today.
    expect(todaySchedule('u1')).toBeNull();
    expect(scheduleCountForRoutine(null as unknown as string)).toBe(0);
  });

  it('lists upcoming and weekly schedules', () => {
    const today = new Date();
    const inThree = new Date(today.getTime() + 3 * 86400000);
    const inTen = new Date(today.getTime() + 10 * 86400000);
    const yesterday = new Date(today.getTime() - 86400000);

    scheduleWorkout('u1', toDateKey(inThree), null, 'Soon');
    scheduleWorkout('u1', toDateKey(inTen), null, 'Later');
    scheduleWorkout('u1', toDateKey(yesterday), null, 'Past');

    const upcoming = upcomingSchedule('u1', 7).map((s) => s.name);
    expect(upcoming).toContain('Soon');
    expect(upcoming).not.toContain('Later');
    expect(upcoming).not.toContain('Past');

    const weekStart = new Date(today);
    weekStart.setHours(0, 0, 0, 0);
    const week = weekSchedule('u1', weekStart);
    expect(week.every((s) => s.date >= toDateKey(weekStart))).toBe(true);
    expect(weekSchedule('u2', weekStart)).toHaveLength(0);
  });

  it('repeats a week onto a target week', () => {
    const monday = new Date('2026-01-05T00:00:00');
    const nextMonday = new Date('2026-01-12T00:00:00');
    scheduleWorkout('u1', '2026-01-05', null, 'Day A');
    scheduleWorkout('u1', '2026-01-07', null, 'Day B');

    repeatWeek('u1', monday, nextMonday);
    const copied = scheduledFor('u1').filter((s) => s.date >= '2026-01-12');
    expect(copied.map((s) => s.name).sort()).toEqual(['Day A', 'Day B']);
    expect(copied.map((s) => s.date).sort()).toEqual(['2026-01-12', '2026-01-14']);
  });

  it('keeps schedule rows written directly by other modules', () => {
    write((d) => {
      d.schedule.push({
        id: 'sch_direct',
        userId: 'u3',
        routineId: null,
        name: 'Direct',
        date: toDateKey(),
        status: 'scheduled',
        workoutId: null,
        createdAt: new Date().toISOString(),
      });
    });
    expect(todaySchedule('u3')?.id).toBe('sch_direct');
    unschedule('sch_direct');
    expect(db().schedule).toHaveLength(0);
  });
});

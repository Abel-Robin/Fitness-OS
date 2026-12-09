import { beforeEach, describe, expect, it } from 'vitest';
import { __resetCacheForTests, SCHEMA_VERSION, db, persist, replaceDatabase, write } from './store';

const KEY = 'forge.db.v1';

beforeEach(() => {
  localStorage.clear();
  __resetCacheForTests();
});

describe('lossless envelope migration', () => {
  it('loads a pre-change bare document and fills every new field', () => {
    // Shape written before the envelope existed: a bare database with one
    // workout (no tags/mode) and one settings row (no locale fields).
    localStorage.setItem(
      KEY,
      JSON.stringify({
        profiles: [],
        workouts: [
          {
            id: 'w1',
            userId: 'u1',
            name: 'Old session',
            status: 'completed',
            startedAt: '2025-12-01T10:00:00.000Z',
            endedAt: '2025-12-01T11:00:00.000Z',
            pausedAt: null,
            pausedMs: 0,
            notes: '',
            routineId: null,
            scheduleId: null,
            exercises: [],
            summary: null,
            createdAt: '2025-12-01T10:00:00.000Z',
          },
        ],
        settings: [
          {
            userId: 'u1',
            unit: 'kg',
            theme: 'dark',
            defaultRestSec: 90,
            autoRestTimer: true,
            showRpe: false,
            rpeEnabled: false,
            notifications: {
              workoutReminders: true,
              prAlerts: true,
              friendActivity: true,
              likesAndComments: true,
            },
            privacy: { defaultPostVisibility: 'public', shareWorkoutsByDefault: true },
            updatedAt: '2025-12-01T10:00:00.000Z',
          },
        ],
      }),
    );

    const document = db();
    expect(document.workouts[0].name).toBe('Old session');
    expect(document.workouts[0].tags).toEqual([]);
    expect(document.workouts[0].mode).toBe('standard');
    expect(document.settings[0].weekStart).toBe('monday');
    expect(document.settings[0].timeFormat).toBe('24');
    expect(document.settings[0].dateFormat).toBe('iso');
    expect(document.settings[0].equipmentProfileId).toBe('eqp_commercial');
    expect(document.equipmentProfiles.map((p) => p.id)).toEqual([
      'eqp_commercial',
      'eqp_home',
      'eqp_hotel',
    ]);
    expect(document.painFlags).toEqual([]);
    expect(document.programs).toEqual([]);
    expect(document.bodyweights).toEqual([]);
  });

  it('writes a versioned envelope under the original key and reads it back', () => {
    localStorage.setItem(KEY, JSON.stringify({ workouts: [] }));
    const document = db();
    write((d) => {
      d.workouts.push({
        id: 'w2',
        userId: 'u1',
        name: 'New',
        status: 'active',
        startedAt: '2026-01-01T10:00:00.000Z',
        endedAt: null,
        pausedAt: null,
        pausedMs: 0,
        notes: '',
        routineId: null,
        scheduleId: null,
        exercises: [],
        summary: null,
        createdAt: '2026-01-01T10:00:00.000Z',
      });
      return null;
    });
    void document;
    expect(localStorage.getItem(KEY)).toBeTruthy();
    const stored = JSON.parse(localStorage.getItem(KEY)!);
    expect(stored.schemaVersion).toBe(SCHEMA_VERSION);
    expect(stored.data.workouts).toHaveLength(1);
    expect(stored.data.workouts[0].tags).toEqual([]);

    __resetCacheForTests();
    expect(db().workouts[0].name).toBe('New');
  });

  it('accepts either shape when replacing the database (import path)', () => {
    replaceDatabase({ workouts: [] } as never);
    expect(db().workouts).toEqual([]);
    persist();
    const stored = JSON.parse(localStorage.getItem(KEY)!);
    expect(stored.schemaVersion).toBe(SCHEMA_VERSION);
    replaceDatabase(stored);
    expect(db().workouts).toEqual([]);
    expect(db().equipmentProfiles).toHaveLength(3);
  });
});

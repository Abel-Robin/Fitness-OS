import { describe, expect, it } from 'vitest';
import {
  TRANSFER_CODE_MAX_CHARS,
  adoptTransferDocument,
  base45Decode,
  summariseTransfer,
  base45Encode,
  decodeTransferCode,
  encodeTransferCode,
} from './transfer';
import { migrateDocument, SCHEMA_VERSION } from './store';
import { hashString } from './prng';

describe('base45', () => {
  it('round-trips arbitrary bytes', () => {
    const bytes = new Uint8Array(Array.from({ length: 256 }, (_, i) => i));
    expect(base45Decode(base45Encode(bytes))).toEqual(bytes);
    const odd = new Uint8Array([0, 1, 2, 255]);
    expect(base45Decode(base45Encode(odd))).toEqual(odd);
  });

  it('encodes the documented pair value', () => {
    // 0x0102 = 258 = 5×45 + 33 → characters 0, 5, X in base45 order.
    expect(base45Encode(new Uint8Array([1, 2]))).toBe('X50');
    expect(base45Decode('X50')).toEqual(new Uint8Array([1, 2]));
  });

  it('rejects invalid characters', () => {
    expect(() => base45Decode('!!!!')).toThrow();
  });
});

describe('transfer codes', () => {
  it('round-trips a full account document', async () => {
    const document = migrateDocument({
      profiles: [
        {
          id: 'u1',
          username: 'robin',
          usernameLower: 'robin',
          displayName: 'Robin',
          email: 'r@example.com',
          bio: '',
          accent: '#a8f21c',
          xp: 120,
          level: 2,
          streak: 3,
          bestStreak: 5,
          totalWorkouts: 4,
          weeklyGoal: 4,
          createdAt: '2026-01-01T00:00:00.000Z',
          lastWorkoutAt: null,
          privacy: { profile: 'public', activity: 'public', showWorkouts: true },
        },
      ],
      workouts: [
        {
          id: 'w1',
          userId: 'u1',
          name: 'Push',
          status: 'completed',
          startedAt: '2026-01-01T10:00:00.000Z',
          endedAt: '2026-01-01T11:00:00.000Z',
          pausedAt: null,
          pausedMs: 0,
          notes: '',
          routineId: null,
          scheduleId: null,
          exercises: [],
          summary: null,
          tags: ['push'],
          createdAt: '2026-01-01T10:00:00.000Z',
        },
      ],
    });
    const encoded = await encodeTransferCode(document);
    expect(encoded.fallback).toBe(false);
    expect(encoded.chars).toBeLessThanOrEqual(TRANSFER_CODE_MAX_CHARS);
    const decoded = await decodeTransferCode(encoded.code);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.document.profiles[0].username).toBe('robin');
    expect(decoded.document.workouts[0].tags).toEqual(['push']);
  });

  it('leaves the shared library and device-only records out of the code', async () => {
    const document = migrateDocument({
      exercises: [{ id: 'ex_bench' }],
      credentials: [{ id: 'cred_1' }],
      sessions: [{ id: 'sess_1' }],
      attempts: [{ key: 'login', at: 0 }],
      profiles: [{ id: 'u1' }],
    });
    const encoded = await encodeTransferCode(document);
    expect(encoded.fallback).toBe(false);

    const decoded = await decodeTransferCode(encoded.code);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.document.exercises).toEqual([]);
    expect(decoded.document.credentials).toEqual([]);
    expect(decoded.document.sessions).toEqual([]);
    expect(decoded.document.attempts).toEqual([]);
    expect(decoded.document.profiles).toHaveLength(1);

    // Building the payload must not mutate the caller's document.
    expect(document.exercises).toHaveLength(1);
    expect(document.credentials).toHaveLength(1);
  });

  it('re-owns imported records to the importing account', () => {
    const source = migrateDocument({
      profiles: [{ id: 'u1' }],
      credentials: [{ id: 'c1' }],
      workouts: [{ id: 'w1', userId: 'u1' }],
      routines: [{ id: 'r1', userId: 'u1' }],
      xp: [
        { id: 'x1', userId: 'u1', amount: 10, refId: 'workout:w1' },
        { id: 'x2', userId: 'u1', amount: 20, refId: 'workout:w2' },
      ],
      achievements: [
        { id: 'a1', userId: 'u1', achievement: 'first_session' },
        { id: 'a2', userId: 'u1', achievement: 'private_one' },
      ],
    });
    const existing = migrateDocument({
      xp: [{ id: 'x9', userId: 'u2', amount: 5, refId: 'workout:w2' }],
      achievements: [{ id: 'a9', userId: 'u2', achievement: 'first_session' }],
    });

    const adopted = adoptTransferDocument(source, 'u2', existing);
    expect(adopted.workouts[0].userId).toBe('u2');
    expect(adopted.routines[0].userId).toBe('u2');
    expect(adopted.profiles).toEqual([]);
    expect(adopted.credentials).toEqual([]);
    // Already-credited refs and unlocked achievements are not paid twice.
    expect(adopted.xp.map((t) => t.id)).toEqual(['x1']);
    expect(adopted.achievements.map((a) => a.id)).toEqual(['a2']);
    // The decoded source document is not changed.
    expect(source.workouts[0].userId).toBe('u1');
  });

  it('summarises only what an import would add', () => {
    const incoming = migrateDocument({
      routines: [
        { id: 'r1', userId: 'u1', name: 'Push' },
        { id: 'r2', userId: 'u1', name: 'Pull' },
      ],
      workouts: [{ id: 'w1', userId: 'u1', name: 'Squat day' }],
      xp: [
        { id: 'x1', userId: 'u1', amount: 10, refId: 'a' },
        { id: 'x2', userId: 'u1', amount: 15, refId: 'b' },
      ],
      achievements: [{ id: 'a1', userId: 'u1', achievement: 'known' }],
    });
    const existing = migrateDocument({
      routines: [{ id: 'r1', userId: 'u2' }],
      xp: [{ id: 'x9', userId: 'u2', amount: 5, refId: 'z' }],
      achievements: [{ id: 'a9', userId: 'u2', achievement: 'known' }],
    });

    const summary = summariseTransfer(adoptTransferDocument(incoming, 'u2', existing), existing);
    expect(summary.routines).toBe(1); // r1 already exists
    expect(summary.routineNames).toEqual(['Pull']);
    expect(summary.workouts).toBe(1);
    expect(summary.workoutNames).toEqual(['Squat day']);
    expect(summary.xpEntries).toBe(2);
    expect(summary.xpAmount).toBe(25);
    expect(summary.achievements).toBe(0); // already unlocked
    expect(summary.records).toBe(0);
    expect(summary.goals).toBe(0);
  });

  it('rejects corrupted, truncated and future-version codes', async () => {
    const invalid = await decodeTransferCode('!!!!');
    expect(invalid.ok).toBe(false);

    const short = await decodeTransferCode('A');
    expect(short.ok).toBe(false);

    const future = JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1, data: migrateDocument({}) });
    const code = base45Encode(new TextEncoder().encode(future));
    const result = await decodeTransferCode(code);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain('newer version');
  });

  it('falls back above 1,200 characters instead of emitting a broken code', async () => {
    const workbook = Array.from({ length: 400 }, (_, i) => ({
      id: `w_${hashString(`id-${i}`).toString(16)}_${hashString(`salt-${i}`).toString(16)}`,
      userId: 'u1',
      name: `Session ${hashString(`name-${i}`).toString(16)} ${'x'.repeat(30)}`,
      status: 'completed' as const,
      startedAt: new Date(1700000000000 + i * 3600000).toISOString(),
      endedAt: new Date(1700003600000 + i * 3600000).toISOString(),
      pausedAt: null,
      pausedMs: 0,
      notes: '',
      routineId: null,
      scheduleId: null,
      exercises: [],
      summary: null,
      tags: [`tag-${i}`],
      createdAt: new Date(1700000000000 + i * 3600000).toISOString(),
    }));
    const document = migrateDocument({ workouts: workbook });
    const encoded = await encodeTransferCode(document);
    expect(encoded.fallback).toBe(true);
    expect(encoded.reason).toContain('JSON file export');
    expect(encoded.chars).toBeGreaterThan(TRANSFER_CODE_MAX_CHARS);
  });
});

// jsdom has no CompressionStream, so the gzip path only ran in a browser until
// this test installed the Node implementation of the same Web Streams API.
describe('compressed transfer path', () => {
  it('round-trips through a real CompressionStream', async () => {
    const web = await import('node:stream/web');
    const scope = globalThis as unknown as Record<string, unknown>;
    const saved = {
      CompressionStream: scope.CompressionStream,
      DecompressionStream: scope.DecompressionStream,
    };
    scope.CompressionStream = web.CompressionStream;
    scope.DecompressionStream = web.DecompressionStream;
    try {
      const document = migrateDocument({ workouts: [] });
      const encoded = await encodeTransferCode(document);
      expect(encoded.compressed).toBe(true);
      expect(encoded.fallback).toBe(false);

      const decoded = await decodeTransferCode(encoded.code);
      expect(decoded.ok).toBe(true);
      if (!decoded.ok) return;
      expect(decoded.compressed).toBe(true);
      expect(decoded.document).toEqual(document);
    } finally {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete scope[key];
        else scope[key] = value;
      }
    }
  });
});

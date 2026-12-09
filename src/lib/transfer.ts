import type { Database } from './store';
import { SCHEMA_VERSION } from './store';
import type { Envelope } from './store';

/**
 * Offline transfer code: the same document the JSON export uses, gzipped when
 * `CompressionStream` exists, encoded as base45 text. The QR renderer is the
 * only consumer that needs a dependency, and it is dynamically imported by the
 * UI, so nothing here touches the initial bundle.
 */

// 4,300 characters is about 2,867 gzip bytes, inside a version-40 QR code at
// error-correction level L (2,953 bytes). The old 1,200 limit could never hold a
// real account once the seeded exercise library was included.
export const TRANSFER_CODE_MAX_CHARS = 4300;

/**
 * Collections that are rebuilt on every device or belong to one device only.
 * The movement library is the same static seed everywhere, and credentials,
 * sessions and transient records must not travel in a scannable code.
 */
const NOT_TRANSFERRED = [
  'exercises',
  'credentials',
  'sessions',
  'attempts',
  'outbox',
  'passwordResets',
  'reports',
] as const;

function transferPayload(document: Database): Database {
  const copy = JSON.parse(JSON.stringify(document)) as Database;
  for (const key of NOT_TRANSFERRED) (copy[key] as unknown[]) = [];
  return copy;
}

/** Training records that the importing account takes ownership of. */
const ADOPTED = [
  'workouts',
  'routines',
  'schedule',
  'records',
  'goals',
  'achievements',
  'xp',
  'notifications',
  'painFlags',
  'bodyweights',
  'programs',
] as const;

/** Collections that belong to a person or a device, so they never transfer. */
const NEVER_ADOPTED = [
  'profiles',
  'credentials',
  'sessions',
  'settings',
  'friendships',
  'posts',
  'comments',
  'likes',
  'challenges',
  'reports',
  'exercises',
  'attempts',
  'outbox',
  'passwordResets',
] as const;

export interface TransferSummary {
  routines: number;
  routineNames: string[];
  workouts: number;
  workoutNames: string[];
  records: number;
  goals: number;
  achievements: number;
  xpEntries: number;
  xpAmount: number;
  schedule: number;
  bodyweights: number;
  painFlags: number;
  programs: number;
}

function newRows<T extends { id: string }>(rows: T[], existing: { id: string }[]): T[] {
  const ids = new Set(existing.map((r) => r.id));
  return rows.filter((r) => !ids.has(r.id));
}

function countNew(rows: { id: string }[], existing: { id: string }[]): number {
  return newRows(rows, existing).length;
}

/** What an adopted code would add to an account that already holds `existing`. */
export function summariseTransfer(document: Database, existing: Database): TransferSummary {
  const xpNew = document.xp.filter((t) => !existing.xp.some((e) => e.id === t.id));
  const routineRows = newRows(document.routines, existing.routines);
  const workoutRows = newRows(document.workouts, existing.workouts);
  return {
    routines: routineRows.length,
    routineNames: routineRows.map((r) => r.name),
    workouts: workoutRows.length,
    workoutNames: workoutRows.map((w) => w.name),
    records: countNew(document.records, existing.records),
    goals: countNew(document.goals, existing.goals),
    achievements: countNew(document.achievements, existing.achievements),
    xpEntries: xpNew.length,
    xpAmount: xpNew.reduce((sum, t) => sum + t.amount, 0),
    schedule: countNew(document.schedule, existing.schedule),
    bodyweights: countNew(document.bodyweights, existing.bodyweights),
    painFlags: countNew(document.painFlags, existing.painFlags),
    programs: countNew(document.programs, existing.programs),
  };
}

/**
 * Turn a decoded code into records the importing account can use. The code has
 * no credentials and no profile, so its rows are re-owned by the account that
 * imports them; otherwise they would sit under an account nobody can sign in to.
 * Records already credited (same XP refId or achievement) are dropped.
 */
export function adoptTransferDocument(
  document: Database,
  userId: string,
  existing?: Database,
): Database {
  const copy = JSON.parse(JSON.stringify(document)) as Database;
  const rows = copy as unknown as Record<string, unknown>;
  for (const key of ADOPTED) {
    (rows[key] as { userId?: string }[]).forEach((row) => {
      row.userId = userId;
    });
  }
  copy.equipmentProfiles.forEach((profile) => {
    if (profile.userId) profile.userId = userId;
  });
  for (const key of NEVER_ADOPTED) rows[key] = [];

  if (existing) {
    const refIds = new Set(existing.xp.filter((t) => t.userId === userId).map((t) => t.refId));
    const xpIds = new Set(existing.xp.map((t) => t.id));
    copy.xp = copy.xp.filter((t) => !refIds.has(t.refId) && !xpIds.has(t.id));
    const unlocked = new Set(
      existing.achievements.filter((a) => a.userId === userId).map((a) => a.achievement),
    );
    const achievementIds = new Set(existing.achievements.map((a) => a.id));
    copy.achievements = copy.achievements.filter(
      (a) => !unlocked.has(a.achievement) && !achievementIds.has(a.id),
    );
  }
  return copy;
}

const BASE45_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

export function base45Encode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 2) {
    if (i + 1 < bytes.length) {
      const value = bytes[i] * 256 + bytes[i + 1];
      out += BASE45_ALPHABET[value % 45];
      out += BASE45_ALPHABET[Math.floor(value / 45) % 45];
      out += BASE45_ALPHABET[Math.floor(value / 2025)];
    } else {
      const value = bytes[i];
      out += BASE45_ALPHABET[value % 45];
      out += BASE45_ALPHABET[Math.floor(value / 45)];
    }
  }
  return out;
}

export function base45Decode(input: string): Uint8Array {
  const text = input.trim().toUpperCase();
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i += 3) {
    const chars = text.slice(i, i + 3);
    const values = [...chars].map((c) => {
      const idx = BASE45_ALPHABET.indexOf(c);
      if (idx < 0) throw new Error(`Invalid base45 character: ${c}`);
      return idx;
    });
    if (values.length === 3) {
      const value = values[0] + values[1] * 45 + values[2] * 2025;
      if (value > 65535) throw new Error('Invalid base45 triplet');
      bytes.push(Math.floor(value / 256), value % 256);
    } else if (values.length === 2) {
      const value = values[0] + values[1] * 45;
      if (value > 255) throw new Error('Invalid base45 pair');
      bytes.push(value);
    } else {
      throw new Error('Truncated base45 payload');
    }
  }
  return new Uint8Array(bytes);
}

function gzipAvailable(): boolean {
  return typeof CompressionStream !== 'undefined';
}

async function collect(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.length;
    }
  }
  const out = new Uint8Array(total);
  let offset = 0;
  chunks.forEach((chunk) => {
    out.set(chunk, offset);
    offset += chunk.length;
  });
  return out;
}

// The readable side must be drained while writing: a real compression stream
// applies backpressure, so writing first and reading afterwards deadlocks.
async function pipeThrough(
  stream: { writable: WritableStream<BufferSource>; readable: ReadableStream<Uint8Array> },
  bytes: Uint8Array,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const read = collect(stream.readable);
  await writer.write(bytes as unknown as BufferSource);
  await writer.close();
  return read;
}

async function gzip(bytes: Uint8Array): Promise<Uint8Array> {
  return pipeThrough(new CompressionStream('gzip'), bytes);
}

async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  return pipeThrough(new DecompressionStream('gzip'), bytes);
}

function isGzip(bytes: Uint8Array): boolean {
  return bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

export interface TransferEncodeResult {
  code: string;
  chars: number;
  compressed: boolean;
  fallback: boolean;
  reason?: string;
}

export type TransferDecodeResult =
  { ok: true; document: Database; compressed: boolean } | { ok: false; error: string };

/**
 * Encode an account document. Above the size limit the caller must fall back
 * to the file export — a truncated code would be worse than no code.
 */
export async function encodeTransferCode(document: Database): Promise<TransferEncodeResult> {
  const envelope: Envelope = { schemaVersion: SCHEMA_VERSION, data: transferPayload(document) };
  const json = new TextEncoder().encode(JSON.stringify(envelope));
  const compressed = gzipAvailable();
  const bytes = compressed ? await gzip(json) : json;
  const code = base45Encode(bytes);
  if (code.length > TRANSFER_CODE_MAX_CHARS) {
    return {
      code,
      chars: code.length,
      compressed,
      fallback: true,
      reason: `The transfer code would be ${code.length} characters, over the ${TRANSFER_CODE_MAX_CHARS}-character limit. Use the JSON file export instead.`,
    };
  }
  return { code, chars: code.length, compressed, fallback: false };
}

export async function decodeTransferCode(code: string): Promise<TransferDecodeResult> {
  let bytes: Uint8Array;
  try {
    bytes = base45Decode(code);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid transfer code.' };
  }
  if (!bytes.length) return { ok: false, error: 'The transfer code is empty.' };
  let compressed = false;
  if (isGzip(bytes)) {
    compressed = true;
    if (typeof DecompressionStream === 'undefined') {
      return { ok: false, error: 'This device cannot decompress the transfer code.' };
    }
    try {
      bytes = await gunzip(bytes);
    } catch {
      return { ok: false, error: 'The transfer code is corrupted or truncated.' };
    }
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return { ok: false, error: 'The transfer code is corrupted or truncated.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'The transfer code does not contain a FORGE document.' };
  }
  const envelope = parsed as Partial<Envelope>;
  if (typeof envelope.schemaVersion !== 'number' || !envelope.data) {
    return { ok: false, error: 'The transfer code is missing its schema version.' };
  }
  if (envelope.schemaVersion > SCHEMA_VERSION) {
    return {
      ok: false,
      error: `This code was written by a newer version (schema ${envelope.schemaVersion}; this app supports ${SCHEMA_VERSION}).`,
    };
  }
  return { ok: true, document: envelope.data as Database, compressed };
}

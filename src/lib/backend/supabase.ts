import type { SupabaseClient } from '@supabase/supabase-js';
import { db, replaceDatabase } from '../store';
import type { CloudBackend, CloudStatus, LoginInput, Snapshot } from './types';

/**
 * Supabase-backed persistence for the document store.
 *
 * The local store stays authoritative for reads (synchronous, offline-first);
 * every write is mirrored to a per-user `user_state` snapshot (see
 * supabase/migrations/0002_user_state.sql) after a short debounce, and pulled
 * back when another device wrote a newer version.
 *
 * Credentials and session tokens are excluded from the payload so password
 * hashes never leave the device.
 */

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const SUPABASE_URL = env.VITE_SUPABASE_URL?.trim() ?? '';
const SUPABASE_ANON_KEY = env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

const TABLE = 'user_state';
const LAST_SYNC_KEY = 'forge.cloud.lastSyncedAt';
const LAST_CHANGE_KEY = 'forge.local.changedAt';
const PUSH_DEBOUNCE_MS = 2000;

let clientPromise: Promise<SupabaseClient | null> | null = null;
let status: CloudStatus = SUPABASE_URL && SUPABASE_ANON_KEY ? 'signed-out' : 'disabled';
let lastError: string | null = null;
let suspendDepth = 0;
let pushTimer: number | null = null;
const listeners = new Set<() => void>();

function emit(next: CloudStatus, error?: string) {
  status = next;
  lastError = error ?? null;
  listeners.forEach((listener) => listener());
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : 'Unexpected cloud error';
}

async function getClient(): Promise<SupabaseClient | null> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js')
      .then(({ createClient }) =>
        createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
          },
        }),
      )
      .catch((err) => {
        emit('error', message(err));
        return null;
      });
  }
  return clientPromise;
}

function currentSnapshot(): Snapshot {
  const { credentials, sessions, attempts, ...rest } = db();
  return rest;
}

/**
 * Adopt a remote snapshot while keeping local auth intact. Profile ids may
 * differ between devices, so credentials and sessions are re-keyed by
 * username before the swap.
 */
export function adoptSnapshot(remote: Snapshot): boolean {
  if (!remote || !Array.isArray(remote.profiles) || remote.profiles.length === 0) return false;
  const local = db();
  const idMap = new Map<string, string>();

  local.profiles.forEach((localProfile) => {
    const remoteProfile = remote.profiles.find(
      (candidate) => candidate.usernameLower === localProfile.usernameLower,
    );
    if (remoteProfile && remoteProfile.id !== localProfile.id) {
      idMap.set(localProfile.id, remoteProfile.id);
    }
  });

  const rebind = <T extends { userId: string }>(row: T): T => {
    const next = idMap.get(row.userId);
    return next ? { ...row, userId: next } : row;
  };

  suspendDepth += 1;
  try {
    replaceDatabase({
      ...remote,
      credentials: local.credentials.map(rebind),
      sessions: local.sessions.map(rebind),
      attempts: local.attempts,
    });
  } finally {
    suspendDepth -= 1;
  }
  return true;
}

export function snapshotShapeError(snapshot: Snapshot): string | null {
  if (!snapshot || typeof snapshot !== 'object') return 'Snapshot is not an object';
  if (!Array.isArray(snapshot.profiles)) return 'Snapshot is missing profiles';
  if (!Array.isArray(snapshot.workouts)) return 'Snapshot is missing workouts';
  return null;
}

function markLocalChange() {
  localStorage.setItem(LAST_CHANGE_KEY, new Date().toISOString());
}

function localChangedAt(): number {
  const raw = localStorage.getItem(LAST_CHANGE_KEY);
  return raw ? new Date(raw).getTime() : 0;
}

function markSynced(iso: string) {
  localStorage.setItem(LAST_SYNC_KEY, iso);
}

async function sessionOf(sb: SupabaseClient) {
  const { data } = await sb.auth.getSession();
  return data.session;
}

async function pushSnapshot(): Promise<void> {
  const sb = await getClient();
  if (!sb) return;
  const session = await sessionOf(sb);
  if (!session) {
    emit('signed-out');
    return;
  }
  emit('syncing');
  const payload = currentSnapshot();
  const updatedAt = new Date().toISOString();
  const { error } = await sb
    .from(TABLE)
    .upsert(
      { user_id: session.user.id, data: payload, updated_at: updatedAt },
      { onConflict: 'user_id' },
    );
  if (error) {
    emit('error', error.message);
    return;
  }
  markSynced(updatedAt);
  emit('synced');
}

async function pullSnapshot(): Promise<boolean> {
  const sb = await getClient();
  if (!sb) return false;
  const session = await sessionOf(sb);
  if (!session) {
    emit('signed-out');
    return false;
  }

  const { data, error } = await sb
    .from(TABLE)
    .select('data, updated_at')
    .eq('user_id', session.user.id)
    .maybeSingle();

  if (error) {
    emit('error', error.message);
    return false;
  }
  if (!data?.data) return false;

  const remoteAt = new Date(data.updated_at).getTime();
  const lastSynced = localStorage.getItem(LAST_SYNC_KEY);
  if (lastSynced && remoteAt <= new Date(lastSynced).getTime()) return false;
  if (remoteAt <= localChangedAt()) return false;

  const remote = data.data as Snapshot;
  const shapeError = snapshotShapeError(remote);
  if (shapeError) {
    emit('error', shapeError);
    return false;
  }

  const adopted = adoptSnapshot(remote);
  if (adopted) markSynced(data.updated_at);
  return adopted;
}

export const supabaseCloud: CloudBackend = {
  kind: 'supabase',
  get enabled() {
    return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
  },
  get status() {
    return status;
  },
  get lastError() {
    return lastError;
  },

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  lastSyncedAt() {
    return localStorage.getItem(LAST_SYNC_KEY);
  },

  markDirty() {
    if (!this.enabled || suspendDepth > 0) return;
    markLocalChange();
    if (pushTimer) window.clearTimeout(pushTimer);
    pushTimer = window.setTimeout(() => {
      pushTimer = null;
      void pushSnapshot();
    }, PUSH_DEBOUNCE_MS);
  },

  async boot() {
    if (!this.enabled) return;
    const sb = await getClient();
    if (!sb) return;
    const session = await sessionOf(sb);
    if (!session) {
      emit('signed-out');
      return;
    }
    emit('connecting');
    try {
      const adopted = await pullSnapshot();
      if (!adopted) await pushSnapshot();
    } catch (err) {
      emit('error', message(err));
    }
  },

  async onLogin(input: LoginInput) {
    if (!this.enabled) return;
    const sb = await getClient();
    if (!sb) return;
    emit('connecting');
    try {
      const existing = await sessionOf(sb);
      if (!existing) {
        const signed = await sb.auth.signInWithPassword({
          email: input.email,
          password: input.password,
        });
        if (signed.error) {
          if (input.mode !== 'signup') {
            emit('signed-out', signed.error.message);
            return;
          }
          const created = await sb.auth.signUp({
            email: input.email,
            password: input.password,
            options: {
              data: {
                username: input.username,
                display_name: input.displayName,
              },
            },
          });
          if (created.error) {
            emit('signed-out', created.error.message);
            return;
          }
          if (!created.data.session) {
            emit('signed-out', 'Confirm your email to enable cloud backup.');
            return;
          }
        }
      }

      const adopted = await pullSnapshot();
      if (!adopted) await pushSnapshot();
    } catch (err) {
      emit('error', message(err));
    }
  },

  async onSessionRefresh() {
    if (!this.enabled) return;
    try {
      const adopted = await pullSnapshot();
      if (!adopted) await pushSnapshot();
    } catch (err) {
      emit('error', message(err));
    }
  },

  async updatePassword(password) {
    if (!this.enabled) return;
    const sb = await getClient();
    if (!sb) return;
    try {
      await sb.auth.updateUser({ password });
    } catch (err) {
      emit('error', message(err));
    }
  },

  async updateEmail(email) {
    if (!this.enabled) return;
    const sb = await getClient();
    if (!sb) return;
    try {
      await sb.auth.updateUser({ email });
    } catch (err) {
      // Supabase may require email confirmation; the local record is authoritative.
      emit('error', message(err));
    }
  },

  async pull() {
    try {
      return await pullSnapshot();
    } catch (err) {
      emit('error', message(err));
      return false;
    }
  },

  async push() {
    try {
      await pushSnapshot();
    } catch (err) {
      emit('error', message(err));
    }
  },

  async syncNow() {
    if (!this.enabled) return;
    await this.push();
  },
};

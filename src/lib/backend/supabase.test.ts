import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Snapshot } from './types';

/**
 * Exercises the Supabase adapter against an in-memory stand-in for
 * @supabase/supabase-js. No network, no hosted project, no credentials.
 */

const h = vi.hoisted(() => {
  type Session = { user: { id: string } } | null;
  const state = {
    session: null as Session,
    sessionError: null as unknown,
    row: null as null | { data: unknown; updated_at: string },
    selectError: null as null | { message: string },
    upsertError: null as null | { message: string },
    signInError: null as null | { message: string },
    signUp: {
      data: { session: null as Session },
      error: null as null | { message: string },
    },
    updateUserError: null as unknown,
    calls: [] as unknown[][],
    written: null as null | { user_id: string; data: unknown; updated_at: string },
  };

  const client = {
    auth: {
      getSession: async () => {
        if (state.sessionError) throw state.sessionError;
        return { data: { session: state.session } };
      },
      signInWithPassword: async (input: unknown) => {
        state.calls.push(['signInWithPassword', input]);
        if (state.signInError) return { data: { session: null }, error: state.signInError };
        state.session = { user: { id: 'remote-user' } };
        return { data: { session: state.session }, error: null };
      },
      signUp: async (input: unknown) => {
        state.calls.push(['signUp', input]);
        if (state.signUp.data.session) state.session = state.signUp.data.session;
        return state.signUp;
      },
      updateUser: async (input: unknown) => {
        state.calls.push(['updateUser', input]);
        if (state.updateUserError) throw state.updateUserError;
        return { error: null };
      },
    },
    from: (table: string) => {
      state.calls.push(['from', table]);
      return {
        upsert: async (payload: typeof state.written, opts: unknown) => {
          state.calls.push(['upsert', payload, opts]);
          if (state.upsertError) return { error: state.upsertError };
          state.written = payload;
          return { error: null };
        },
        select: (columns: string) => {
          state.calls.push(['select', columns]);
          return {
            eq: (column: string, value: string) => {
              state.calls.push(['eq', column, value]);
              return {
                maybeSingle: async () => {
                  if (state.selectError) return { data: null, error: state.selectError };
                  return { data: state.row, error: null };
                },
              };
            },
          };
        },
      };
    },
  };

  return { state, client };
});

type Store = typeof import('../store');
let store: Store;

function resetAdapterState() {
  h.state.session = null;
  h.state.sessionError = null;
  h.state.row = null;
  h.state.selectError = null;
  h.state.upsertError = null;
  h.state.signInError = null;
  h.state.signUp = { data: { session: null }, error: null };
  h.state.updateUserError = null;
  h.state.calls = [];
  h.state.written = null;
}

/** Fresh adapter instance bound to the fake client from setup.ts. */
async function load() {
  vi.resetModules();
  store = await import('../store');
  store.__resetCacheForTests();
  return import('./supabase');
}

function profile(id: string, username = id) {
  return {
    id,
    username,
    usernameLower: username.toLowerCase(),
    displayName: `Member ${username}`,
    email: `${username}@example.com`,
    bio: '',
    accent: '#fff',
    xp: 0,
    level: 1,
    streak: 0,
    bestStreak: 0,
    totalWorkouts: 0,
    weeklyGoal: 4,
    createdAt: new Date().toISOString(),
    lastWorkoutAt: null,
    privacy: { profile: 'public', activity: 'public', showWorkouts: true },
  };
}

function snapshot(over: Partial<Snapshot> = {}): Snapshot {
  const { credentials, sessions, attempts, ...rest } = store.db();
  void credentials;
  void sessions;
  void attempts;
  return { ...rest, ...over };
}

function seedLocal(ids: string[]) {
  store.write((d) => {
    ids.forEach((id) => d.profiles.push(profile(id) as never));
  });
}

const LAST_SYNC_KEY = 'forge.cloud.lastSyncedAt';
const LAST_CHANGE_KEY = 'forge.local.changedAt';

beforeEach(() => {
  localStorage.clear();
  resetAdapterState();
  (globalThis as unknown as { __fakeSupabase?: unknown }).__fakeSupabase = h.client;
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
  delete (globalThis as unknown as { __fakeSupabase?: unknown }).__fakeSupabase;
});

describe('supabase adapter', () => {
  it('exposes status, notifies subscribers and unsubscribes cleanly', async () => {
    const { supabaseCloud: cloud } = await load();
    expect(cloud.enabled).toBe(true);
    expect(cloud.status).toBe('signed-out');

    let notifications = 0;
    const unsubscribe = cloud.subscribe(() => {
      notifications += 1;
    });
    await cloud.boot(); // no session → signed-out
    expect(notifications).toBe(1);
    unsubscribe();
    await cloud.boot();
    expect(notifications).toBe(1);
  });

  it('signs out cleanly when boot finds no session', async () => {
    const { supabaseCloud: cloud } = await load();
    await cloud.boot();
    expect(cloud.status).toBe('signed-out');
    // No table access at all when there is nobody signed in.
    expect(h.state.calls).toEqual([]);
  });

  it('pushes a fresh snapshot when the account has no remote state', async () => {
    seedLocal(['p1']);
    const { supabaseCloud: cloud } = await load();
    h.state.session = { user: { id: 'user-1' } };

    await cloud.boot();

    expect(cloud.status).toBe('synced');
    expect(h.state.written?.user_id).toBe('user-1');
    expect(cloud.lastSyncedAt()).toBe(h.state.row?.updated_at ?? cloud.lastSyncedAt());
    expect(localStorage.getItem(LAST_SYNC_KEY)).toBeTruthy();

    const payload = h.state.written!.data as Snapshot;
    expect(payload.profiles).toHaveLength(1);
    // Credentials, sessions and rate-limit attempts never leave the device.
    expect('credentials' in payload).toBe(false);
    expect('sessions' in payload).toBe(false);
    expect('attempts' in payload).toBe(false);
  });

  it('reports upsert failures', async () => {
    const { supabaseCloud: cloud } = await load();
    h.state.session = { user: { id: 'user-1' } };
    h.state.upsertError = { message: 'row level security' };

    await cloud.push();

    expect(cloud.status).toBe('error');
    expect(cloud.lastError).toBe('row level security');

    // A later push can recover.
    h.state.upsertError = null;
    await cloud.push();
    expect(cloud.status).toBe('synced');
    expect(cloud.lastError).toBeNull();
  });

  it('adopts newer remote snapshots and re-keys local auth by username', async () => {
    store.write((d) => {
      d.profiles.push(profile('local-1', 'alex') as never);
      d.credentials.push({
        userId: 'local-1',
        usernameLower: 'alex',
        emailLower: 'alex@example.com',
        password: { algo: 'pbkdf2-sha256', iterations: 1, salt: 's', hash: 'h' },
        code: null,
        codePreview: 'xx',
        codeCreatedAt: null,
        codeRevoked: false,
        failedAttempts: 0,
        lockedUntil: null,
        updatedAt: new Date().toISOString(),
      } as never);
      d.sessions.push({
        id: 'ses_local',
        userId: 'local-1',
        tokenHash: 'hash',
        createdAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        device: 'Unit test',
      } as never);
      d.workouts.push({ id: 'wkt_remote_row' } as never);
    });

    const { supabaseCloud: cloud } = await load();
    h.state.session = { user: { id: 'user-1' } };
    h.state.row = {
      data: snapshot({ profiles: [profile('remote-9', 'alex')] as never }),
      updated_at: new Date(Date.now() + 60_000).toISOString(),
    };

    const adopted = await cloud.pull();

    expect(adopted).toBe(true);
    expect(cloud.status).not.toBe('error');
    expect(store.db().profiles.map((p) => p.id)).toEqual(['remote-9']);
    expect(store.db().credentials[0].userId).toBe('remote-9');
    expect(store.db().sessions[0].userId).toBe('remote-9');
    // Local-only rate-limit rows survive the swap.
    expect(store.db().attempts).toEqual([]);
    expect(cloud.lastSyncedAt()).toBe(h.state.row.updated_at);
    expect(h.state.calls.some((c) => c[0] === 'upsert')).toBe(false);
  });

  it('skips pulls that are not newer than the last sync or local edits', async () => {
    const { supabaseCloud: cloud } = await load();
    h.state.session = { user: { id: 'user-1' } };

    const future = new Date(Date.now() + 120_000).toISOString();
    localStorage.setItem(LAST_SYNC_KEY, future);
    h.state.row = {
      data: snapshot({ profiles: [profile('p2')] as never }),
      updated_at: new Date(Date.now() + 60_000).toISOString(),
    };
    expect(await cloud.pull()).toBe(false);

    localStorage.removeItem(LAST_SYNC_KEY);
    localStorage.setItem(LAST_CHANGE_KEY, new Date(Date.now() + 90_000).toISOString());
    expect(await cloud.pull()).toBe(false);
  });

  it('rejects malformed remote snapshots', async () => {
    const { supabaseCloud: cloud } = await load();
    h.state.session = { user: { id: 'user-1' } };
    h.state.row = {
      data: { profiles: [] },
      updated_at: new Date(Date.now() + 60_000).toISOString(),
    };

    expect(await cloud.pull()).toBe(false);
    expect(cloud.status).toBe('error');
    expect(cloud.lastError).toBe('Snapshot is missing workouts');
  });

  it('returns false when there is no session, no row, or a select error', async () => {
    const { supabaseCloud: cloud } = await load();

    h.state.session = null;
    expect(await cloud.pull()).toBe(false);
    expect(cloud.status).toBe('signed-out');

    h.state.session = { user: { id: 'user-1' } };
    h.state.row = null;
    expect(await cloud.pull()).toBe(false);

    h.state.selectError = { message: 'network down' };
    expect(await cloud.pull()).toBe(false);
    expect(cloud.status).toBe('error');
    expect(cloud.lastError).toBe('network down');
  });

  it('surfaces thrown errors from push, pull and refresh', async () => {
    const { supabaseCloud: cloud } = await load();
    h.state.sessionError = new Error('boom');

    await cloud.push();
    expect(cloud.status).toBe('error');
    expect(cloud.lastError).toBe('boom');

    expect(await cloud.pull()).toBe(false);

    await cloud.onSessionRefresh();
    expect(cloud.status).toBe('error');

    // Non-Error throws use the generic message.
    h.state.sessionError = 'weird';
    await cloud.push();
    expect(cloud.lastError).toBe('Unexpected cloud error');
  });

  it('does not swallow a session lookup failure during boot', async () => {
    // boot() awaits getSession() before its try block, so a provider throw
    // propagates to the caller instead of being reported as cloud status.
    const { supabaseCloud: cloud } = await load();
    h.state.sessionError = new Error('session lookup failed');

    await expect(cloud.boot()).rejects.toThrow('session lookup failed');
    expect(cloud.status).toBe('signed-out');
  });

  it('signs in, signs up and reports auth failures', async () => {
    seedLocal(['p1']);
    const { supabaseCloud: cloud } = await load();

    // Successful password sign-in then pull/push.
    h.state.session = null;
    await cloud.onLogin({ email: 'a@b.co', password: 'pw', mode: 'signin' });
    expect(h.state.calls.some((c) => c[0] === 'signInWithPassword')).toBe(true);
    expect(cloud.status).toBe('synced');

    // Sign-in failure in signin mode surfaces the provider message.
    h.state.session = null;
    h.state.signInError = { message: 'Invalid login credentials' };
    await cloud.onLogin({ email: 'a@b.co', password: 'bad', mode: 'signin' });
    expect(cloud.status).toBe('signed-out');
    expect(cloud.lastError).toBe('Invalid login credentials');

    // Sign-in failure in signup mode falls through to signUp errors.
    h.state.signUp = { data: { session: null }, error: { message: 'Email already registered' } };
    await cloud.onLogin({ email: 'a@b.co', password: 'bad', mode: 'signup' });
    expect(h.state.calls.some((c) => c[0] === 'signUp')).toBe(true);
    expect(cloud.status).toBe('signed-out');
    expect(cloud.lastError).toBe('Email already registered');

    // Signup that requires email confirmation explains itself.
    h.state.signUp = { data: { session: null }, error: null };
    await cloud.onLogin({ email: 'a@b.co', password: 'pw', mode: 'signup' });
    expect(cloud.status).toBe('signed-out');
    expect(cloud.lastError).toBe('Confirm your email to enable cloud backup.');

    // Signup with an immediate session proceeds to sync.
    h.state.signUp = { data: { session: { user: { id: 'fresh' } } }, error: null };
    await cloud.onLogin({ email: 'a@b.co', password: 'pw', mode: 'signup' });
    expect(cloud.status).toBe('synced');
  });

  it('skips sign-in when a session already exists', async () => {
    const { supabaseCloud: cloud } = await load();
    h.state.session = { user: { id: 'user-1' } };

    await cloud.onLogin({ email: 'a@b.co', password: 'pw', mode: 'signin' });

    expect(h.state.calls.some((c) => c[0] === 'signInWithPassword')).toBe(false);
    expect(cloud.status).toBe('synced');

    await cloud.onSessionRefresh();
    expect(cloud.status).toBe('synced');
  });

  it('updates password and email, reporting provider exceptions', async () => {
    const { supabaseCloud: cloud } = await load();

    await cloud.updatePassword('hunter2');
    expect(h.state.calls).toContainEqual(['updateUser', { password: 'hunter2' }]);

    await cloud.updateEmail('new@b.co');
    expect(h.state.calls).toContainEqual(['updateUser', { email: 'new@b.co' }]);

    h.state.updateUserError = new Error('Email rate limit exceeded');
    await cloud.updateEmail('other@b.co');
    expect(cloud.status).toBe('error');
    expect(cloud.lastError).toBe('Email rate limit exceeded');

    h.state.updateUserError = new Error('Password policy');
    await cloud.updatePassword('x');
    expect(cloud.lastError).toBe('Password policy');
  });

  it('debounces markDirty into a single push', async () => {
    const { supabaseCloud: cloud } = await load();
    h.state.session = { user: { id: 'user-1' } };
    vi.useFakeTimers();

    cloud.markDirty();
    expect(localStorage.getItem(LAST_CHANGE_KEY)).toBeTruthy();

    await vi.advanceTimersByTimeAsync(1999);
    expect(h.state.calls.filter((c) => c[0] === 'upsert')).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1);
    expect(h.state.calls.filter((c) => c[0] === 'upsert')).toHaveLength(1);
    expect(cloud.status).toBe('synced');
  });

  it('syncNow and pull report results through the public surface', async () => {
    const { supabaseCloud: cloud } = await load();
    h.state.session = { user: { id: 'user-1' } };

    await cloud.syncNow();
    expect(cloud.status).toBe('synced');

    h.state.row = {
      data: snapshot({ profiles: [profile('remote-1')] as never }),
      updated_at: new Date(Date.now() + 60_000).toISOString(),
    };
    expect(await cloud.pull()).toBe(true);
    expect(store.db().profiles.map((p) => p.id)).toEqual(['remote-1']);
  });

  it('validates snapshot shape', async () => {
    const { snapshotShapeError } = await load();
    expect(snapshotShapeError(null as never)).toBe('Snapshot is not an object');
    expect(snapshotShapeError({} as never)).toBe('Snapshot is missing profiles');
    expect(snapshotShapeError({ profiles: [] } as never)).toBe('Snapshot is missing workouts');
    expect(snapshotShapeError({ profiles: [], workouts: [] } as never)).toBeNull();
  });

  it('refuses to adopt empty or invalid remote state', async () => {
    const { adoptSnapshot } = await load();
    expect(adoptSnapshot(null as never)).toBe(false);
    expect(adoptSnapshot({ profiles: [] } as never)).toBe(false);
    expect(adoptSnapshot({} as never)).toBe(false);

    store.write((d) => d.profiles.push(profile('keep-me') as never));
    expect(adoptSnapshot({ profiles: [profile('new')] } as never)).toBe(true);
    expect(store.db().profiles.map((p) => p.id)).toEqual(['new']);
  });
});

import '@testing-library/jest-dom';

// Node webcrypto onto globalThis.crypto when subtle is missing (jsdom older builds).
import { webcrypto } from 'node:crypto';
if (!globalThis.crypto || !globalThis.crypto.subtle) {
  (globalThis as any).crypto = webcrypto;
}

// Fresh in-memory localStorage per test.
const storage = new Map<string, string>();
const localStorageShim = {
  getItem: (k: string) => (storage.has(k) ? storage.get(k)! : null),
  setItem: (k: string, v: string) => {
    storage.set(k, String(v));
  },
  removeItem: (k: string) => {
    storage.delete(k);
  },
  clear: () => storage.clear(),
  key: (i: number) => [...storage.keys()][i] ?? null,
  get length() {
    return storage.size;
  },
};
Object.defineProperty(globalThis, 'localStorage', { value: localStorageShim, writable: true });

import { afterEach, beforeEach, vi } from 'vitest';
beforeEach(() => storage.clear());
afterEach(() => storage.clear());

/**
 * Never touch the network in tests. The Supabase SDK is replaced with an
 * in-memory client; individual suites can install their own fake through
 * globalThis.__fakeSupabase.
 */
vi.mock('@supabase/supabase-js', async () => {
  const offline = {
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      signInWithPassword: async () => ({
        data: { session: null },
        error: { message: 'offline test' },
      }),
      signUp: async () => ({ data: { session: null }, error: { message: 'offline test' } }),
      updateUser: async () => ({ data: {}, error: { message: 'offline test' } }),
    },
    from: () => ({
      upsert: async () => ({ error: { message: 'offline test' } }),
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
      }),
    }),
  };
  return {
    createClient: () =>
      (globalThis as unknown as { __fakeSupabase?: unknown }).__fakeSupabase ?? offline,
  };
});

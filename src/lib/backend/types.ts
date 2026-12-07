import type { Database } from '../store';

/**
 * Domain records mirrored to the cloud. Credentials, sessions and rate-limit
 * attempts stay local — they are never uploaded.
 */
export type Snapshot = Omit<Database, 'credentials' | 'sessions' | 'attempts'>;

export type CloudStatus = 'disabled' | 'connecting' | 'signed-out' | 'syncing' | 'synced' | 'error';

export interface LoginInput {
  email: string;
  password: string;
  mode: 'signin' | 'signup';
  username?: string;
  displayName?: string;
}

/**
 * Persistence backend contract. The default implementation is local-only; the
 * Supabase implementation mirrors the same snapshot shape so every module in
 * src/lib/data can stay backend-agnostic.
 */
export interface CloudBackend {
  readonly kind: 'local' | 'supabase';
  readonly enabled: boolean;
  readonly status: CloudStatus;
  readonly lastError: string | null;

  subscribe(listener: () => void): () => void;
  lastSyncedAt(): string | null;

  boot(): Promise<void>;
  onLogin(input: LoginInput): Promise<void>;
  onSessionRefresh(): Promise<void>;
  updatePassword(password: string): Promise<void>;
  updateEmail(email: string): Promise<void>;

  pull(): Promise<boolean>;
  push(): Promise<void>;
  syncNow(): Promise<void>;
  markDirty(): void;
}

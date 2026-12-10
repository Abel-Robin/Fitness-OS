import type { Credential, Profile, Session, UserSettings } from './types';
import { db, filterBy, findBy, insertRow, write } from './store';
import {
  generateLoginCode,
  generateToken,
  hashSecret,
  sha256,
  validatePassword,
  validateUsername,
  verifySecret,
  RESERVED_USERNAMES,
  B64,
} from './crypto';
import { accentFor, nowISO, uid } from './utils';
import { seedStarterContent } from './data/onboarding';
import { cloud } from './backend';

export const SESSION_KEY = 'forge.session.token';
const SESSION_DAYS = 30;
const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_WINDOW = 8;

export class AuthError extends Error {
  code: string;
  constructor(message: string, code = 'auth_error') {
    super(message);
    this.code = code;
  }
}

function deviceLabel(): string {
  const ua = navigator.userAgent;
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Mac/.test(ua)
      ? 'macOS'
      : /Android/.test(ua)
        ? 'Android'
        : /iPhone|iPad/.test(ua)
          ? 'iOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Unknown OS';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Safari\//.test(ua)
        ? 'Safari'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : 'Browser';
  return `${browser} · ${os}`;
}

function noteAttempt(key: string) {
  const cutoff = Date.now() - ATTEMPT_WINDOW_MS;
  write((d) => {
    d.attempts = d.attempts.filter((a) => a.at > cutoff);
    d.attempts.push({ key, at: Date.now() });
  });
}

function tooManyAttempts(key: string): boolean {
  const cutoff = Date.now() - ATTEMPT_WINDOW_MS;
  return (
    db().attempts.filter((a) => a.key === key && a.at > cutoff).length >= MAX_ATTEMPTS_PER_WINDOW
  );
}

/**
 * Autofill can add a space at the start or end of a password. Spaces there are
 * not part of the password, so sign up and sign in ignore them.
 */
export function normalizePassword(password: string): string {
  return password.trim();
}

export interface SignUpInput {
  email: string;
  password: string;
  username: string;
  displayName: string;
}

export async function signUp(input: SignUpInput): Promise<{ profile: Profile; loginCode: string }> {
  const email = input.email.trim().toLowerCase();
  const username = input.username.trim();
  const password = normalizePassword(input.password);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    throw new AuthError('Enter a valid email address.');
  const pwError = validatePassword(password);
  if (pwError) throw new AuthError(pwError);
  const userError = validateUsername(username);
  if (userError) throw new AuthError(userError);
  if (RESERVED_USERNAMES.has(username.toLowerCase()))
    throw new AuthError('That username is reserved.', 'reserved');
  if (input.displayName.trim().length < 2)
    throw new AuthError('Display name must be at least 2 characters.');

  if (findBy('credentials', (c) => c.emailLower === email))
    throw new AuthError('An account with that email already exists.', 'email_taken');
  if (findBy('credentials', (c) => c.usernameLower === username.toLowerCase()))
    throw new AuthError('That username is taken.', 'username_taken');

  const passwordHash = await hashSecret(password, 600_000);
  const loginCode = generateLoginCode();
  const codeHash = await hashSecret(loginCode.replace('-', ''), 60_000);
  const id = uid('usr');
  const now = nowISO();

  const profile: Profile = {
    id,
    username,
    usernameLower: username.toLowerCase(),
    displayName: input.displayName.trim(),
    email,
    bio: '',
    accent: accentFor(id),
    xp: 0,
    level: 1,
    streak: 0,
    bestStreak: 0,
    totalWorkouts: 0,
    weeklyGoal: 4,
    createdAt: now,
    lastWorkoutAt: null,
    privacy: { profile: 'public', activity: 'public', showWorkouts: true },
  };

  const credential: Credential = {
    userId: id,
    usernameLower: username.toLowerCase(),
    emailLower: email,
    password: passwordHash,
    code: codeHash,
    codePreview: `${loginCode.slice(0, 2)}••-••${loginCode.slice(-2)}`,
    codeCreatedAt: now,
    codeRevoked: false,
    failedAttempts: 0,
    lockedUntil: null,
    updatedAt: now,
  };

  const settings: UserSettings = {
    userId: id,
    unit: 'kg',
    theme: 'dark',
    defaultRestSec: 90,
    autoRestTimer: true,
    showRpe: false,
    rpeEnabled: false,
    weekStart: 'monday',
    timeFormat: '24',
    dateFormat: 'iso',
    equipmentProfileId: 'eqp_commercial',
    cues: { sound: true, haptics: true },
    digest: { enabled: false, muted: [] },
    wakeLock: false,
    restNotification: false,
    notifications: {
      workoutReminders: true,
      prAlerts: true,
      friendActivity: true,
      likesAndComments: true,
    },
    privacy: { defaultPostVisibility: 'public', shareWorkoutsByDefault: true },
    updatedAt: now,
  };

  write((d) => {
    d.profiles.push(profile);
    d.credentials.push(credential);
    d.settings.push(settings);
  });

  seedStarterContent(id);
  await createSession(id);
  void cloud.onLogin({
    email,
    password,
    mode: 'signup',
    username,
    displayName: input.displayName.trim(),
  });
  return { profile, loginCode };
}

export async function createSession(userId: string): Promise<string> {
  const token = generateToken();
  const tokenHash = await sha256(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  const session: Session = {
    id: uid('ses'),
    userId,
    tokenHash,
    createdAt: now.toISOString(),
    issuedAt: now.toISOString(),
    lastSeenAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    device: deviceLabel(),
  };
  insertRow('sessions', session);
  localStorage.setItem(SESSION_KEY, token);
  return token;
}

export async function getSessionUser(): Promise<Profile | null> {
  const token = localStorage.getItem(SESSION_KEY);
  if (!token) return null;
  const tokenHash = await sha256(token);
  const session = findBy('sessions', (s) => s.tokenHash === tokenHash);
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() < Date.now()) {
    write((d) => {
      d.sessions = d.sessions.filter((s) => s.id !== session.id);
    });
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
  const profile = findBy('profiles', (p) => p.id === session.userId);
  if (!profile || profile.deletedAt) return null;
  if (
    profile.sessionsRevokedAt &&
    new Date(session.issuedAt ?? session.createdAt).getTime() < profile.sessionsRevokedAt
  ) {
    write((d) => {
      d.sessions = d.sessions.filter((s) => s.id !== session.id);
    });
    localStorage.removeItem(SESSION_KEY);
    return null;
  }

  // Refresh last seen at most once a minute to limit writes.
  if (Date.now() - new Date(session.lastSeenAt).getTime() > 60_000) {
    write((d) => {
      const s = d.sessions.find((x) => x.id === session.id);
      if (s) s.lastSeenAt = nowISO();
    });
  }
  return profile;
}

export function signOut() {
  const token = localStorage.getItem(SESSION_KEY);
  if (token) {
    sha256(token).then((hash) => {
      write((d) => {
        d.sessions = d.sessions.filter((s) => s.tokenHash !== hash);
      });
    });
  }
  localStorage.removeItem(SESSION_KEY);
}

/**
 * Password sign-in. The identifier is the account email or the username (an
 * optional leading `@` is ignored), so a signed-up user cannot get stuck by
 * typing the handle the app showed them instead of the email.
 */
export async function signInWithPassword(identifier: string, password: string): Promise<Profile> {
  const key = identifier.trim().replace(/^@/, '').toLowerCase();
  const rateKey = `pw:${key}`;
  if (tooManyAttempts(rateKey))
    throw new AuthError('Too many attempts. Wait 15 minutes and try again.', 'rate_limited');
  const cred = findBy('credentials', (c) => c.emailLower === key || c.usernameLower === key);
  if (!cred) {
    noteAttempt(rateKey);
    // The store is per browser, so a common cause is signing in somewhere else.
    throw new AuthError(
      'No account on this browser has that email or username. Create an account, or sign in on the browser where you registered.',
      'missing',
    );
  }
  return verifyCredential(cred, normalizePassword(password), rateKey);
}

export async function signInWithCode(username: string, code: string): Promise<Profile> {
  const usernameLower = username.trim().toLowerCase();
  const rateKey = `code:${usernameLower}`;
  if (tooManyAttempts(rateKey))
    throw new AuthError('Too many attempts. Wait 15 minutes and try again.', 'rate_limited');
  const cred = findBy('credentials', (c) => c.usernameLower === usernameLower);
  if (!cred || !cred.code || cred.codeRevoked) {
    noteAttempt(rateKey);
    throw new AuthError('Username or login code is incorrect.', 'invalid');
  }
  const normalized = code.replace(/[\s-]/g, '').toUpperCase();
  if (normalized.length !== 8)
    throw new AuthError('Login codes are 8 characters, like K7QF-M9XA.', 'format');
  if (cred.lockedUntil && new Date(cred.lockedUntil).getTime() > Date.now())
    throw new AuthError(lockMessage(cred), 'locked');
  const ok = await verifySecret(normalized, cred.code);
  if (!ok) {
    noteAttempt(rateKey);
    await registerFailure(cred.userId);
    throw new AuthError('Username or login code is incorrect.', 'invalid');
  }
  await clearFailures(cred.userId);
  return finishLogin(cred.userId);
}

async function verifyCredential(
  cred: Credential,
  secret: string,
  rateKey: string,
): Promise<Profile> {
  if (cred.lockedUntil && new Date(cred.lockedUntil).getTime() > Date.now())
    throw new AuthError(lockMessage(cred), 'locked');
  const ok = await verifySecret(secret, cred.password);
  if (!ok) {
    noteAttempt(rateKey);
    await registerFailure(cred.userId);
    throw new AuthError('Email, username or password is incorrect.', 'invalid');
  }
  await clearFailures(cred.userId);
  // Transparently upgrade legacy (120k) hashes to 600k on next successful login.
  if (cred.password.iterations < 600_000) {
    const upgraded = await hashSecret(secret, 600_000);
    write((d) => {
      const c = d.credentials.find((x) => x.userId === cred.userId);
      if (c) {
        c.password = upgraded as unknown as typeof c.password;
        c.updatedAt = nowISO();
      }
    });
  }
  return finishLogin(cred.userId, { email: cred.emailLower, password: secret });
}

function lockMessage(cred: Credential) {
  const until = cred.lockedUntil ? new Date(cred.lockedUntil) : new Date();
  const mins = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60000));
  return `Account temporarily locked after repeated failures. Try again in ${mins} minute${mins === 1 ? '' : 's'}, or use another sign-in method.`;
}

async function registerFailure(userId: string) {
  const cred = findBy('credentials', (c) => c.userId === userId);
  if (!cred) return;
  const attempts = cred.failedAttempts + 1;
  write((d) => {
    const c = d.credentials.find((x) => x.userId === userId);
    if (!c) return;
    c.failedAttempts = attempts;
    if (attempts >= MAX_FAILURES) {
      c.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60000).toISOString();
      c.failedAttempts = 0;
    }
    c.updatedAt = nowISO();
  });
}

async function clearFailures(userId: string) {
  write((d) => {
    const c = d.credentials.find((x) => x.userId === userId);
    if (!c) return;
    c.failedAttempts = 0;
    c.lockedUntil = null;
    c.updatedAt = nowISO();
  });
}

async function finishLogin(
  userId: string,
  cloudInput?: { email: string; password: string },
): Promise<Profile> {
  const profile = findBy('profiles', (p) => p.id === userId);
  if (!profile || profile.deletedAt) throw new AuthError('Account is not available.', 'missing');
  await createSession(userId);
  if (cloudInput) {
    void cloud.onLogin({ ...cloudInput, mode: 'signin' });
  } else {
    void cloud.onSessionRefresh();
  }
  return profile;
}

/** Generate a replacement login code. Requires the account password. */
export async function regenerateLoginCode(userId: string, password: string): Promise<string> {
  const cred = findBy('credentials', (c) => c.userId === userId);
  if (!cred) throw new AuthError('Account not found.');
  const ok = await verifySecret(normalizePassword(password), cred.password);
  if (!ok) throw new AuthError('Password is incorrect.', 'invalid');
  const code = generateLoginCode();
  const codeHash = await hashSecret(code.replace('-', ''), 60_000);
  write((d) => {
    const c = d.credentials.find((x) => x.userId === userId);
    if (!c) return;
    c.code = codeHash;
    c.codePreview = `${code.slice(0, 2)}••-••${code.slice(-2)}`;
    c.codeCreatedAt = nowISO();
    c.codeRevoked = false;
    c.updatedAt = nowISO();
  });
  return code;
}

export async function revokeLoginCode(userId: string, password: string) {
  const cred = findBy('credentials', (c) => c.userId === userId);
  if (!cred) throw new AuthError('Account not found.');
  const ok = await verifySecret(normalizePassword(password), cred.password);
  if (!ok) throw new AuthError('Password is incorrect.', 'invalid');
  write((d) => {
    const c = d.credentials.find((x) => x.userId === userId);
    if (!c) return;
    c.code = null;
    c.codeRevoked = true;
    c.codePreview = 'revoked';
    c.updatedAt = nowISO();
  });
}

export async function changePassword(userId: string, current: string, next: string) {
  const cred = findBy('credentials', (c) => c.userId === userId);
  if (!cred) throw new AuthError('Account not found.');
  if (!(await verifySecret(normalizePassword(current), cred.password)))
    throw new AuthError('Current password is incorrect.', 'invalid');
  const pwError = validatePassword(normalizePassword(next));
  if (pwError) throw new AuthError(pwError);
  const hash = await hashSecret(normalizePassword(next), 600_000);
  write((d) => {
    const c = d.credentials.find((x) => x.userId === userId);
    if (c) {
      c.password = hash;
      c.updatedAt = nowISO();
    }
  });
  void cloud.updatePassword(next);
}

export function credentialFor(userId: string): Credential | undefined {
  return findBy('credentials', (c) => c.userId === userId);
}

/** Recovery: verify identity with an active login code, then set a new password. */
export async function recoverWithCode(username: string, code: string, newPassword: string) {
  const usernameLower = username.trim().toLowerCase();
  const rateKey = `recover:${usernameLower}`;
  if (tooManyAttempts(rateKey))
    throw new AuthError('Too many attempts. Try again later.', 'rate_limited');
  const cred = findBy('credentials', (c) => c.usernameLower === usernameLower);
  if (!cred || !cred.code || cred.codeRevoked) {
    noteAttempt(rateKey);
    throw new AuthError('We could not verify that username and code.', 'invalid');
  }
  const normalized = code.replace(/[\s-]/g, '').toUpperCase();
  const ok = await verifySecret(normalized, cred.code);
  if (!ok) {
    noteAttempt(rateKey);
    throw new AuthError('We could not verify that username and code.', 'invalid');
  }
  const pwError = validatePassword(normalizePassword(newPassword));
  if (pwError) throw new AuthError(pwError);
  const hash = await hashSecret(normalizePassword(newPassword), 600_000);
  write((d) => {
    const c = d.credentials.find((x) => x.userId === cred.userId);
    if (!c) return;
    c.password = hash;
    c.failedAttempts = 0;
    c.lockedUntil = null;
    c.updatedAt = nowISO();
  });
  return finishLogin(cred.userId, {
    email: cred.emailLower,
    password: normalizePassword(newPassword),
  });
}

export async function changeEmail(userId: string, email: string, password: string) {
  const emailLower = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailLower))
    throw new AuthError('Enter a valid email address.');
  const existing = findBy('credentials', (c) => c.emailLower === emailLower && c.userId !== userId);
  if (existing) throw new AuthError('That email is already in use.', 'email_taken');
  const cred = findBy('credentials', (c) => c.userId === userId);
  if (!cred) throw new AuthError('Account not found.');
  if (!(await verifySecret(normalizePassword(password), cred.password)))
    throw new AuthError('Password is incorrect.', 'invalid');
  write((d) => {
    const c = d.credentials.find((x) => x.userId === userId);
    if (c) {
      c.emailLower = emailLower;
      c.updatedAt = nowISO();
    }
    const p = d.profiles.find((x) => x.id === userId);
    if (p) p.email = emailLower;
  });
  void cloud.updateEmail(emailLower);
}

export async function changeUsername(userId: string, username: string, password: string) {
  const userError = validateUsername(username);
  if (userError) throw new AuthError(userError);
  if (RESERVED_USERNAMES.has(username.toLowerCase()))
    throw new AuthError('That username is reserved.', 'reserved');
  const exists = findBy(
    'credentials',
    (c) => c.usernameLower === username.toLowerCase() && c.userId !== userId,
  );
  if (exists) throw new AuthError('That username is taken.', 'username_taken');
  const cred = findBy('credentials', (c) => c.userId === userId);
  if (!cred) throw new AuthError('Account not found.');
  if (!(await verifySecret(normalizePassword(password), cred.password)))
    throw new AuthError('Password is incorrect.', 'invalid');
  write((d) => {
    const c = d.credentials.find((x) => x.userId === userId);
    if (c) {
      c.usernameLower = username.toLowerCase();
      c.updatedAt = nowISO();
    }
    const p = d.profiles.find((x) => x.id === userId);
    if (p) {
      p.username = username;
      p.usernameLower = username.toLowerCase();
    }
  });
}

export function sessionsFor(userId: string): Session[] {
  const token = localStorage.getItem(SESSION_KEY);
  return filterBy(
    'sessions',
    (s) => s.userId === userId && new Date(s.expiresAt).getTime() > Date.now(),
  ).sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
}

export async function isCurrentSession(session: Session): Promise<boolean> {
  const token = localStorage.getItem(SESSION_KEY);
  if (!token) return false;
  return (await sha256(token)) === session.tokenHash;
}

export function revokeSession(sessionId: string) {
  write((d) => {
    d.sessions = d.sessions.filter((s) => s.id !== sessionId);
  });
}

export function revokeOtherSessions(userId: string) {
  const token = localStorage.getItem(SESSION_KEY);
  if (!token) return;
  sha256(token).then((hash) => {
    write((d) => {
      d.sessions = d.sessions.filter((s) => s.userId !== userId || s.tokenHash === hash);
    });
  });
}

/** Hash export used by tests / diagnostics to prove codes are not stored in plaintext. */
export const _internal = { B64 };

/** Web Crypto helpers: PBKDF2 password / login-code hashing. */

const enc = new TextEncoder();

function toB64(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}
function fromB64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomBytes(len: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(len));
}

export async function pbkdf2(
  secret: string,
  salt: Uint8Array,
  iterations: number,
): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return toB64(bits);
}

export const B64 = { to: toB64, from: fromB64 };

export async function hashSecret(secret: string, iterations = 120_000) {
  const salt = randomBytes(16);
  const hash = await pbkdf2(secret, salt, iterations);
  return {
    algo: 'pbkdf2-sha256' as const,
    iterations,
    salt: toB64(salt.buffer as ArrayBuffer),
    hash,
  };
}

export async function verifySecret(
  secret: string,
  stored: { iterations: number; salt: string; hash: string },
): Promise<boolean> {
  if (
    !Number.isFinite(stored.iterations) ||
    stored.iterations < 10_000 ||
    stored.iterations > 10_000_000
  ) {
    return false;
  }
  const salt = fromB64(stored.salt);
  const hash = await pbkdf2(secret, salt, stored.iterations);
  return timingSafeEqual(hash, stored.hash);
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return toB64(buf);
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** 8-char human-friendly code with a dash, e.g. K7QF-M9XA. */
export function generateLoginCode(): string {
  const bytes = randomBytes(8);
  const chars = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]);
  return `${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`;
}

export function generateToken(): string {
  return toB64(randomBytes(32).buffer as ArrayBuffer);
}

export function validatePassword(pw: string): string | null {
  if (pw.length < 8) return 'Password must be at least 8 characters.';
  if (!/[a-zA-Z]/.test(pw)) return 'Password must include a letter.';
  if (!/[0-9]/.test(pw)) return 'Password must include a number.';
  return null;
}

export function validateUsername(name: string): string | null {
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(name))
    return 'Username must be 3–20 characters: letters, numbers or underscore.';
  return null;
}

export const RESERVED_USERNAMES = new Set([
  'admin',
  'forge',
  'support',
  'root',
  'system',
  'moderator',
  'official',
]);

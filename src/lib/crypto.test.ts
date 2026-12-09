import { describe, expect, it } from 'vitest';
import {
  pbkdf2,
  B64,
  timingSafeEqual,
  randomBytes,
  generateToken,
  generateLoginCode,
} from './crypto';

describe('crypto', () => {
  it('PBKDF2 known-answer vector (120000 iters)', async () => {
    const salt = B64.from('MDEyMzQ1Njc4OWFiY2RlZg=='.replace(/=/g, '')); // not used
    void salt;
    const enc = new TextEncoder();
    const saltBytes = new Uint8Array([...new TextEncoder().encode('0123456789abcdef')]);
    const hash = await pbkdf2('correct horse battery staple', saltBytes, 120_000);
    // compare hex
    const hex = [...atob(hash)].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
    // pbkdf2 returns base64 of 32 bytes; convert properly:
    const bytes = Uint8Array.from(atob(hash), (c) => c.charCodeAt(0));
    const hex2 = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    expect(hex2).toBe('fc751685d85e1a1b0bd3bfe66d90f181053171e1b44b214a95d2e03037494efd');
    void enc;
  });

  it('timingSafeEqual behaves', () => {
    expect(timingSafeEqual('abc', 'abc')).toBe(true);
    expect(timingSafeEqual('abc', 'abd')).toBe(false);
    expect(timingSafeEqual('abc', 'abcd')).toBe(false);
  });

  it('randomBytes length and uniqueness', () => {
    const a = randomBytes(16);
    const b = randomBytes(16);
    expect(a.length).toBe(16);
    expect(Array.from(a)).not.toEqual(Array.from(b));
  });

  it('generateToken length > 0 and unique', () => {
    expect(generateToken().length).toBeGreaterThan(0);
    expect(generateToken()).not.toBe(generateToken());
  });

  it('generateLoginCode format', () => {
    expect(generateLoginCode()).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  });
});

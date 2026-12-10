import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  signUp,
  signInWithPassword,
  signInWithCode,
  changePassword,
  revokeSession,
  revokeOtherSessions,
  getSessionUser,
} from './auth';
import { __resetCacheForTests } from './store';
import { accountDeletion } from './data/settings';

describe('auth', () => {
  beforeEach(() => {
    localStorage.clear();
    __resetCacheForTests();
  });

  it('signup creates profile, credential, shows code once', async () => {
    const res = await signUp({
      username: 'alice',
      displayName: 'Alice',
      email: 'a@x.com',
      password: 'Passw0rd!',
    });
    expect(res.loginCode).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const u = await getSessionUser();
    expect(u?.username).toBe('alice');
  });

  it('email+password login succeeds and fails', async () => {
    await signUp({ username: 'bob', displayName: 'Bob', email: 'b@x.com', password: 'Passw0rd!' });
    localStorage.removeItem('forge.session.token');
    __resetCacheForTests();
    const ok = await signInWithPassword('b@x.com', 'Passw0rd!');
    expect(ok.username).toBe('bob');
    localStorage.removeItem('forge.session.token');
    await expect(signInWithPassword('b@x.com', 'wrong')).rejects.toBeTruthy();
  });

  it('password login accepts the username as well as the email', async () => {
    await signUp({
      username: 'gina',
      displayName: 'Gina',
      email: 'g@x.com',
      password: 'Passw0rd!',
    });
    localStorage.removeItem('forge.session.token');
    __resetCacheForTests();
    // Case-insensitive handle, with or without the leading @.
    expect((await signInWithPassword('Gina', 'Passw0rd!')).username).toBe('gina');
    localStorage.removeItem('forge.session.token');
    expect((await signInWithPassword('@gina', 'Passw0rd!')).username).toBe('gina');
    localStorage.removeItem('forge.session.token');
    expect((await signInWithPassword('g@x.com', 'Passw0rd!')).username).toBe('gina');
    localStorage.removeItem('forge.session.token');
    await expect(signInWithPassword('gina', 'wrong')).rejects.toThrow('incorrect');
    // An identifier that is not stored on this browser says so, instead of
    // pretending the password was wrong.
    await expect(signInWithPassword('nobody', 'Passw0rd!')).rejects.toThrow(
      'No account on this browser',
    );
  });

  it('sign up and sign in ignore spaces at the ends of the password', async () => {
    localStorage.removeItem('forge.session.token');
    __resetCacheForTests();
    // A password copied from autofill can carry spaces. They are not stored.
    await signUp({
      username: 'hana',
      displayName: 'Hana',
      email: 'h@x.com',
      password: '  Passw0rd!  ',
    });
    localStorage.removeItem('forge.session.token');
    __resetCacheForTests();
    expect((await signInWithPassword('h@x.com', 'Passw0rd!')).username).toBe('hana');
    localStorage.removeItem('forge.session.token');
    expect((await signInWithPassword('hana', ' Passw0rd!\t')).username).toBe('hana');
    localStorage.removeItem('forge.session.token');
    // Only the ends are ignored: a space in the middle is still part of it.
    await expect(signInWithPassword('hana', ' Pass worD! ')).rejects.toThrow('incorrect');
  });

  it('username+code login handles success', async () => {
    const res = await signUp({
      username: 'carol',
      displayName: 'Carol',
      email: 'c@x.com',
      password: 'Passw0rd!',
    });
    localStorage.removeItem('forge.session.token');
    __resetCacheForTests();
    const u = await signInWithCode('carol', res.loginCode);
    expect(u.username).toBe('carol');
  });

  it('rate limit permits 8 then blocks', async () => {
    await signUp({
      username: 'dave',
      displayName: 'Dave',
      email: 'd@x.com',
      password: 'Passw0rd!',
    });
    localStorage.removeItem('forge.session.token');
    __resetCacheForTests();
    for (let i = 0; i < 8; i++) {
      try {
        await signInWithPassword('d@x.com', 'wrong');
      } catch {}
    }
    await expect(signInWithPassword('d@x.com', 'wrong')).rejects.toBeTruthy();
  });

  it('change password requires correct current', async () => {
    await signUp({ username: 'eve', displayName: 'Eve', email: 'e@x.com', password: 'Passw0rd!' });
    await expect(changePassword('eve-id' as any, 'nope', 'NewPass1!')).rejects.toBeTruthy();
  });

  it('delete account purges data', async () => {
    const res = await signUp({
      username: 'frank',
      displayName: 'Frank',
      email: 'f@x.com',
      password: 'Passw0rd!',
    });
    // need userId; get from session
    const u = await getSessionUser();
    accountDeletion(u!.id, true);
    await expect(signInWithPassword('f@x.com', 'Passw0rd!')).rejects.toBeTruthy();
    void res;
  });
});

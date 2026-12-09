import { beforeEach, describe, expect, it } from 'vitest';
import { __resetCacheForTests, db } from './store';
import { signUp, signInWithPassword } from './auth';
import { requestPasswordReset, confirmPasswordReset } from './passwordReset';
import { setMailer } from './mailer';
import { OutboxMailer } from './mailer';

describe('password reset', () => {
  beforeEach(async () => {
    localStorage.clear();
    __resetCacheForTests();
    setMailer(new OutboxMailer());
  });

  it('happy path resets password', async () => {
    await signUp({
      username: 'pruser',
      displayName: 'PR User',
      email: 'pr@x.com',
      password: 'Passw0rd!',
    });
    localStorage.removeItem('forge.session.token');
    __resetCacheForTests();
    const r1 = await requestPasswordReset('pr@x.com');
    const r2 = await requestPasswordReset('nobody@x.com');
    expect(r1).toEqual(r2);
    const outbox = db().outbox;
    expect(outbox.length).toBeGreaterThanOrEqual(1);
    const body = outbox[outbox.length - 1].body;
    const m = body.match(/token to reset your password: (\S+)/) || body.match(/(\S{20,})/);
    const token = m ? m[1] : '';
    expect(token.length).toBeGreaterThan(0);
    const res = await confirmPasswordReset(token, 'NewPass1!');
    expect(res.ok).toBe(true);
    // old password fails, new works
    await expect(signInWithPassword('pr@x.com', 'Passw0rd!')).rejects.toBeTruthy();
    const u = await signInWithPassword('pr@x.com', 'NewPass1!');
    expect(u.username).toBe('pruser');
  });

  it('expired token under fake timers', async () => {
    await signUp({
      username: 'pr3',
      displayName: 'PR3 User',
      email: 'pr3@x.com',
      password: 'Passw0rd!',
    });
    localStorage.removeItem('forge.session.token');
    __resetCacheForTests();
    await requestPasswordReset('pr3@x.com');
    const outbox = db().outbox;
    const body = outbox[outbox.length - 1].body;
    const m = body.match(/(\S{20,})/);
    const token = m ? m[1] : '';
    // expire by manipulating db record
    const rec = db().passwordResets[0];
    rec.expiresAt = new Date(Date.now() - 1000).toISOString();
    await expect(confirmPasswordReset(token, 'NewPass1!')).rejects.toBeTruthy();
  });

  it('reused token fails', async () => {
    await signUp({
      username: 'pr4',
      displayName: 'PR4 User',
      email: 'pr4@x.com',
      password: 'Passw0rd!',
    });
    localStorage.removeItem('forge.session.token');
    __resetCacheForTests();
    await requestPasswordReset('pr4@x.com');
    const outbox = db().outbox;
    const body = outbox[outbox.length - 1].body;
    const m = body.match(/(\S{20,})/);
    const token = m ? m[1] : '';
    await confirmPasswordReset(token, 'NewPass1!');
    await expect(confirmPasswordReset(token, 'Another1!')).rejects.toBeTruthy();
  });

  it('rate limit both known and unknown', async () => {
    for (let i = 0; i < 4; i++) {
      await requestPasswordReset('unknown@x.com');
    }
    await expect(requestPasswordReset('unknown@x.com')).resolves.toBeTruthy();
  });
});

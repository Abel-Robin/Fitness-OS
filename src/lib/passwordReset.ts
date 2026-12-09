import { write, db, findBy, filterBy } from './store';
import { sha256, generateToken, hashSecret, validatePassword } from './crypto';
import { getMailer } from './mailer';
import { nowISO, uid } from './utils';

const TOKEN_TTL_MS = 30 * 60 * 1000;
const RATE_LIMIT = 3;
const RATE_WINDOW_MS = 60 * 60 * 1000;

export interface ResetResult {
  ok: true;
  message: string;
}

/** Request a reset link. Always returns the same shape for known/unknown emails. */
export async function requestPasswordReset(email: string): Promise<ResetResult> {
  const emailLower = email.trim().toLowerCase();
  const now = Date.now();

  // Rate limit: count recent requests for this email (known or unknown alike).
  const recent = filterBy('passwordResets', (r) => {
    if (r.emailLower !== emailLower) return false;
    return now - new Date(r.createdAt).getTime() < RATE_WINDOW_MS;
  });
  const limited = recent.length >= RATE_LIMIT;

  // Always do the hashing work for timing parity.
  const token = generateToken();
  const tokenHash = await sha256(token);

  const profile = findBy('profiles', (p) => p.email === emailLower && !p.deletedAt);

  if (profile && !limited) {
    write((d) => {
      d.passwordResets.push({
        id: uid('rst'),
        emailLower,
        tokenHash,
        expiresAt: new Date(now + TOKEN_TTL_MS).toISOString(),
        used: false,
        createdAt: nowISO(),
      });
    });
    const mailer = getMailer();
    await mailer.send({
      to: emailLower,
      subject: 'Reset your FORGE password',
      body: `Use this token to reset your password: ${token}\nIt expires in 30 minutes.`,
    });
  } else {
    // Unknown email or rate-limited: perform equivalent hashing work, store nothing.
    await sha256(token + emailLower);
  }

  return { ok: true, message: 'If an account exists for that email, a reset link has been sent.' };
}

export async function confirmPasswordReset(
  token: string,
  newPassword: string,
): Promise<ResetResult> {
  const validationError = validatePassword(newPassword);
  if (validationError) throw new Error(validationError);

  const tokenHash = await sha256(token);
  const record = findBy('passwordResets', (r) => r.tokenHash === tokenHash);

  if (!record || record.used) throw new Error('Invalid or already used reset token.');
  if (new Date(record.expiresAt).getTime() < Date.now())
    throw new Error('Reset token has expired.');

  const credential = findBy('credentials', (c) => c.emailLower === record.emailLower);
  if (!credential) throw new Error('Account not found.');

  const passwordHash = await hashSecret(newPassword, 600_000);
  write((d) => {
    const c = d.credentials.find((x) => x.userId === credential.userId);
    if (c) {
      c.password = passwordHash as unknown as typeof c.password;
      c.updatedAt = nowISO();
    }
    const p = d.profiles.find((x) => x.id === credential.userId);
    if (p) p.sessionsRevokedAt = Date.now();
    d.sessions = d.sessions.filter((s) => s.userId !== credential.userId);
    const r = d.passwordResets.find((x) => x.id === record.id);
    if (r) r.used = true;
  });

  return { ok: true, message: 'Password reset successful. Please sign in.' };
}

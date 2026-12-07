// Supabase Edge Function — username + login-code authentication.
//
// Deploy:  supabase functions deploy login-code --no-verify-jwt
// Secrets: SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL (provided automatically)
//
// Security model
//  * Only a PBKDF2-SHA256 hash of the login code is stored (username_credentials).
//  * The service role key never reaches the browser; this function runs server-side.
//  * Attempts are rate limited per username and locked after repeated failures.
//  * A successful verification mints a Supabase session for the user's email using
//    an admin-generated magic link, which the client exchanges with verifyOtp.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;
const ITERATIONS = 60_000;

const enc = new TextEncoder();

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

async function pbkdf2(secret: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return bytesToB64(new Uint8Array(bits));
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  let payload: { username?: string; code?: string };
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const username = (payload.username ?? '').trim().toLowerCase();
  const code = (payload.code ?? '').replace(/[\s-]/g, '').toUpperCase();
  if (!username || code.length !== 8) {
    return json({ error: 'Username and an 8-character code are required.' }, 400);
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  );

  const { data: cred, error } = await admin
    .from('username_credentials')
    .select('user_id, login_code_hash, login_code_salt, code_revoked, failed_attempts, locked_until')
    .eq('username_lower', username)
    .maybeSingle();

  if (error) {
    console.error('credential lookup failed', error.message);
    return json({ error: 'Sign-in is temporarily unavailable.' }, 503);
  }
  if (!cred || !cred.login_code_hash || cred.code_revoked) {
    return json({ error: 'Username or login code is incorrect.' }, 401);
  }
  if (cred.locked_until && new Date(cred.locked_until).getTime() > Date.now()) {
    return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
  }

  const digest = await pbkdf2(code, b64ToBytes(cred.login_code_salt), ITERATIONS);
  if (!timingSafeEqual(digest, cred.login_code_hash)) {
    const attempts = (cred.failed_attempts ?? 0) + 1;
    const lockedUntil =
      attempts >= MAX_FAILURES ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null;
    await admin
      .from('username_credentials')
      .update({
        failed_attempts: lockedUntil ? 0 : attempts,
        locked_until: lockedUntil,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', cred.user_id);
    return json({ error: 'Username or login code is incorrect.' }, 401);
  }

  await admin
    .from('username_credentials')
    .update({ failed_attempts: 0, locked_until: null })
    .eq('user_id', cred.user_id);

  // Mint a session: resolve the account email, then generate a magic link and
  // return its token_hash for the client to exchange via supabase.auth.verifyOtp.
  const { data: userData, error: userError } = await admin.auth.admin.getUserById(cred.user_id);
  if (userError || !userData?.user?.email) {
    return json({ error: 'Account is missing an email address.' }, 409);
  }

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: userData.user.email,
  });
  if (linkError || !link?.properties?.hashed_token) {
    console.error('failed to mint session', linkError?.message);
    return json({ error: 'Could not create a session.' }, 500);
  }

  return json({
    token_hash: link.properties.hashed_token,
    email: userData.user.email,
    user_id: cred.user_id,
  });
});

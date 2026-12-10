import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Check,
  ClipboardCopy,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { Logo, LogoMark } from '@/components/Logo';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Card';
import { useApp } from '@/app/AppContext';
import { AuthError, recoverWithCode, signInWithCode, signInWithPassword, signUp } from '@/lib/auth';
import { cn } from '@/lib/utils';

type Mode = 'password' | 'code';
type View = 'login' | 'register';

const HIGHLIGHTS = [
  { icon: BarChart3, text: 'Volume, strength and consistency analytics from every logged set.' },
  {
    icon: ShieldCheck,
    text: 'Passwordless login codes, hashed server-side — never stored in plaintext.',
  },
  { icon: Sparkles, text: 'XP, levels and challenges that reward showing up week after week.' },
];

export default function AuthPage() {
  const { refreshUser, user } = useApp();
  const navigate = useNavigate();
  const [view, setView] = useState<View>('login');
  const [mode, setMode] = useState<Mode>('password');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPw, setShowPw] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [codeModal, setCodeModal] = useState<{ code: string; username: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const [login, setLogin] = useState({ email: '', password: '' });
  const [codeLogin, setCodeLogin] = useState({ username: '', code: '' });
  const [register, setRegister] = useState({
    displayName: '',
    username: '',
    email: '',
    password: '',
    confirm: '',
  });
  const [recovery, setRecovery] = useState({ username: '', code: '', password: '' });

  // An authenticated visitor only lands on the app once the one-time code has
  // been acknowledged (or when they arrived here already signed in).
  useEffect(() => {
    if (user && !codeModal) navigate('/dashboard', { replace: true });
  }, [user, codeModal, navigate]);

  async function finish() {
    await refreshUser();
    navigate('/dashboard', { replace: true });
  }

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signInWithPassword(login.email, login.password);
      await finish();
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCodeLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signInWithCode(codeLogin.username, codeLogin.code);
      await finish();
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    // A space at the start or end is ignored, so it cannot make the boxes differ.
    if (register.password.trim() !== register.confirm.trim()) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const { profile, loginCode } = await signUp({
        email: register.email,
        password: register.password,
        username: register.username,
        displayName: register.displayName,
      });
      setCodeModal({ code: loginCode, username: profile.username });
      await refreshUser();
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Unable to create account.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRecovery(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await recoverWithCode(recovery.username, recovery.code, recovery.password);
      setRecoveryOpen(false);
      await finish();
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Unable to recover account.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-ink-950 lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Marketing panel */}
      <div className="grain relative hidden flex-col justify-between overflow-hidden border-r border-white/[0.05] p-10 lg:flex xl:p-14">
        <div className="absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-lime-400/10 blur-[110px]" />
        <Logo />

        <div className="relative max-w-md">
          <Badge tone="lime" className="mb-4">
            Built for lifters
          </Badge>
          <h1 className="font-display text-[42px] font-bold leading-[1.05] tracking-tight text-white text-balance">
            Train with intent.
            <span className="mt-1 block text-lime-400">Track everything.</span>
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-ink-300">
            A complete training system — live set logging, automatic personal records, real
            analytics and a community that keeps you accountable.
          </p>
          <ul className="mt-8 space-y-4">
            {HIGHLIGHTS.map((h) => (
              <li key={h.text} className="flex items-start gap-3">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-lime-400/20 bg-lime-400/[0.07] text-lime-300">
                  <h.icon className="h-4 w-4" />
                </span>
                <span className="text-[13px] leading-relaxed text-ink-300">{h.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-6 text-[11px] text-ink-500">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-lime-400/70" /> PBKDF2-SHA256
          </span>
          <span className="font-mono uppercase tracking-[0.16em]">
            69 movements · 12 muscle groups
          </span>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex min-h-screen flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-[400px]">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Logo />
          </div>

          <div className="mb-6">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
              {view === 'login' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="mt-1.5 text-sm text-ink-400">
              {view === 'login'
                ? 'Sign in with your email or username and password, or your login code.'
                : 'Your login code is generated once and shown only to you.'}
            </p>
          </div>

          {view === 'login' && (
            <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.07] bg-ink-900/70 p-1">
              {(['password', 'code'] as Mode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    setError(null);
                  }}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors',
                    mode === m ? 'bg-lime-400 text-ink-950' : 'text-ink-300 hover:text-white',
                  )}
                >
                  {m === 'password' ? (
                    <Mail className="h-3.5 w-3.5" />
                  ) : (
                    <KeyRound className="h-3.5 w-3.5" />
                  )}
                  {m === 'password' ? 'Email' : 'Login code'}
                </button>
              ))}
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-lg border border-ember/25 bg-ember/[0.08] px-3 py-2.5 text-xs leading-relaxed text-ember">
              {error}
            </div>
          )}

          {view === 'login' && mode === 'password' && (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <Field label="Email or username" hint="Either one works with your password.">
                <Input
                  type="text"
                  autoComplete="username"
                  value={login.email}
                  onChange={(e) => setLogin({ ...login, email: e.target.value })}
                  placeholder="you@example.com or ironpanda"
                  required
                />
              </Field>
              <Field label="Password">
                <div className="relative">
                  <Input
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={login.password}
                    onChange={(e) => setLogin({ ...login, password: e.target.value })}
                    placeholder="••••••••"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-100"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryOpen(true);
                    setError(null);
                  }}
                  className="text-xs text-ink-400 transition-colors hover:text-lime-300"
                >
                  Forgot password?
                </button>
              </div>
              <Button type="submit" size="lg" className="w-full" loading={busy}>
                Sign in <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          )}

          {view === 'login' && mode === 'code' && (
            <form onSubmit={handleCodeLogin} className="space-y-4">
              <Field label="Username" hint="No email needed — just your handle.">
                <Input
                  value={codeLogin.username}
                  onChange={(e) => setCodeLogin({ ...codeLogin, username: e.target.value })}
                  placeholder="ironpanda"
                  autoComplete="username"
                  required
                />
              </Field>
              <Field label="Login code" hint="8 characters, e.g. K7QF-M9XA">
                <Input
                  value={codeLogin.code}
                  onChange={(e) =>
                    setCodeLogin({ ...codeLogin, code: e.target.value.toUpperCase() })
                  }
                  placeholder="XXXX-XXXX"
                  className="font-mono tracking-[0.2em]"
                  maxLength={9}
                  required
                />
              </Field>
              <Button type="submit" size="lg" className="w-full" loading={busy} icon={Fingerprint}>
                Sign in with code
              </Button>
            </form>
          )}

          {view === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Display name">
                  <Input
                    value={register.displayName}
                    onChange={(e) => setRegister({ ...register, displayName: e.target.value })}
                    placeholder="Alex Rivera"
                    required
                  />
                </Field>
                <Field label="Username">
                  <Input
                    value={register.username}
                    onChange={(e) => setRegister({ ...register, username: e.target.value })}
                    placeholder="alexr"
                    required
                  />
                </Field>
              </div>
              <Field label="Email" hint="Used for password sign-in and account recovery.">
                <Input
                  type="email"
                  autoComplete="email"
                  value={register.email}
                  onChange={(e) => setRegister({ ...register, email: e.target.value })}
                  placeholder="you@example.com"
                  required
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Password" hint="8+ chars, letter & number.">
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={register.password}
                    onChange={(e) => setRegister({ ...register, password: e.target.value })}
                    placeholder="••••••••"
                    required
                  />
                </Field>
                <Field label="Confirm">
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={register.confirm}
                    onChange={(e) => setRegister({ ...register, confirm: e.target.value })}
                    placeholder="••••••••"
                    required
                  />
                </Field>
              </div>
              <div className="flex items-start gap-2 rounded-lg border border-white/[0.06] bg-ink-900/60 px-3 py-2.5 text-[11px] leading-relaxed text-ink-400">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime-400/70" />
                Passwords and login codes are hashed with PBKDF2-SHA256. We show your code once —
                keep it somewhere safe.
              </div>
              <Button type="submit" size="lg" className="w-full" loading={busy}>
                Create account
              </Button>
            </form>
          )}

          <p className="mt-6 text-center text-xs text-ink-400">
            {view === 'login' ? (
              <>
                New to FORGE?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setView('register');
                    setError(null);
                  }}
                  className="font-medium text-lime-300 hover:text-lime-200"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already training?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setView('login');
                    setError(null);
                  }}
                  className="font-medium text-lime-300 hover:text-lime-200"
                >
                  Sign in
                </button>
              </>
            )}
          </p>
        </div>
      </div>

      {/* Generated code modal — shown exactly once */}
      <Modal
        open={Boolean(codeModal)}
        onClose={() => {
          setCodeModal(null);
          navigate('/dashboard', { replace: true });
        }}
        title="Your login code"
        description="Save this now — it will not be shown again."
        footer={
          <Button
            onClick={() => {
              setCodeModal(null);
              navigate('/dashboard', { replace: true });
            }}
          >
            I've saved it — enter FORGE
          </Button>
        }
      >
        {codeModal && (
          <div className="space-y-4">
            <div className="rounded-xl border border-lime-400/25 bg-lime-400/[0.06] p-4 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-lime-300/80">
                @{codeModal.username}
              </p>
              <p className="mt-2 font-mono text-3xl font-semibold tracking-[0.24em] text-white">
                {codeModal.code}
              </p>
              <Button
                size="sm"
                variant="secondary"
                className="mt-3"
                icon={copied ? Check : ClipboardCopy}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(codeModal.code);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  } catch {
                    /* clipboard unavailable — the code is visible on screen */
                  }
                }}
              >
                {copied ? 'Copied' : 'Copy code'}
              </Button>
            </div>
            <div className="space-y-2 text-[11px] leading-relaxed text-ink-400">
              <p>
                Use <strong className="text-ink-200">@{codeModal.username}</strong> and this code to
                sign in without an email. Only a hash of the code is stored.
              </p>
              <p>
                You can regenerate or revoke the code any time in Settings → Sign-in, using your
                password.
              </p>
            </div>
          </div>
        )}
      </Modal>

      {/* Recovery modal */}
      <Modal
        open={recoveryOpen}
        onClose={() => setRecoveryOpen(false)}
        title="Recover your account"
        description="Verify with your username and login code to set a new password."
        footer={
          <>
            <Button variant="ghost" onClick={() => setRecoveryOpen(false)}>
              Cancel
            </Button>
            <Button form="recovery-form" type="submit" loading={busy}>
              Reset password
            </Button>
          </>
        }
      >
        <form id="recovery-form" onSubmit={handleRecovery} className="space-y-3">
          <Field label="Username">
            <Input
              value={recovery.username}
              onChange={(e) => setRecovery({ ...recovery, username: e.target.value })}
              placeholder="ironpanda"
              required
            />
          </Field>
          <Field label="Login code">
            <Input
              value={recovery.code}
              onChange={(e) => setRecovery({ ...recovery, code: e.target.value.toUpperCase() })}
              placeholder="XXXX-XXXX"
              className="font-mono tracking-[0.2em]"
              required
            />
          </Field>
          <Field label="New password">
            <Input
              type="password"
              value={recovery.password}
              onChange={(e) => setRecovery({ ...recovery, password: e.target.value })}
              required
            />
          </Field>
          <p className="text-[11px] leading-relaxed text-ink-500">
            Lost your login code too? Password reset by verified email requires the hosted Supabase
            email provider — see Settings once signed in.
          </p>
          {error && <p className="text-xs text-ember">{error}</p>}
        </form>
      </Modal>

      {busy && (
        <div className="pointer-events-none fixed inset-x-0 top-0 flex justify-center p-3">
          <span className="flex items-center gap-2 rounded-full border border-white/10 bg-ink-800/90 px-3 py-1.5 text-[11px] text-ink-300">
            <Loader2 className="h-3 w-3 animate-spin" /> Securing session…
          </span>
        </div>
      )}
    </div>
  );
}

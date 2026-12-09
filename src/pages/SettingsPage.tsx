import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Ban,
  Bell,
  Check,
  Download,
  KeyRound,
  Laptop,
  LogOut,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserRound,
} from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button, IconButton } from '@/components/ui/Button';
import { Badge, Card, Progress, SectionHeader, Tabs } from '@/components/ui/Card';
import { Field, Input, SegmentedControl, Select, Switch, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { CloudCard } from '@/components/settings/CloudCard';
import {
  BodyweightCard,
  CuesDigestCard,
  EquipmentCard,
  LocaleCard,
  PainFlagsCard,
  TransferCard,
  purgePhotosForAccount,
} from '@/components/settings/PreferencesCards';
import {
  AuthError,
  changeEmail,
  changePassword,
  changeUsername,
  credentialFor,
  isCurrentSession,
  regenerateLoginCode,
  revokeLoginCode,
  revokeOtherSessions,
  revokeSession,
  sessionsFor,
  signOut,
} from '@/lib/auth';
import { verifySecret } from '@/lib/crypto';
import { accountDeletion, settingsFor, updateProfile, updateSettings } from '@/lib/data/settings';
import { blockedUsers } from '@/lib/data/community';
import { db } from '@/lib/store';
import { downloadJson, levelProgress, prettyDate, timeAgo } from '@/lib/utils';
import type { Session, WeightUnit } from '@/lib/types';

type Tab =
  | 'account'
  | 'signin'
  | 'workouts'
  | 'appearance'
  | 'privacy'
  | 'notifications'
  | 'sessions'
  | 'danger';

const TABS: { value: Tab; label: string; icon: typeof UserRound }[] = [
  { value: 'account', label: 'Account', icon: UserRound },
  { value: 'signin', label: 'Sign-in & security', icon: KeyRound },
  { value: 'workouts', label: 'Workout preferences', icon: SlidersHorizontal },
  { value: 'appearance', label: 'Appearance', icon: Palette },
  { value: 'privacy', label: 'Privacy', icon: ShieldCheck },
  { value: 'notifications', label: 'Notifications', icon: Bell },
  { value: 'sessions', label: 'Sessions', icon: Laptop },
  { value: 'danger', label: 'Danger zone', icon: AlertTriangle },
];

export default function SettingsPage() {
  const { user, settings, toast, signOut: endSession } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'account';
  const setTab = (t: string) => setParams({ tab: t });

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [weeklyGoal, setWeeklyGoal] = useState(String(user?.weeklyGoal ?? 4));
  const [emailForm, setEmailForm] = useState({ email: user?.email ?? '', password: '' });
  const [usernameForm, setUsernameForm] = useState({
    username: user?.username ?? '',
    password: '',
  });
  const [passwordForm, setPasswordForm] = useState({ current: '', next: '', confirm: '' });
  const [codeModal, setCodeModal] = useState<'regenerate' | 'revoke' | null>(null);
  const [codePassword, setCodePassword] = useState('');
  const [newCode, setNewCode] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [sessionRows, setSessionRows] = useState<{ session: Session; current: boolean }[]>([]);

  const cred = user ? credentialFor(user.id) : undefined;
  const blocked = user ? blockedUsers(user.id) : [];

  useEffect(() => {
    if (settings.theme) document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    Promise.all(
      sessionsFor(user.id).map(async (session) => ({
        session,
        current: await isCurrentSession(session),
      })),
    ).then((rows) => {
      if (alive) setSessionRows(rows);
    });
    return () => {
      alive = false;
    };
  }, [user, tab]);

  const progress = useMemo(() => levelProgress(user?.xp ?? 0), [user?.xp]);
  if (!user) return null;

  async function run(fn: () => Promise<void>, success: string) {
    setBusy(true);
    try {
      await fn();
      toast(success);
    } catch (err) {
      toast(
        err instanceof AuthError || err instanceof Error ? err.message : 'Something went wrong',
        'error',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5 animate-fade-up">
      <div>
        <p className="eyebrow">Preferences</p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">Settings</h1>
        <p className="mt-1 text-sm text-ink-400">
          Account, security, training defaults and privacy.
        </p>
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={TABS.map((t) => ({ value: t.value, label: t.label, icon: t.icon }))}
      />

      {tab === 'account' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4 sm:p-5">
            <SectionHeader title="Profile" subtitle="Visible to other members" />
            <div className="space-y-3">
              <Field label="Display name">
                <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
              </Field>
              <Field label="Bio">
                <Textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={160}
                  placeholder="What are you training for?"
                />
              </Field>
              <Field label="Weekly session goal" hint="Used for dashboard targets and consistency.">
                <Input
                  type="number"
                  min={1}
                  max={14}
                  value={weeklyGoal}
                  onChange={(e) => setWeeklyGoal(e.target.value)}
                />
              </Field>
              <Button
                onClick={() => {
                  const goal = Math.max(1, Math.min(14, Number(weeklyGoal) || 4));
                  updateProfile(user.id, {
                    displayName: displayName.trim() || user.displayName,
                    bio,
                  });
                  updateProfile(user.id, { weeklyGoal: goal });
                  toast('Profile saved');
                }}
              >
                Save changes
              </Button>
            </div>
          </Card>

          <div className="space-y-4">
            <Card className="p-4 sm:p-5">
              <SectionHeader title="Email address" subtitle={user.email} />
              <div className="space-y-3">
                <Field label="New email">
                  <Input
                    type="email"
                    value={emailForm.email}
                    onChange={(e) => setEmailForm({ ...emailForm, email: e.target.value })}
                  />
                </Field>
                <Field label="Confirm with password">
                  <Input
                    type="password"
                    value={emailForm.password}
                    onChange={(e) => setEmailForm({ ...emailForm, password: e.target.value })}
                    placeholder="••••••••"
                  />
                </Field>
                <Button
                  variant="secondary"
                  loading={busy}
                  onClick={() =>
                    run(async () => {
                      await changeEmail(user.id, emailForm.email, emailForm.password);
                      setEmailForm({ ...emailForm, password: '' });
                    }, 'Email updated')
                  }
                >
                  Update email
                </Button>
              </div>
            </Card>

            <Card className="p-4 sm:p-5">
              <SectionHeader
                title="Level & XP"
                subtitle={`${user.xp.toLocaleString()} XP lifetime`}
              />
              <div className="mb-1 flex justify-between text-[11px] text-ink-400">
                <span>Level {progress.level}</span>
                <span className="font-mono">
                  {progress.into}/{progress.need}
                </span>
              </div>
              <Progress value={progress.pct} />
              <p className="mt-2 text-[11px] text-ink-500">
                XP is awarded server-side for completed sessions, records, goals and challenges.
              </p>
            </Card>

            <CloudCard />
          </div>
        </div>
      )}

      {tab === 'signin' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4 sm:p-5">
            <SectionHeader title="Username" subtitle={`Current: @${user.username}`} />
            <div className="space-y-3">
              <Field label="New username">
                <Input
                  value={usernameForm.username}
                  onChange={(e) => setUsernameForm({ ...usernameForm, username: e.target.value })}
                />
              </Field>
              <Field label="Password">
                <Input
                  type="password"
                  value={usernameForm.password}
                  onChange={(e) => setUsernameForm({ ...usernameForm, password: e.target.value })}
                />
              </Field>
              <Button
                variant="secondary"
                loading={busy}
                onClick={() =>
                  run(async () => {
                    await changeUsername(user.id, usernameForm.username, usernameForm.password);
                    setUsernameForm({ ...usernameForm, password: '' });
                  }, 'Username updated')
                }
              >
                Update username
              </Button>
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <SectionHeader title="Password" subtitle="Minimum 8 characters with a number" />
            <div className="space-y-3">
              <Field label="Current password">
                <Input
                  type="password"
                  value={passwordForm.current}
                  onChange={(e) => setPasswordForm({ ...passwordForm, current: e.target.value })}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="New password">
                  <Input
                    type="password"
                    value={passwordForm.next}
                    onChange={(e) => setPasswordForm({ ...passwordForm, next: e.target.value })}
                  />
                </Field>
                <Field label="Confirm">
                  <Input
                    type="password"
                    value={passwordForm.confirm}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirm: e.target.value })}
                  />
                </Field>
              </div>
              <Button
                loading={busy}
                onClick={() => {
                  if (passwordForm.next !== passwordForm.confirm) {
                    toast('New passwords do not match.', 'error');
                    return;
                  }
                  run(async () => {
                    await changePassword(user.id, passwordForm.current, passwordForm.next);
                    setPasswordForm({ current: '', next: '', confirm: '' });
                  }, 'Password changed');
                }}
              >
                Change password
              </Button>
            </div>
          </Card>

          <Card className="p-4 sm:p-5 lg:col-span-2">
            <SectionHeader
              title="Login code"
              subtitle="Sign in with your username and an 8-character code"
              action={
                <Badge tone={cred?.code && !cred.codeRevoked ? 'lime' : 'ember'}>
                  {cred?.code && !cred.codeRevoked ? 'Active' : 'Revoked'}
                </Badge>
              }
            />
            <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
              <div>
                <p className="font-mono text-2xl tracking-[0.2em] text-white">
                  {cred?.code && !cred.codeRevoked ? cred.codePreview : '— — — —'}
                </p>
                <p className="mt-1 text-[11px] text-ink-400">
                  Only a PBKDF2 hash of your code is stored.
                  {cred?.codeCreatedAt && ` Created ${timeAgo(cred.codeCreatedAt)}.`}
                </p>
                <p className="mt-1 text-[11px] text-ink-500">
                  The full code is shown once at creation or regeneration. We cannot recover it.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  icon={RefreshCw}
                  onClick={() => {
                    setCodePassword('');
                    setCodeModal('regenerate');
                  }}
                >
                  Regenerate code
                </Button>
                <Button
                  variant="danger"
                  icon={Ban}
                  disabled={!cred?.code || cred.codeRevoked}
                  onClick={() => {
                    setCodePassword('');
                    setCodeModal('revoke');
                  }}
                >
                  Revoke code
                </Button>
              </div>
            </div>
            <div className="mt-4 rounded-lg border border-white/[0.06] bg-ink-900/50 p-3 text-[11px] leading-relaxed text-ink-400">
              Failed attempts are rate limited. After 5 wrong codes the account locks for 15 minutes
              — email and password sign-in continue to work.
            </div>
          </Card>
        </div>
      )}

      {tab === 'workouts' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <LocaleCard userId={user.id} settings={settings} onToast={toast} />
          <EquipmentCard userId={user.id} onToast={toast} />
          <BodyweightCard userId={user.id} unit={settings.unit} />
          <PainFlagsCard userId={user.id} onToast={toast} />
          <Card className="p-4 sm:p-5">
            <SectionHeader title="Units & logging" subtitle="Applies across the entire app" />
            <div className="space-y-4">
              <div>
                <p className="label">Weight unit</p>
                <SegmentedControl<WeightUnit>
                  value={settings.unit}
                  onChange={(v) => {
                    updateSettings(user.id, { unit: v });
                    toast(`Weights now display in ${v.toUpperCase()}`);
                  }}
                  options={[
                    { value: 'kg', label: 'Kilograms (kg)' },
                    { value: 'lb', label: 'Pounds (lb)' },
                  ]}
                />
                <p className="mt-1.5 text-[11px] text-ink-500">
                  All historical data is stored in kilograms and converted for display.
                </p>
              </div>
              <Field label="Default rest timer (seconds)">
                <Input
                  type="number"
                  min={15}
                  step={15}
                  value={settings.defaultRestSec}
                  onChange={(e) =>
                    updateSettings(user.id, {
                      defaultRestSec: Math.max(15, Number(e.target.value) || 90),
                    })
                  }
                />
              </Field>
              <div className="divide-y divide-white/[0.05]">
                <Switch
                  label="Start rest timer automatically"
                  description="Begins counting when you complete a set."
                  checked={settings.autoRestTimer}
                  onChange={(v) => updateSettings(user.id, { autoRestTimer: v })}
                />
                <Switch
                  label="Show RPE field"
                  description="Log rate of perceived exertion per set."
                  checked={settings.rpeEnabled}
                  onChange={(v) => updateSettings(user.id, { rpeEnabled: v })}
                />
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <SectionHeader title="Training defaults" subtitle="Used when starting new sessions" />
            <div className="space-y-3 text-[11px] leading-relaxed text-ink-400">
              <p>
                Each routine stores its own rest time per exercise, which always overrides the
                default.
              </p>
              <p>Weekly goal is {user.weeklyGoal} sessions — adjust it under Account settings.</p>
              <div className="rounded-lg border border-white/[0.06] bg-ink-900/50 p-3">
                <p className="text-ink-300">Autosave</p>
                <p className="mt-1">
                  Every set, note and exercise change is written immediately. If you refresh
                  mid-session, the workout is restored exactly as you left it.
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {tab === 'appearance' && (
        <Card className="p-4 sm:p-5">
          <SectionHeader title="Theme" subtitle="FORGE is dark-first by design" />
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                value: 'dark' as const,
                name: 'Charcoal',
                description: 'Near-black with warm charcoal surfaces.',
                swatch: 'linear-gradient(135deg, #08090a, #20262c)',
              },
              {
                value: 'midnight' as const,
                name: 'Midnight',
                description: 'Cooler blue-black for late sessions.',
                swatch: 'linear-gradient(135deg, #05060b, #141b28)',
              },
            ].map((theme) => (
              <button
                key={theme.value}
                type="button"
                onClick={() => {
                  updateSettings(user.id, { theme: theme.value });
                  document.documentElement.dataset.theme = theme.value;
                  toast(`Theme set to ${theme.name}`);
                }}
                className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                  settings.theme === theme.value
                    ? 'border-lime-400/40 bg-lime-400/[0.05]'
                    : 'border-white/[0.07] hover:border-white/[0.15]'
                }`}
              >
                <span
                  className="h-12 w-12 shrink-0 rounded-lg border border-white/10"
                  style={{ background: theme.swatch }}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-sm font-medium text-white">
                    {theme.value === 'midnight' ? (
                      <Moon className="h-3.5 w-3.5" />
                    ) : (
                      <Palette className="h-3.5 w-3.5" />
                    )}
                    {theme.name}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-ink-400">{theme.description}</span>
                </span>
                {settings.theme === theme.value && <Check className="h-4 w-4 text-lime-300" />}
              </button>
            ))}
          </div>
        </Card>
      )}

      {tab === 'privacy' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4 sm:p-5">
            <SectionHeader title="Visibility" subtitle="Controls what other members can see" />
            <div className="space-y-3">
              <Field label="Profile visibility">
                <Select
                  value={user.privacy.profile}
                  onChange={(e) =>
                    updateProfile(user.id, {
                      privacy: {
                        ...user.privacy,
                        profile: e.target.value as typeof user.privacy.profile,
                      },
                    })
                  }
                >
                  <option value="public">Public — anyone can view</option>
                  <option value="friends">Friends only</option>
                  <option value="private">Private — nobody</option>
                </Select>
              </Field>
              <Field label="Activity visibility">
                <Select
                  value={user.privacy.activity}
                  onChange={(e) =>
                    updateProfile(user.id, {
                      privacy: {
                        ...user.privacy,
                        activity: e.target.value as typeof user.privacy.activity,
                      },
                    })
                  }
                >
                  <option value="public">Public</option>
                  <option value="friends">Friends only</option>
                  <option value="private">Private</option>
                </Select>
              </Field>
              <Field label="Default post visibility">
                <Select
                  value={settings.privacy.defaultPostVisibility}
                  onChange={(e) =>
                    updateSettings(user.id, {
                      privacy: {
                        ...settings.privacy,
                        defaultPostVisibility: e.target.value as 'public' | 'friends' | 'private',
                      },
                    })
                  }
                >
                  <option value="public">Public</option>
                  <option value="friends">Friends only</option>
                  <option value="private">Private</option>
                </Select>
              </Field>
              <div className="divide-y divide-white/[0.05]">
                <Switch
                  label="Show my workouts to friends"
                  description="When off, friends cannot see your sessions or share your posts."
                  checked={user.privacy.showWorkouts}
                  onChange={(v) =>
                    updateProfile(user.id, { privacy: { ...user.privacy, showWorkouts: v } })
                  }
                />
                <Switch
                  label="Share completed workouts automatically"
                  description="Creates a feed post each time you finish a session."
                  checked={settings.privacy.shareWorkoutsByDefault}
                  onChange={(v) =>
                    updateSettings(user.id, {
                      privacy: { ...settings.privacy, shareWorkoutsByDefault: v },
                    })
                  }
                />
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <SectionHeader title="Blocked members" subtitle={`${blocked.length} blocked`} />
            {blocked.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-500">
                You haven't blocked anyone. Blocking hides their posts and prevents new requests.
              </p>
            ) : (
              <div className="space-y-1.5">
                {blocked.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between rounded-lg border border-white/[0.06] px-2.5 py-2"
                  >
                    <span className="text-xs text-ink-200">@{b.username}</span>
                    <Badge tone="ember">Blocked</Badge>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-3 text-[11px] leading-relaxed text-ink-500">
              Manage blocks from the Community → Friends tab.
            </p>
          </Card>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="grid max-w-4xl gap-4 lg:grid-cols-2">
          <CuesDigestCard userId={user.id} settings={settings} onToast={toast} />
          <Card className="p-4 sm:p-5">
            <SectionHeader
              title="Notifications"
              subtitle="Choose what reaches your notification centre"
            />
            <div className="divide-y divide-white/[0.05]">
              {[
                {
                  key: 'workoutReminders' as const,
                  label: 'Session summaries',
                  description: 'Volume, sets and XP after each workout.',
                },
                {
                  key: 'prAlerts' as const,
                  label: 'Personal records',
                  description: 'When you beat a previous best.',
                },
                {
                  key: 'friendActivity' as const,
                  label: 'Friend activity',
                  description: 'Friend requests and account updates.',
                },
                {
                  key: 'likesAndComments' as const,
                  label: 'Likes and comments',
                  description: 'Engagement on your shared sessions.',
                },
              ].map((row) => (
                <Switch
                  key={row.key}
                  label={row.label}
                  description={row.description}
                  checked={settings.notifications[row.key]}
                  onChange={(v) =>
                    updateSettings(user.id, {
                      notifications: { ...settings.notifications, [row.key]: v },
                    })
                  }
                />
              ))}
            </div>
            <p className="mt-2 text-[11px] text-ink-500">
              Disabling a category stops new notifications of that type. Existing ones stay until
              read.
            </p>
          </Card>
        </div>
      )}

      {tab === 'sessions' && (
        <Card className="p-4 sm:p-5">
          <SectionHeader
            title="Active sessions"
            subtitle="Signed-in devices for your account"
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  revokeOtherSessions(user.id);
                  toast('Other sessions signed out', 'info');
                  setSessionRows((rows) => rows.filter((r) => r.current));
                }}
              >
                Sign out others
              </Button>
            }
          />
          <div className="space-y-2">
            {sessionRows.map(({ session, current }) => (
              <div
                key={session.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.06] bg-ink-900/50 px-3 py-2.5"
              >
                <Laptop className="h-4 w-4 shrink-0 text-ink-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-white">
                    {session.device}
                    {current && (
                      <Badge tone="lime" className="ml-2">
                        This device
                      </Badge>
                    )}
                  </p>
                  <p className="text-[10px] text-ink-500">
                    Started {prettyDate(session.createdAt, { month: 'short', day: 'numeric' })} ·
                    last seen {timeAgo(session.lastSeenAt)} · expires{' '}
                    {prettyDate(session.expiresAt, { month: 'short', day: 'numeric' })}
                  </p>
                </div>
                {!current && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      revokeSession(session.id);
                      setSessionRows((rows) => rows.filter((r) => r.session.id !== session.id));
                      toast('Session revoked', 'info');
                    }}
                  >
                    Revoke
                  </Button>
                )}
              </div>
            ))}
            {sessionRows.length === 0 && (
              <p className="py-4 text-center text-xs text-ink-500">No active sessions found.</p>
            )}
          </div>
          <p className="mt-3 text-[11px] text-ink-500">
            Sessions expire automatically after 30 days. Signing out removes the session token
            immediately.
          </p>
        </Card>
      )}

      {tab === 'danger' && (
        <div className="max-w-3xl space-y-4">
          <TransferCard userId={user.id} onToast={toast} />

          <Card className="p-4 sm:p-5">
            <SectionHeader
              title="Export your data"
              subtitle="Download a JSON copy of every record"
            />
            <Button
              variant="secondary"
              icon={Download}
              onClick={() => {
                downloadJson(`forge-export-${user.username}.json`, db());
                toast('Export downloaded');
              }}
            >
              Download export
            </Button>
          </Card>

          <Card className="p-4 sm:p-5">
            <SectionHeader title="Sign out" subtitle="Ends this session on this device" />
            <Button
              variant="secondary"
              icon={LogOut}
              onClick={() => {
                endSession();
                navigate('/login', { replace: true });
              }}
            >
              Sign out
            </Button>
          </Card>

          <Card className="border-ember/25 p-4 sm:p-5">
            <SectionHeader
              title="Delete account"
              subtitle="Permanently removes your profile, workouts, posts and credentials"
            />
            <p className="mb-3 text-[11px] leading-relaxed text-ink-400">
              This cannot be undone. Workout history, personal records, XP, achievements and
              community content will be deleted.
            </p>
            <Button
              variant="danger"
              icon={Trash2}
              onClick={() => {
                setDeletePassword('');
                setDeleteOpen(true);
              }}
            >
              Delete my account
            </Button>
          </Card>
        </div>
      )}

      {/* Regenerate / revoke code */}
      <Modal
        open={Boolean(codeModal)}
        onClose={() => {
          setCodeModal(null);
          setNewCode(null);
        }}
        title={codeModal === 'revoke' ? 'Revoke login code' : 'Regenerate login code'}
        description="Confirm with your account password."
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setCodeModal(null);
                setNewCode(null);
              }}
            >
              Close
            </Button>
            <Button
              variant={codeModal === 'revoke' ? 'danger' : 'primary'}
              loading={busy}
              onClick={() =>
                run(
                  async () => {
                    if (codeModal === 'regenerate') {
                      const code = await regenerateLoginCode(user.id, codePassword);
                      setNewCode(code);
                    } else {
                      await revokeLoginCode(user.id, codePassword);
                      setCodeModal(null);
                    }
                    setCodePassword('');
                  },
                  codeModal === 'revoke' ? 'Login code revoked' : 'New code generated',
                )
              }
            >
              {codeModal === 'revoke' ? 'Revoke code' : 'Generate new code'}
            </Button>
          </>
        }
      >
        {newCode ? (
          <div className="rounded-xl border border-lime-400/25 bg-lime-400/[0.06] p-4 text-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-lime-300/80">
              New login code
            </p>
            <p className="mt-2 font-mono text-2xl font-semibold tracking-[0.22em] text-white">
              {newCode}
            </p>
            <p className="mt-2 text-[11px] text-ink-400">Shown once. Store it somewhere safe.</p>
          </div>
        ) : (
          <Field label="Password">
            <Input
              type="password"
              value={codePassword}
              onChange={(e) => setCodePassword(e.target.value)}
              autoFocus
            />
          </Field>
        )}
      </Modal>

      {/* Delete account */}
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete your account?"
        description="This is permanent and cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={() =>
                run(async () => {
                  if (!cred) throw new AuthError('Account not found.');
                  const ok = await verifySecret(deletePassword, cred.password);
                  if (!ok) throw new AuthError('Password is incorrect.');
                  accountDeletion(user.id, true);
                  await purgePhotosForAccount(user.id);
                  endSession();
                  navigate('/login', { replace: true });
                  toast('Account deleted', 'info');
                }, 'Account deleted')
              }
            >
              Permanently delete
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex gap-2 rounded-lg border border-ember/25 bg-ember/[0.07] p-3 text-[11px] leading-relaxed text-ember">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            All workouts, records, goals, achievements, posts and credentials will be removed
            immediately.
          </div>
          <Field label="Confirm with password">
            <Input
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="••••••••"
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

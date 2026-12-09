import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Dumbbell,
  Eye,
  Flame,
  Lock,
  Pencil,
  Settings,
  Target,
  Trophy,
  Users,
  Weight,
  Zap,
} from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button } from '@/components/ui/Button';
import { Avatar, Badge, Card, EmptyState, Progress, StatCard } from '@/components/ui/Card';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { updateProfile } from '@/lib/data/settings';
import { postsBy } from '@/lib/data/community';
import { achievementsWithState } from '@/lib/data/gamification';
import { totalVolume, workoutVolume, distinctExercises } from '@/lib/data/analytics';
import { historyFor, allPRs } from '@/lib/data/workouts';
import { filterBy } from '@/lib/store';
import { routinesFor } from '@/lib/data/routines';
import { ACCENTS, cn, formatVolume, levelProgress, prettyDate, timeAgo } from '@/lib/utils';
import { PhotosCard } from '@/components/photos/PhotosCard';

export default function ProfilePage() {
  const { user, settings, toast } = useApp();
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState({ displayName: '', bio: '', accent: '' });
  if (!user) return null;

  const posts = postsBy(user.id, user.id);
  const achievements = achievementsWithState(user.id);
  const unlocked = achievements.filter((a) => a.unlockedAt);
  const history = historyFor(user.id);
  const prs = allPRs(user.id).filter((p) => p.type === 'weight');
  const routines = routinesFor(user.id);
  const progress = levelProgress(user.xp);

  return (
    <div className="space-y-5 animate-fade-up">
      <Card className="relative overflow-hidden">
        <div
          className="h-24 w-full"
          style={{
            background: `linear-gradient(120deg, ${user.accent}22, transparent 60%), radial-gradient(circle at 85% 20%, ${user.accent}18, transparent 50%)`,
          }}
        />
        <div className="px-5 pb-5">
          <div className="-mt-8 flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-end gap-3">
              <Avatar
                name={user.displayName}
                accent={user.accent}
                size={72}
                className="border-4 border-ink-850"
              />
              <div className="pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-xl font-bold tracking-tight text-white">
                    {user.displayName}
                  </h1>
                  <Badge tone="lime">Level {progress.level}</Badge>
                </div>
                <p className="text-xs text-ink-400">
                  @{user.username} · joined{' '}
                  {prettyDate(user.createdAt, { month: 'long', year: 'numeric' })}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={Pencil}
                onClick={() => {
                  setForm({ displayName: user.displayName, bio: user.bio, accent: user.accent });
                  setEditOpen(true);
                }}
              >
                Edit profile
              </Button>
              <Link to="/settings">
                <Button size="sm" variant="ghost" icon={Settings}>
                  Settings
                </Button>
              </Link>
            </div>
          </div>

          {user.bio ? (
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-200">{user.bio}</p>
          ) : (
            <p className="mt-3 text-sm text-ink-500">
              No bio yet — add one so training partners know what you're working toward.
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px] text-ink-400">
            <span className="flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              {user.privacy.profile === 'public'
                ? 'Public profile'
                : user.privacy.profile === 'friends'
                  ? 'Friends-only profile'
                  : 'Private profile'}
            </span>
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" /> Activity: {user.privacy.activity}
            </span>
            <span className="flex items-center gap-1.5">
              <Weight className="h-3.5 w-3.5" /> Units: {settings.unit.toUpperCase()}
            </span>
            {!user.privacy.showWorkouts && (
              <span className="flex items-center gap-1.5 text-ember">
                <Lock className="h-3.5 w-3.5" /> Workouts hidden
              </span>
            )}
          </div>

          <div className="mt-4">
            <div className="mb-1 flex justify-between text-[10px] text-ink-500">
              <span>Level {progress.level}</span>
              <span className="font-mono">
                {progress.into} / {progress.need} XP to level {progress.level + 1}
              </span>
            </div>
            <Progress value={progress.pct} height="h-2" />
          </div>
        </div>
      </Card>

      <PhotosCard userId={user.id} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Sessions" value={user.totalWorkouts} icon={Dumbbell} tone="accent" />
        <StatCard
          label="Lifetime volume"
          value={formatVolume(totalVolume(user.id), settings.unit)}
          icon={Weight}
        />
        <StatCard
          label="Best streak"
          value={`${user.bestStreak}d`}
          icon={Flame}
          hint={`Current ${user.streak}d`}
        />
        <StatCard label="Records" value={prs.length} icon={Trophy} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-white">Your posts</h2>
              <Link to="/community" className="text-[11px] text-lime-300 hover:text-lime-200">
                Open community
              </Link>
            </div>
            {posts.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No posts yet"
                description="Completed workouts publish automatically when sharing is on."
                action={
                  <Link to="/community">
                    <Button size="sm" variant="secondary">
                      Share something
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="space-y-2">
                {posts.slice(0, 5).map((p) => (
                  <div
                    key={p.id}
                    className="rounded-lg border border-white/[0.06] bg-ink-900/40 p-3"
                  >
                    <div className="flex items-center gap-2">
                      <Badge tone={p.kind === 'workout' ? 'lime' : 'neutral'}>{p.kind}</Badge>
                      <Badge>{p.visibility}</Badge>
                      <span className="ml-auto text-[10px] text-ink-500">
                        {timeAgo(p.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs text-ink-200">{p.body}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-white">Recent sessions</h2>
              <Link to="/history" className="text-[11px] text-lime-300 hover:text-lime-200">
                View all
              </Link>
            </div>
            {history.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-500">No sessions logged yet.</p>
            ) : (
              <ul className="divide-y divide-white/[0.04]">
                {history.slice(0, 5).map((w) => (
                  <li key={w.id} className="flex items-center gap-3 py-2">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/[0.05] text-lime-300">
                      <Dumbbell className="h-3.5 w-3.5" />
                    </span>
                    <Link to={`/history/${w.id}`} className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-white">{w.name}</p>
                      <p className="text-[10px] text-ink-500">
                        {prettyDate(w.endedAt ?? w.startedAt)}
                      </p>
                    </Link>
                    <span className="font-mono text-[11px] text-ink-300">
                      {formatVolume(workoutVolume(w), settings.unit)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-white">Badges</h2>
              <Link to="/achievements" className="text-[11px] text-lime-300">
                {unlocked.length}/{achievements.length}
              </Link>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {unlocked.slice(0, 12).map((a) => (
                <span
                  key={a.key}
                  title={`${a.name} — ${a.description}`}
                  className="grid h-8 w-8 place-items-center rounded-lg border border-lime-400/20 bg-lime-400/[0.07] text-lime-300"
                >
                  <Award className="h-3.5 w-3.5" />
                </span>
              ))}
              {unlocked.length === 0 && (
                <p className="text-xs text-ink-500">
                  Complete a workout to unlock your first badge.
                </p>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="mb-2 font-display text-sm font-semibold text-white">Stats</h2>
            <div className="space-y-2 text-[11px]">
              {[
                { label: 'Total XP', value: user.xp.toLocaleString() },
                { label: 'Exercises trained', value: distinctExercises(user.id) },
                { label: 'Routines', value: routines.length },
                {
                  label: 'Goals active',
                  value: filterBy('goals', (g) => g.userId === user.id && g.status === 'active')
                    .length,
                },
              ].map((row) => (
                <div key={row.label} className="flex justify-between">
                  <span className="text-ink-400">{row.label}</span>
                  <span className="font-mono text-ink-100">{row.value}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="mb-2 flex items-center gap-1.5 font-display text-sm font-semibold text-white">
              <Target className="h-4 w-4 text-lime-300" /> Top lifts
            </h2>
            {prs.slice(0, 4).map((pr) => (
              <div key={pr.id} className="flex items-center justify-between py-1 text-xs">
                <span className="truncate text-ink-300">{pr.exerciseName}</span>
                <span className="ml-2 shrink-0 font-mono text-lime-300">{pr.value} kg</span>
              </div>
            ))}
            {prs.length === 0 && <p className="text-xs text-ink-500">No records yet.</p>}
          </Card>
        </div>
      </div>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit profile"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (form.displayName.trim().length < 2) {
                  toast('Display name must be at least 2 characters.', 'error');
                  return;
                }
                updateProfile(user.id, {
                  displayName: form.displayName.trim(),
                  bio: form.bio.trim(),
                  accent: form.accent,
                });
                toast('Profile updated');
                setEditOpen(false);
              }}
            >
              Save profile
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Display name">
            <Input
              value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
            />
          </Field>
          <Field label="Bio" hint="Max 160 characters.">
            <Textarea
              value={form.bio}
              maxLength={160}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              placeholder="Powerlifting focus. 4 sessions a week. Chasing a 180 kg squat."
            />
          </Field>
          <Field label="Profile accent">
            <div className="flex flex-wrap gap-1.5 pt-1">
              {ACCENTS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setForm({ ...form, accent: c })}
                  className={cn(
                    'h-8 w-8 rounded-lg border-2 transition-transform',
                    form.accent === c ? 'scale-110 border-white' : 'border-transparent',
                  )}
                  style={{ background: c }}
                  aria-label={`Accent ${c}`}
                />
              ))}
            </div>
          </Field>
          <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-ink-900/50 p-3">
            <div className="flex items-center gap-2 text-xs text-ink-300">
              <Zap className="h-4 w-4 text-lime-300" /> {user.xp.toLocaleString()} XP · Level{' '}
              {progress.level}
            </div>
            <span className="text-[10px] text-ink-500">
              {formatVolume(totalVolume(user.id), settings.unit)} lifted
            </span>
          </div>
        </div>
      </Modal>
    </div>
  );
}

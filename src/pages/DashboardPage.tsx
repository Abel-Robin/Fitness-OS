import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarRange,
  ChevronRight,
  Clock,
  Dumbbell,
  Flame,
  Layers,
  Play,
  Plus,
  Sparkles,
  Target,
  Trophy,
  Weight,
  Zap,
} from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button } from '@/components/ui/Button';
import { Badge, Card, EmptyState, Progress, SectionHeader, StatCard } from '@/components/ui/Card';
import { ChartFrame, VolumeAreaChart } from '@/components/charts/Charts';
import { ExercisePicker } from '@/components/ExercisePicker';
import {
  weeklyStats,
  weeklyVolumeSeries,
  workoutVolume,
  workoutDurationSec,
  weeklyFrequencyCount,
} from '@/lib/data/analytics';
import { activeWorkout, allPRs, historyFor, startWorkout } from '@/lib/data/workouts';
import { exerciseById } from '@/lib/data/exercises';
import { todaySchedule } from '@/lib/data/routines';
import {
  achievementsWithState,
  weeklyXp,
  syncChallenges,
  ensureChallenges,
} from '@/lib/data/gamification';
import { CompletionModal } from '@/components/workout/CompletionModal';
import { PlateauWatchlist } from '@/components/dashboard/PlateauWatchlist';
import type { CompletionResult } from '@/lib/data/workouts';
import {
  formatDuration,
  formatVolume,
  formatWeight,
  levelProgress,
  prettyDate,
  timeAgo,
} from '@/lib/utils';

export default function DashboardPage() {
  const { user, settings, toast } = useApp();
  const navigate = useNavigate();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [completion, setCompletion] = useState<CompletionResult | null>(null);
  if (!user) return null;

  const stats = weeklyStats(user.id);
  const series = weeklyVolumeSeries(user.id, 8);
  const active = activeWorkout(user.id);
  const scheduled = todaySchedule(user.id);
  const history = historyFor(user.id);
  const prs = allPRs(user.id).filter((p) => p.type === 'weight');
  const achievements = achievementsWithState(user.id);
  const nextAchievement = achievements
    .filter((a) => !a.complete)
    .sort((a, b) => b.progress / b.threshold - a.progress / a.threshold)[0];
  const progress = levelProgress(user.xp);
  const recentXp = weeklyXp(user.id);

  const streakDays = useMemo(() => {
    const days = new Set(history.map((w) => new Date(w.endedAt ?? w.startedAt).toDateString()));
    let streak = 0;
    const cursor = new Date();
    if (!days.has(cursor.toDateString())) cursor.setDate(cursor.getDate() - 1);
    while (days.has(cursor.toDateString())) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }, [history]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  function handleStartRoutine() {
    if (!scheduled?.routineId) {
      toast('This scheduled session has no routine attached.', 'error');
      return;
    }
    startWorkout(user!.id, {
      routineId: scheduled.routineId,
      scheduleId: scheduled.id,
      name: scheduled.name,
    });
    navigate('/workout');
  }

  function quickStart(exerciseId: string) {
    const ex = exerciseById(exerciseId);
    if (!ex) return;
    startWorkout(user!.id, { exercises: [{ exercise: ex, sets: 3, reps: 10 }] });
    navigate('/workout');
  }

  // Refresh challenge state once per visit (never during render).
  useEffect(() => {
    ensureChallenges(user.id);
    syncChallenges(user.id);
  }, [user.id]);

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow flex items-center gap-2">
            <CalendarRange className="h-3.5 w-3.5" />
            {new Date().toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </p>
          <h1 className="mt-1.5 font-display text-[28px] font-bold leading-tight tracking-tight text-white sm:text-3xl">
            {greeting}, {user.displayName.split(' ')[0]}.
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            {stats.workouts >= user.weeklyGoal
              ? 'Weekly target hit. Everything from here is a bonus.'
              : `${stats.workouts} of ${user.weeklyGoal} sessions logged this week.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" icon={CalendarRange} onClick={() => navigate('/planner')}>
            Planner
          </Button>
          <Button
            icon={Play}
            onClick={() => {
              if (active) navigate('/workout');
              else {
                startWorkout(user.id);
                navigate('/workout');
              }
            }}
          >
            {active ? 'Resume workout' : 'Quick start'}
          </Button>
        </div>
      </div>

      {active && (
        <div className="surface flex flex-col gap-3 border-lime-400/25 bg-lime-400/[0.05] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-lime-400/15 text-lime-300">
              <Dumbbell className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white">Unfinished session — {active.name}</p>
              <p className="text-xs text-ink-300">
                {active.exercises.length} exercises · started {timeAgo(active.startedAt)}
                {active.status === 'paused' && ' · paused'}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => navigate('/workout')}>
              Review
            </Button>
            <Button size="sm" icon={Play} onClick={() => navigate('/workout')}>
              Continue
            </Button>
          </div>
        </div>
      )}

      {/* Metric row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="This week"
          value={stats.workouts}
          unit={`/ ${user.weeklyGoal} sessions`}
          icon={Dumbbell}
          tone="accent"
          hint={
            <Progress
              value={stats.workouts}
              max={user.weeklyGoal}
              className="mt-1.5"
              height="h-1"
            />
          }
        />
        <StatCard
          label="Weekly volume"
          value={formatVolume(stats.volume, settings.unit).replace(` ${settings.unit}`, '')}
          unit={settings.unit}
          icon={Weight}
          hint={
            stats.previous.volume > 0
              ? `${stats.volume >= stats.previous.volume ? '+' : ''}${Math.round(
                  ((stats.volume - stats.previous.volume) / stats.previous.volume) * 100,
                )}% vs last week`
              : 'First week of data'
          }
        />
        <StatCard
          label="Streak"
          value={streakDays}
          unit={streakDays === 1 ? 'day' : 'days'}
          icon={Flame}
          hint={
            streakDays >= 3
              ? 'Momentum is building'
              : streakDays > 0
                ? 'Keep it going tomorrow'
                : 'Train today to start one'
          }
        />
        <StatCard
          label="Weekly XP"
          value={recentXp.toLocaleString()}
          unit="XP"
          icon={Zap}
          hint={`Level ${progress.level} · ${Math.max(0, progress.need - progress.into)} XP to next`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Today's session */}
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="eyebrow">Today's session</span>
                  {scheduled ? <Badge tone="lime">Scheduled</Badge> : <Badge>Not planned</Badge>}
                </div>
                <h2 className="mt-1.5 font-display text-xl font-semibold tracking-tight text-white">
                  {scheduled?.name ?? 'Free training'}
                </h2>
                <p className="mt-1 text-xs text-ink-400">
                  {scheduled
                    ? 'Your plan is ready — hit start to load the exercises.'
                    : 'Pick exercises on the fly or schedule a routine from the planner.'}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                {scheduled && (
                  <Button onClick={handleStartRoutine} icon={Play} disabled={Boolean(active)}>
                    {active ? 'Session in progress' : 'Start session'}
                  </Button>
                )}
                {!scheduled && (
                  <>
                    <Button variant="secondary" icon={Plus} onClick={() => setPickerOpen(true)}>
                      Choose exercise
                    </Button>
                    <Button onClick={() => navigate('/planner')} icon={CalendarRange}>
                      Plan week
                    </Button>
                  </>
                )}
              </div>
            </div>
            {scheduled && (
              <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-white/[0.06] bg-ink-900/40 px-5 py-3 text-[11px] text-ink-400">
                <span className="flex items-center gap-1.5">
                  <CalendarRange className="h-3.5 w-3.5" /> {prettyDate(scheduled.date)}
                </span>
                <span className="flex items-center gap-1.5">
                  <Dumbbell className="h-3.5 w-3.5" />{' '}
                  {scheduled.routineId ? 'Routine loaded' : 'Ad-hoc'}
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> Rest default {settings.defaultRestSec}s
                </span>
              </div>
            )}
          </Card>

          <ChartFrame
            title="Training volume"
            subtitle="Last 8 weeks of completed work"
            height={220}
            action={<Badge tone="lime">Live</Badge>}
          >
            <VolumeAreaChart data={series} unit={settings.unit} />
          </ChartFrame>

          {/* Recent workouts */}
          <Card>
            <div className="border-b border-white/[0.06] px-4 py-3">
              <SectionHeader
                title="Recent sessions"
                subtitle={`${user.totalWorkouts} lifetime sessions`}
                className="mb-0"
              />
            </div>
            {history.length === 0 ? (
              <div className="p-3">
                <EmptyState
                  icon={Dumbbell}
                  title="No sessions yet"
                  description="Log your first workout to unlock analytics, PRs and XP."
                  action={
                    <Button
                      size="sm"
                      onClick={() => {
                        startWorkout(user.id);
                        navigate('/workout');
                      }}
                    >
                      Start training
                    </Button>
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.04]">
                {history.slice(0, 4).map((w) => (
                  <li key={w.id}>
                    <Link
                      to={`/history/${w.id}`}
                      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/[0.03]"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/[0.05] text-lime-300">
                        <Dumbbell className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white">{w.name}</p>
                        <p className="text-[11px] text-ink-400">
                          {prettyDate(w.endedAt ?? w.startedAt)} · {w.exercises.length} exercises ·{' '}
                          {formatDuration(workoutDurationSec(w))}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-mono text-xs font-semibold text-ink-100">
                          {formatVolume(workoutVolume(w), settings.unit)}
                        </p>
                        <p className="text-[10px] text-ink-500">volume</p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-ink-500" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {history.length > 0 && (
              <Link
                to="/history"
                className="flex items-center justify-center gap-1.5 border-t border-white/[0.06] py-2.5 text-[11px] font-medium text-ink-400 transition-colors hover:text-lime-300"
              >
                View all sessions <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </Card>
        </div>

        {/* Right column */}
        <div className="space-y-4">
          <PlateauWatchlist userId={user.id} />

          <Card className="p-5">
            <div className="flex items-center justify-between">
              <span className="eyebrow">Level {progress.level}</span>
              <span className="font-mono text-[11px] text-ink-400">
                {progress.into}/{progress.need} XP
              </span>
            </div>
            <p className="mt-2 font-display text-3xl font-bold tracking-tight text-white">
              {(user.xp ?? 0).toLocaleString()}
              <span className="ml-1 text-xs font-medium uppercase tracking-[0.14em] text-ink-400">
                xp
              </span>
            </p>
            <Progress value={progress.pct} className="mt-3" />
            <div className="mt-3 flex items-center justify-between text-[11px] text-ink-400">
              <span>
                {progress.need - progress.into} XP to level {progress.level + 1}
              </span>
              <Link to="/achievements" className="text-lime-300 hover:text-lime-200">
                View all
              </Link>
            </div>
          </Card>

          <Card className="p-4">
            <SectionHeader
              title="Personal records"
              subtitle="Latest benchmarks"
              icon={Trophy}
              className="mb-2"
              action={
                <Link to="/records" className="text-[11px] text-lime-300 hover:text-lime-200">
                  All
                </Link>
              }
            />
            {prs.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-500">
                Finish a session with weighted sets to set your first PR.
              </p>
            ) : (
              <ul className="space-y-1">
                {prs.slice(0, 4).map((pr) => (
                  <li
                    key={pr.id}
                    className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-white/[0.03]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-ink-100">{pr.exerciseName}</p>
                      <p className="text-[10px] text-ink-500">{timeAgo(pr.achievedAt)}</p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-lime-300">
                      {formatWeight(pr.value, settings.unit)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {nextAchievement && (
            <Card className="p-4">
              <div className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-violet/10 text-violet">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-400">
                    Next achievement
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-white">{nextAchievement.name}</p>
                  <p className="text-[11px] text-ink-400">{nextAchievement.description}</p>
                </div>
              </div>
              <Progress
                value={nextAchievement.progress}
                max={nextAchievement.threshold}
                tone="violet"
                className="mt-3"
              />
              <div className="mt-1.5 flex justify-between font-mono text-[10px] text-ink-400">
                <span>
                  {Math.round(nextAchievement.progress)}/{nextAchievement.threshold}
                </span>
                <span>+{nextAchievement.xp} XP</span>
              </div>
            </Card>
          )}

          <Card className="p-4">
            <SectionHeader
              title="Quick start"
              subtitle="One tap into a session"
              icon={Play}
              className="mb-2"
            />
            <div className="space-y-1.5">
              {[
                { id: 'ex_barbell_bench_press', label: 'Bench press', hint: 'Chest · Barbell' },
                { id: 'ex_back_squat', label: 'Back squat', hint: 'Quads · Barbell' },
                { id: 'ex_conventional_deadlift', label: 'Deadlift', hint: 'Back · Barbell' },
              ].map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => quickStart(q.id)}
                  className="flex w-full items-center gap-2.5 rounded-lg border border-white/[0.06] px-2.5 py-2 text-left transition-colors hover:border-lime-400/30 hover:bg-lime-400/[0.04]"
                >
                  <Plus className="h-3.5 w-3.5 text-lime-300" />
                  <span className="text-xs font-medium text-ink-100">{q.label}</span>
                  <span className="ml-auto text-[10px] text-ink-500">{q.hint}</span>
                </button>
              ))}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="mt-2 w-full"
              onClick={() => setPickerOpen(true)}
            >
              Browse full library <ArrowUpRight className="h-3 w-3" />
            </Button>
          </Card>

          <Card className="p-4">
            <SectionHeader title="This week" icon={Target} className="mb-2" />
            <div className="space-y-2.5">
              {[
                { label: 'Sessions', value: stats.workouts, target: user.weeklyGoal, unit: '' },
                {
                  label: 'Sets',
                  value: stats.sets,
                  target: Math.max(20, user.weeklyGoal * 12),
                  unit: '',
                },
                {
                  label: 'Time',
                  value: Math.round(stats.durationSec / 60),
                  target: Math.max(120, user.weeklyGoal * 45),
                  unit: 'min',
                },
              ].map((row) => (
                <div key={row.label}>
                  <div className="mb-1 flex items-baseline justify-between text-[11px]">
                    <span className="text-ink-300">{row.label}</span>
                    <span className="font-mono text-ink-400">
                      {row.value}
                      {row.unit} / {row.target}
                      {row.unit}
                    </span>
                  </div>
                  <Progress value={row.value} max={row.target} height="h-1" />
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <ExercisePicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Quick-start with an exercise"
        onPick={async (ex) => {
          startWorkout(user.id, { exercises: [{ exercise: ex, sets: 3, reps: 10 }] });
          navigate('/workout');
        }}
      />
      <CompletionModal
        result={completion}
        unit={settings.unit}
        onClose={() => setCompletion(null)}
        onViewHistory={() => {
          const id = completion?.workout.id;
          setCompletion(null);
          if (id) navigate(`/history/${id}`);
        }}
      />
    </div>
  );
}

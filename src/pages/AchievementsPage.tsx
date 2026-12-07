import { useMemo } from 'react';
import {
  Award,
  CalendarCheck,
  CalendarDays,
  Compass,
  Crown,
  Dumbbell,
  Flame,
  Factory,
  Layers,
  Lock,
  Repeat,
  Shield,
  Sparkles,
  Sunrise,
  Swords,
  Target,
  TrendingUp,
  Trophy,
  Users,
  Weight,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Badge, Card, Progress, StatCard } from '@/components/ui/Card';
import { achievementsWithState, recentActivity, weeklyXp } from '@/lib/data/gamification';
import { cn, levelProgress, timeAgo } from '@/lib/utils';

const ICONS: Record<string, LucideIcon> = {
  Flame,
  Repeat,
  Shield,
  Award,
  Weight,
  TrendingUp,
  Factory,
  Dumbbell,
  Trophy,
  Crown,
  CalendarCheck,
  Zap,
  Layers,
  Compass,
  Sunrise,
  CalendarDays,
  Target,
  Swords,
  Users,
};

const TIER_STYLE: Record<
  string,
  { ring: string; text: string; label: string; tone: 'neutral' | 'sky' | 'lime' | 'violet' }
> = {
  bronze: {
    ring: 'border-[#b0784a]/40 bg-[#b0784a]/10',
    text: 'text-[#d9a06a]',
    label: 'Bronze',
    tone: 'neutral',
  },
  silver: {
    ring: 'border-[#9aa4ad]/40 bg-[#9aa4ad]/10',
    text: 'text-[#c3ccd3]',
    label: 'Silver',
    tone: 'sky',
  },
  gold: {
    ring: 'border-[#e6c34a]/40 bg-[#e6c34a]/10',
    text: 'text-[#f0d36b]',
    label: 'Gold',
    tone: 'lime',
  },
  platinum: {
    ring: 'border-violet/40 bg-violet/10',
    text: 'text-violet',
    label: 'Platinum',
    tone: 'violet',
  },
};

export default function AchievementsPage() {
  const { user } = useApp();
  if (!user) return null;

  const all = achievementsWithState(user.id);
  const unlocked = all.filter((a) => a.unlockedAt);
  const locked = all.filter((a) => !a.unlockedAt);
  const progress = levelProgress(user.xp);
  const xp = recentActivity(user.id, 10);
  const week = weeklyXp(user.id);

  const nextUp = useMemo(
    () =>
      [...locked].sort((a, b) => b.progress / b.threshold - a.progress / a.threshold).slice(0, 4),
    [locked],
  );

  return (
    <div className="space-y-5 animate-fade-up">
      <div>
        <p className="eyebrow">Progression</p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
          Achievements
        </h1>
        <p className="mt-1 text-sm text-ink-400">
          {unlocked.length} of {all.length} unlocked · rewarded for consistency, not shortcuts
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="relative overflow-hidden p-5">
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-lime-400/10 blur-3xl" />
          <div className="flex items-start justify-between">
            <div>
              <p className="eyebrow">Current level</p>
              <p className="mt-1 font-display text-4xl font-bold tracking-tight text-white">
                {progress.level}
              </p>
              <p className="mt-1 text-xs text-ink-400">
                {user.xp.toLocaleString()} XP lifetime · {week.toLocaleString()} XP this week
              </p>
            </div>
            <span className="grid h-14 w-14 place-items-center rounded-2xl border border-lime-400/25 bg-lime-400/[0.08] text-lime-300">
              <Zap className="h-6 w-6" />
            </span>
          </div>
          <div className="mt-4">
            <div className="mb-1.5 flex justify-between text-[11px] text-ink-400">
              <span>Level {progress.level}</span>
              <span className="font-mono">
                {progress.into}/{progress.need} XP
              </span>
              <span>Level {progress.level + 1}</span>
            </div>
            <Progress value={progress.pct} height="h-2" />
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <StatCard label="Unlocked" value={unlocked.length} icon={Award} tone="accent" />
          <StatCard label="In progress" value={locked.length} icon={Sparkles} />
          <StatCard
            label="Gold+"
            value={unlocked.filter((a) => ['gold', 'platinum'].includes(a.tier)).length}
            icon={Crown}
          />
          <StatCard label="Total XP" value={user.xp.toLocaleString()} icon={Zap} />
        </div>
      </div>

      {nextUp.length > 0 && (
        <Card className="p-4">
          <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">
            Closest to unlocking
          </h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {nextUp.map((a) => {
              const Icon = ICONS[a.icon] ?? Award;
              return (
                <div
                  key={a.key}
                  className="flex items-center gap-3 rounded-lg border border-white/[0.06] bg-ink-900/40 p-2.5"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/[0.05] text-ink-200">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white">{a.name}</p>
                    <Progress value={a.progress} max={a.threshold} height="h-1" className="mt-1" />
                    <p className="mt-1 font-mono text-[10px] text-ink-500">
                      {Math.round(a.progress)}/{a.threshold} · +{a.xp} XP
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <div>
        <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">
          Badge collection
        </h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {all.map((a) => {
            const Icon = ICONS[a.icon] ?? Award;
            const tier = TIER_STYLE[a.tier];
            const done = Boolean(a.unlockedAt);
            return (
              <Card
                key={a.key}
                className={cn('p-3.5', done ? tier.ring : 'border-white/[0.05] opacity-80')}
              >
                <div className="flex items-start justify-between">
                  <span
                    className={cn(
                      'grid h-10 w-10 place-items-center rounded-xl border',
                      done
                        ? `${tier.ring} ${tier.text}`
                        : 'border-white/[0.06] bg-white/[0.02] text-ink-500',
                    )}
                  >
                    {done ? <Icon className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                  </span>
                  <Badge tone={done ? tier.tone : 'neutral'}>{tier.label}</Badge>
                </div>
                <h3
                  className={cn(
                    'mt-2.5 text-sm font-semibold',
                    done ? 'text-white' : 'text-ink-300',
                  )}
                >
                  {a.name}
                </h3>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-400">{a.description}</p>
                <div className="mt-2.5">
                  <Progress
                    value={a.progress}
                    max={a.threshold}
                    height="h-1"
                    tone={done ? 'lime' : 'violet'}
                  />
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-ink-500">
                    <span>
                      {Math.min(Math.round(a.value), a.threshold)}/{a.threshold}
                    </span>
                    <span>{done && a.unlockedAt ? timeAgo(a.unlockedAt) : `+${a.xp} XP`}</span>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      <Card className="p-4">
        <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">
          XP activity
        </h2>
        {xp.length === 0 ? (
          <p className="py-4 text-center text-xs text-ink-500">
            Complete a workout to start earning XP.
          </p>
        ) : (
          <ul className="divide-y divide-white/[0.04]">
            {xp.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-2">
                <span className="grid h-7 w-7 place-items-center rounded-md bg-lime-400/10 text-lime-300">
                  <Zap className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1 truncate text-xs text-ink-200">{t.reason}</span>
                <span className="shrink-0 font-mono text-[11px] text-ink-400">
                  {timeAgo(t.createdAt)}
                </span>
                <span className="w-12 shrink-0 text-right font-mono text-xs font-semibold text-lime-300">
                  +{t.amount}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

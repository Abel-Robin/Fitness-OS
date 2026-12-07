import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Dumbbell,
  Flame,
  Layers,
  Swords,
  Target,
  Weight,
  Zap,
} from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Badge, Card, EmptyState, Progress, StatCard } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import {
  activeChallengesFor,
  challengeProgress,
  joinChallenge,
  syncChallenges,
} from '@/lib/data/gamification';
import { useNavigate } from 'react-router-dom';
import { cn, formatNumber, pct } from '@/lib/utils';

export default function ChallengesPage() {
  const { user, toast } = useApp();
  const navigate = useNavigate();
  if (!user) return null;

  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    const completedNow = syncChallenges(user.id);
    if (completedNow.length) setSyncMessage(`${completedNow.length} challenge completed!`);
  }, [user.id]);

  useEffect(() => {
    if (syncMessage) toast(syncMessage, 'success');
  }, [syncMessage, toast]);

  const challenges = activeChallengesFor(user.id);

  const weekly = challenges.filter((c) => c.period === 'weekly');
  const monthly = challenges.filter((c) => c.period === 'monthly');
  const done = challenges.filter((c) => challengeProgress(user.id, c)?.completedAt);

  const metricIcon = (metric: string) =>
    metric === 'volume'
      ? Weight
      : metric === 'sets'
        ? Layers
        : metric === 'duration_min'
          ? Clock
          : Dumbbell;

  return (
    <div className="space-y-5 animate-fade-up">
      <div>
        <p className="eyebrow">Competition</p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
          Challenges
        </h1>
        <p className="mt-1 text-sm text-ink-400">
          Weekly and monthly targets verified against your logged sessions.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Active" value={challenges.length} icon={Swords} tone="accent" />
        <StatCard label="Completed" value={done.length} icon={CheckCircle2} />
        <StatCard
          label="XP available"
          value={challenges.reduce((a, c) => a + c.xp, 0)}
          icon={Zap}
          unit="XP"
        />
        <StatCard
          label="Closest"
          value={
            challenges.length
              ? `${Math.round(Math.max(...challenges.map((c) => pct(c.value, c.target))))}%`
              : '—'
          }
          icon={Target}
        />
      </div>

      {challenges.length === 0 ? (
        <EmptyState
          icon={Swords}
          title="No active challenges"
          description="New weekly and monthly challenges open automatically — check back Monday."
        />
      ) : (
        [
          { title: 'This week', items: weekly },
          { title: 'This month', items: monthly },
        ].map((section) =>
          section.items.length === 0 ? null : (
            <div key={section.title}>
              <h2 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">
                <Flame className="h-3.5 w-3.5" /> {section.title}
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                {section.items.map((c) => {
                  const Icon = metricIcon(c.metric);
                  const percent = pct(c.value, c.target);
                  const complete = Boolean(c.participant?.completedAt) || percent >= 100;
                  const joined = c.joined;
                  return (
                    <Card
                      key={c.key}
                      className={cn('p-4', complete && 'border-lime-400/25 bg-lime-400/[0.04]')}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          <span
                            className={cn(
                              'grid h-9 w-9 shrink-0 place-items-center rounded-lg',
                              complete
                                ? 'bg-lime-400/15 text-lime-300'
                                : 'bg-white/[0.05] text-ink-200',
                            )}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <div>
                            <h3 className="text-sm font-semibold text-white">{c.title}</h3>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-ink-400">
                              {c.description}
                            </p>
                          </div>
                        </div>
                        <Badge tone={complete ? 'lime' : 'violet'}>
                          {complete ? 'Complete' : `+${c.xp} XP`}
                        </Badge>
                      </div>

                      <div className="mt-3">
                        <Progress
                          value={c.value}
                          max={c.target}
                          height="h-2"
                          tone={complete ? 'lime' : 'violet'}
                        />
                        <div className="mt-1.5 flex items-baseline justify-between text-[11px]">
                          <span className="font-mono text-ink-300">
                            {formatNumber(Math.round(c.value))} / {formatNumber(c.target)}
                            {c.metric === 'volume'
                              ? ' kg'
                              : c.metric === 'duration_min'
                                ? ' min'
                                : ''}
                          </span>
                          <span className="font-mono font-semibold text-ink-200">
                            {Math.round(percent)}%
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-white/[0.05] pt-2.5">
                        <span className="text-[10px] uppercase tracking-[0.1em] text-ink-500">
                          Ends{' '}
                          {new Date(c.endDate).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                        {!joined ? (
                          <Button
                            size="sm"
                            onClick={() => {
                              joinChallenge(user.id, c);
                              toast('Challenge joined');
                            }}
                          >
                            Join challenge
                          </Button>
                        ) : complete ? (
                          <span className="flex items-center gap-1 text-[11px] font-medium text-lime-300">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Rewarded
                          </span>
                        ) : (
                          <Button size="sm" variant="ghost" onClick={() => navigate('/workout')}>
                            Train now
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          ),
        )
      )}

      <Card className="p-4">
        <h2 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">
          How challenges work
        </h2>
        <ul className="space-y-1.5 text-[11px] leading-relaxed text-ink-400">
          <li>• Progress is computed from completed workouts only — nothing is self-reported.</li>
          <li>• Rewards are credited once per challenge period and cannot be re-claimed.</li>
          <li>• Weekly challenges reset every Monday; monthly challenges reset on the 1st.</li>
          <li>• Training volume counts completed sets only.</li>
        </ul>
      </Card>
    </div>
  );
}

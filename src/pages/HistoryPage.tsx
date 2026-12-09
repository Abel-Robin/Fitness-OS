import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CalendarDays,
  ChevronRight,
  Clock,
  Dumbbell,
  Filter,
  Layers,
  Play,
  RotateCcw,
  Search,
  Trophy,
  Weight,
} from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button } from '@/components/ui/Button';
import { Badge, Card, EmptyState, StatCard } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { historyFor, repeatWorkout, workoutSearch } from '@/lib/data/workouts';
import { searchHistoryFor } from '@/lib/data/insights';
import {
  completedSets,
  totalVolume,
  workoutDurationSec,
  workoutVolume,
} from '@/lib/data/analytics';
import { formatDuration, formatVolume, prettyDate, toDateKey } from '@/lib/utils';

export default function HistoryPage() {
  const { user, settings, toast } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const exerciseFilter = params.get('exercise') ?? '';
  const [query, setQuery] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  if (!user) return null;

  const all = historyFor(user.id);
  const rows = useMemo(
    () => {
      const base = workoutSearch(user.id, { query, from, to });
      if (!exerciseFilter) return base;
      return searchHistoryFor(user.id, { exerciseId: exerciseFilter }).filter((w) =>
        base.some((b) => b.id === w.id),
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query, from, to, user.id, exerciseFilter],
  );

  const totals = {
    volume: totalVolume(user.id),
    sessions: all.length,
    sets: all.reduce((a, w) => a + completedSets(w), 0),
    time: all.reduce((a, w) => a + workoutDurationSec(w), 0),
  };

  const groups = useMemo(() => {
    const map = new Map<string, typeof rows>();
    rows.forEach((w) => {
      const key = new Date(w.endedAt ?? w.startedAt).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      });
      map.set(key, [...(map.get(key) ?? []), w]);
    });
    return [...map.entries()];
  }, [rows]);

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Log</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Workout history
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            {all.length} completed session{all.length === 1 ? '' : 's'} · every set is saved
          </p>
        </div>
        <Button
          variant="secondary"
          icon={Filter}
          onClick={() => setShowFilters((v) => !v)}
          className={showFilters ? 'border-lime-400/40 text-lime-300' : ''}
        >
          Filters
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Sessions" value={totals.sessions} icon={Dumbbell} tone="accent" />
        <StatCard
          label="Lifetime volume"
          value={formatVolume(totals.volume, settings.unit).replace(` ${settings.unit}`, '')}
          unit={settings.unit}
          icon={Weight}
        />
        <StatCard label="Sets logged" value={totals.sets} icon={Layers} />
        <StatCard label="Time trained" value={formatDuration(totals.time)} icon={Clock} />
      </div>

      <Card className="p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search sessions or exercises…"
            className="pl-9"
          />
        </div>
        {showFilters && (
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <label className="block">
              <span className="label">From</span>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="block">
              <span className="label">To</span>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
            <div className="flex items-end">
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setFrom('');
                  setTo('');
                  setQuery('');
                }}
              >
                Clear filters
              </Button>
            </div>
          </div>
        )}
        <p className="mt-2 px-1 text-[11px] text-ink-500">
          Showing {rows.length} of {all.length} sessions
          {exerciseFilter && (
            <button
              type="button"
              className="ml-2 text-lime-300 underline-offset-2 hover:underline"
              onClick={() => setParams({})}
            >
              Clear exercise filter
            </button>
          )}
        </p>
      </Card>

      {rows.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title={all.length === 0 ? 'No sessions logged yet' : 'No sessions match those filters'}
          description={
            all.length === 0
              ? 'Your completed workouts will appear here with full set-by-set detail.'
              : 'Try widening the date range or clearing your search.'
          }
          action={
            all.length === 0 ? (
              <Button onClick={() => navigate('/workout')}>Start a workout</Button>
            ) : (
              <Button
                variant="secondary"
                onClick={() => {
                  setFrom('');
                  setTo('');
                  setQuery('');
                }}
              >
                Clear filters
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-5">
          {groups.map(([month, items]) => (
            <div key={month}>
              <div className="mb-2 flex items-center gap-2">
                <CalendarDays className="h-3.5 w-3.5 text-ink-500" />
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">
                  {month}
                </h2>
                <span className="text-[10px] text-ink-600">· {items.length}</span>
              </div>
              <div className="space-y-2">
                {items.map((w) => {
                  const prCount = w.summary?.prCount ?? 0;
                  return (
                    <Card key={w.id} className="p-0">
                      <div className="flex items-center gap-3 p-3.5">
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/[0.05] font-mono text-[11px] font-semibold text-ink-200">
                          {new Date(w.endedAt ?? w.startedAt).getDate()}
                        </span>
                        <Link to={`/history/${w.id}`} className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-white">{w.name}</p>
                            {prCount > 0 && (
                              <Badge tone="lime">
                                <Trophy className="h-2.5 w-2.5" /> {prCount} PR
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-ink-400">
                            {prettyDate(w.endedAt ?? w.startedAt, {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                            })}{' '}
                            · {w.exercises.length} exercises ·{' '}
                            {formatDuration(workoutDurationSec(w))}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-3 text-[10px] text-ink-500">
                            <span>{formatVolume(workoutVolume(w), settings.unit)}</span>
                            <span>{completedSets(w)} sets</span>
                            <span>{w.summary?.xpEarned ?? 0} XP</span>
                          </div>
                        </Link>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={RotateCcw}
                            onClick={() => {
                              const next = repeatWorkout(user.id, w.id);
                              toast('Workout loaded from history');
                              navigate('/workout');
                              void next;
                            }}
                          >
                            <span className="hidden sm:inline">Repeat</span>
                          </Button>
                          <Link
                            to={`/history/${w.id}`}
                            className="grid h-8 w-8 place-items-center rounded-lg text-ink-400 hover:bg-white/[0.06] hover:text-white"
                            aria-label="View session"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </Link>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

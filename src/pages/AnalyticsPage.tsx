import { useMemo, useState } from 'react';
import { Activity, BarChart3, Clock, Dumbbell, Layers, TrendingUp, Weight } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Badge, Card, EmptyState, StatCard } from '@/components/ui/Card';
import { Select } from '@/components/ui/Input';
import {
  ChartFrame,
  FrequencyBarChart,
  MonthlyBarChart,
  MusclePieChart,
  StrengthLineChart,
  VolumeAreaChart,
} from '@/components/charts/Charts';
import {
  completedWorkouts,
  distinctExercises,
  exerciseProgression,
  monthlySeries,
  muscleDistribution,
  topExercises,
  totalSets,
  totalVolume,
  weekdayFrequency,
  weeklyVolumeSeries,
  workoutDurationSec,
} from '@/lib/data/analytics';
import { formatDuration, formatVolume, formatWeight } from '@/lib/utils';
import { VolumeSection } from '@/components/analytics/VolumeSection';
import { StandardsSection } from '@/components/analytics/StandardsSection';

export default function AnalyticsPage() {
  const { user, settings } = useApp();
  const [exerciseId, setExerciseId] = useState<string>('');
  const [weeks, setWeeks] = useState(8);
  if (!user) return null;

  const workouts = completedWorkouts(user.id);
  const weekly = weeklyVolumeSeries(user.id, weeks);
  const monthly = monthlySeries(user.id, 6);
  const frequency = weekdayFrequency(user.id);
  const muscles = muscleDistribution(user.id);
  const top = topExercises(user.id, 6);
  const trained = useMemo(() => {
    const map = new Map<string, { name: string; volume: number }>();
    workouts.forEach((w) =>
      w.exercises.forEach((ex) => {
        const entry = map.get(ex.exerciseId) ?? { name: ex.name, volume: 0 };
        entry.volume += ex.sets.reduce((a, s) => a + (s.completed ? s.weight * s.reps : 0), 0);
        map.set(ex.exerciseId, entry);
      }),
    );
    return [...map.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.volume - a.volume);
  }, [workouts]);

  const selected = exerciseId || trained[0]?.id || '';
  const progression = selected ? exerciseProgression(user.id, selected) : [];
  const totalTime = workouts.reduce((a, w) => a + workoutDurationSec(w), 0);
  const avgVolume = weekly.length ? weekly.reduce((a, w) => a + w.volume, 0) / weekly.length : 0;
  const lastWeek = weekly[weekly.length - 1];
  const prevWeek = weekly[weekly.length - 2];
  const delta =
    prevWeek && prevWeek.volume > 0
      ? Math.round(((lastWeek.volume - prevWeek.volume) / prevWeek.volume) * 100)
      : null;

  if (workouts.length === 0) {
    return (
      <div className="space-y-5 animate-fade-up">
        <div>
          <p className="eyebrow">Insights</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Progress analytics
          </h1>
        </div>
        <EmptyState
          icon={BarChart3}
          title="Analytics unlock after your first session"
          description="Volume trends, strength curves, muscle balance and consistency are all computed from your logged sets."
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Insights</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Progress analytics
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            Every number here is derived from {workouts.length} completed sessions.
          </p>
        </div>
        <Select
          value={String(weeks)}
          onChange={(e) => setWeeks(Number(e.target.value))}
          className="w-40"
          aria-label="Date range"
        >
          <option value="4">Last 4 weeks</option>
          <option value="8">Last 8 weeks</option>
          <option value="12">Last 12 weeks</option>
          <option value="26">Last 26 weeks</option>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Lifetime volume"
          value={formatVolume(totalVolume(user.id), settings.unit)}
          icon={Weight}
          tone="accent"
        />
        <StatCard
          label="Avg / week"
          value={formatVolume(avgVolume, settings.unit)}
          icon={TrendingUp}
          hint={delta !== null ? `${delta > 0 ? '+' : ''}${delta}% last week` : undefined}
        />
        <StatCard
          label="Sessions"
          value={workouts.length}
          icon={Dumbbell}
          hint={`${distinctExercises(user.id)} unique exercises`}
        />
        <StatCard
          label="Avg duration"
          value={formatDuration(Math.round(totalTime / workouts.length))}
          icon={Clock}
          hint={`${totalSets(user.id)} total sets`}
        />
      </div>

      <VolumeSection userId={user.id} weekLabel="current week" />

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartFrame
          title="Training volume"
          subtitle={`Weekly tonnage over ${weeks} weeks`}
          className="lg:col-span-2"
          height={260}
          action={<Badge tone="lime">{formatVolume(lastWeek?.volume ?? 0, settings.unit)}</Badge>}
        >
          <VolumeAreaChart data={weekly} unit={settings.unit} />
        </ChartFrame>

        <ChartFrame title="Muscle group split" subtitle="Sets per muscle group" height={260}>
          <MusclePieChart data={muscles.slice(0, 8)} />
        </ChartFrame>

        <ChartFrame title="Workout frequency" subtitle="Sessions by weekday" height={220}>
          <FrequencyBarChart data={frequency} />
        </ChartFrame>

        <ChartFrame
          title="Monthly consistency"
          subtitle="Sessions completed per month"
          height={220}
          className="lg:col-span-2"
        >
          <MonthlyBarChart data={monthly} />
        </ChartFrame>
      </div>

      <Card className="p-4 sm:p-5">
        <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-display text-sm font-semibold text-white">Strength progression</h3>
            <p className="mt-0.5 text-[11px] text-ink-400">Top set and estimated 1RM per session</p>
          </div>
          <Select
            value={selected}
            onChange={(e) => setExerciseId(e.target.value)}
            className="sm:w-64"
            aria-label="Exercise"
          >
            {trained.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="h-[260px]">
          {progression.length > 1 ? (
            <StrengthLineChart data={progression} unit={settings.unit} />
          ) : (
            <div className="grid h-full place-items-center text-center">
              <p className="max-w-xs text-xs leading-relaxed text-ink-500">
                Log this exercise in at least two sessions to plot its strength curve.
              </p>
            </div>
          )}
        </div>
      </Card>

      <StandardsSection userId={user.id} unit={settings.unit} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-semibold text-white">
            <Activity className="h-4 w-4 text-lime-300" /> Most trained exercises
          </h3>
          <div className="space-y-2">
            {top.map((t, i) => {
              const max = top[0].volume || 1;
              return (
                <div key={t.name}>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="flex items-center gap-2 text-ink-200">
                      <span className="font-mono text-[10px] text-ink-500">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      {t.name}
                    </span>
                    <span className="font-mono text-[11px] text-ink-400">
                      {formatVolume(t.volume, settings.unit)}
                    </span>
                  </div>
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full bg-lime-400/70"
                      style={{ width: `${Math.max(4, (t.volume / max) * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-semibold text-white">
            <Layers className="h-4 w-4 text-violet" /> Muscle balance
          </h3>
          <div className="space-y-2">
            {muscles.slice(0, 8).map((m) => {
              const max = muscles[0]?.sets || 1;
              return (
                <div key={m.group}>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-ink-200">{m.group}</span>
                    <span className="font-mono text-[11px] text-ink-400">{m.sets} sets</span>
                  </div>
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full bg-violet/70"
                      style={{ width: `${Math.max(4, (m.sets / max) * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {muscles.length === 0 && (
              <p className="text-xs text-ink-500">Complete sets to see your muscle split.</p>
            )}
          </div>
        </Card>
      </div>

      <Card className="p-4 sm:p-5">
        <h3 className="mb-3 font-display text-sm font-semibold text-white">Session log detail</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-[0.12em] text-ink-500">
                <th className="pb-2 pr-3 font-medium">Date</th>
                <th className="pb-2 pr-3 font-medium">Session</th>
                <th className="pb-2 pr-3 text-right font-medium">Volume</th>
                <th className="pb-2 pr-3 text-right font-medium">Sets</th>
                <th className="pb-2 text-right font-medium">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {[...workouts]
                .reverse()
                .slice(0, 12)
                .map((w) => (
                  <tr key={w.id} className="text-ink-200">
                    <td className="py-2 pr-3 font-mono text-[11px] text-ink-400">
                      {new Date(w.endedAt ?? w.startedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                    <td className="max-w-[180px] truncate py-2 pr-3">{w.name}</td>
                    <td className="py-2 pr-3 text-right font-mono">
                      {formatVolume(
                        w.exercises.reduce(
                          (a, e) =>
                            a +
                            e.sets.reduce(
                              (s, set) => s + (set.completed ? set.weight * set.reps : 0),
                              0,
                            ),
                          0,
                        ),
                        settings.unit,
                      )}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono">{w.summary?.sets ?? 0}</td>
                    <td className="py-2 text-right font-mono">
                      {formatDuration(workoutDurationSec(w))}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="px-1 text-[11px] text-ink-500">
        Best recorded set:{' '}
        {formatWeight(
          Math.max(
            0,
            ...workouts.flatMap((w) =>
              w.exercises.flatMap((e) => e.sets.filter((s) => s.completed).map((s) => s.weight)),
            ),
          ),
          settings.unit,
        )}{' '}
        · Analytics update instantly when a session is completed.
      </p>
    </div>
  );
}

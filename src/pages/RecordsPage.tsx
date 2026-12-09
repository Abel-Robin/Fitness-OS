import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Search, Trophy } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Badge, Card, EmptyState, StatCard, Tabs } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { allPRs } from '@/lib/data/workouts';
import { daysStanding } from '@/lib/records';
import { exerciseById } from '@/lib/data/exercises';
import { MUSCLE_GROUPS, type PRType } from '@/lib/types';
import { formatWeight, prettyDate } from '@/lib/utils';

const TYPE_LABEL: Record<PRType, string> = {
  weight: 'Heaviest set',
  reps: 'Most reps',
  volume: 'Best set volume',
  est1rm: 'Estimated 1RM',
};

export default function RecordsPage() {
  const { user, settings } = useApp();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('All');
  const [type, setType] = useState<'all' | PRType>('weight');
  if (!user) return null;

  const records = allPRs(user.id);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      if (type !== 'all' && r.type !== type) return false;
      if (q && !r.exerciseName.toLowerCase().includes(q)) return false;
      if (group !== 'All') {
        const ex = exerciseById(r.exerciseId);
        if (ex?.muscleGroup !== group) return false;
      }
      return true;
    });
  }, [records, query, group, type]);

  const byExercise = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    filtered.forEach((r) => map.set(r.exerciseName, [...(map.get(r.exerciseName) ?? []), r]));
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered]);

  const heaviest = records.filter((r) => r.type === 'weight').sort((a, b) => b.value - a.value)[0];
  const mostRecent = records.sort((a, b) => b.achievedAt.localeCompare(a.achievedAt))[0];

  return (
    <div className="space-y-5 animate-fade-up">
      <div>
        <p className="eyebrow">Benchmarks</p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
          Personal records
        </h1>
        <p className="mt-1 text-sm text-ink-400">
          Generated automatically from completed sets — never manually entered.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Records held" value={records.length} icon={Trophy} tone="accent" />
        <StatCard
          label="Heaviest lift"
          value={heaviest ? formatWeight(heaviest.value, settings.unit) : '—'}
          hint={heaviest?.exerciseName}
        />
        <StatCard
          label="Exercises tracked"
          value={new Set(records.map((r) => r.exerciseId)).size}
        />
        <StatCard
          label="Latest"
          value={mostRecent ? prettyDate(mostRecent.achievedAt) : '—'}
          hint={mostRecent?.exerciseName}
        />
      </div>

      <Card className="p-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search exercise…"
              className="pl-9"
            />
          </div>
          <Select value={group} onChange={(e) => setGroup(e.target.value)} className="sm:w-44">
            <option value="All">All muscle groups</option>
            {MUSCLE_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </Select>
        </div>
        <Tabs
          className="mt-2"
          value={type}
          onChange={(v) => setType(v as 'all' | PRType)}
          tabs={[
            { value: 'weight', label: 'Heaviest' },
            { value: 'est1rm', label: 'Est. 1RM' },
            { value: 'reps', label: 'Reps' },
            { value: 'volume', label: 'Set volume' },
            { value: 'all', label: 'All' },
          ]}
        />
      </Card>

      {byExercise.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title={records.length === 0 ? 'No records yet' : 'Nothing matches those filters'}
          description={
            records.length === 0
              ? 'Complete a workout with weighted sets and FORGE will track your benchmarks automatically.'
              : 'Try a different type or muscle group.'
          }
          action={
            records.length === 0 && (
              <Link to="/workout">
                <Button>Start a session</Button>
              </Link>
            )
          }
        />
      ) : (
        <div className="space-y-2">
          {byExercise.map(([name, prs]) => (
            <Card key={name} className="p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">{name}</h3>
                  <p className="text-[11px] text-ink-400">
                    {exerciseById(prs[0].exerciseId)?.muscleGroup ?? 'Exercise'} · {prs.length}{' '}
                    record{prs.length === 1 ? '' : 's'}
                  </p>
                </div>
                <Link
                  to={`/history/${prs[0].workoutId}`}
                  className="flex items-center gap-1 text-[11px] text-ink-400 hover:text-lime-300"
                >
                  Session <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
                {prs.map((pr) => (
                  <div
                    key={pr.id}
                    className="rounded-lg border border-white/[0.06] bg-ink-900/40 px-2.5 py-2"
                  >
                    <p className="text-[9px] uppercase tracking-[0.1em] text-ink-500">
                      {TYPE_LABEL[pr.type]}
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-lime-300">
                      {pr.type === 'weight'
                        ? formatWeight(pr.value, settings.unit)
                        : pr.type === 'volume'
                          ? `${Math.round(pr.value)} kg`
                          : pr.type === 'est1rm'
                            ? `${pr.value} kg`
                            : `${pr.value} reps`}
                    </p>
                    <p className="text-[10px] text-ink-500">
                      {formatWeight(pr.weight, settings.unit)} × {pr.reps} ·{' '}
                      {prettyDate(pr.achievedAt)} · {daysStanding(pr.achievedAt, new Date())}d
                      standing
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {[...new Set(prs.map((p) => p.type))].map((t) => (
                  <Badge key={t}>{TYPE_LABEL[t as PRType]}</Badge>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

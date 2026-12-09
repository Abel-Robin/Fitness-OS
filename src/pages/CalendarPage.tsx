import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Play,
  XCircle,
} from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button, IconButton } from '@/components/ui/Button';
import { Badge, Card, EmptyState, StatCard } from '@/components/ui/Card';
import { scheduledFor, skipScheduled } from '@/lib/data/routines';
import { activeWorkout, historyFor, startWorkout } from '@/lib/data/workouts';
import { workoutVolume } from '@/lib/data/analytics';
import { cn, formatVolume, toDateKey } from '@/lib/utils';
import { TrainingYear } from '@/components/calendar/TrainingYear';

export default function CalendarPage() {
  const { user, settings, toast } = useApp();
  const navigate = useNavigate();
  const [cursor, setCursor] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [selected, setSelected] = useState(toDateKey());
  if (!user) return null;

  const workouts = historyFor(user.id);
  const schedule = scheduledFor(user.id);
  const active = activeWorkout(user.id);

  const byDate = useMemo(() => {
    const map = new Map<string, { workouts: typeof workouts; scheduled: typeof schedule }>();
    workouts.forEach((w) => {
      const key = toDateKey(w.endedAt ?? w.startedAt);
      const entry = map.get(key) ?? { workouts: [], scheduled: [] };
      entry.workouts.push(w);
      map.set(key, entry);
    });
    schedule.forEach((s) => {
      const entry = map.get(s.date) ?? { workouts: [], scheduled: [] };
      entry.scheduled.push(s);
      map.set(s.date, entry);
    });
    return map;
  }, [workouts, schedule]);

  const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const firstWeekday = (monthStart.getDay() + 6) % 7;
  const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from(
      { length: daysInMonth },
      (_, i) => new Date(cursor.getFullYear(), cursor.getMonth(), i + 1),
    ),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const monthWorkouts = workouts.filter((w) => {
    const d = new Date(w.endedAt ?? w.startedAt);
    return d.getMonth() === cursor.getMonth() && d.getFullYear() === cursor.getFullYear();
  });
  const monthVolume = monthWorkouts.reduce((a, w) => a + workoutVolume(w), 0);
  const monthScheduled = schedule.filter((s) => {
    const d = new Date(s.date + 'T00:00:00');
    return d.getMonth() === cursor.getMonth() && d.getFullYear() === cursor.getFullYear();
  });

  const selectedEntry = byDate.get(selected);
  const todayKey = toDateKey();

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Schedule</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Training calendar
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            Completed sessions and planned work in one view.
          </p>
        </div>
        <div className="flex items-center rounded-xl border border-white/[0.08] bg-ink-900/70">
          <IconButton
            icon={ChevronLeft}
            label="Previous month"
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
          />
          <span className="px-2 text-xs font-semibold text-white">
            {cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </span>
          <IconButton
            icon={ChevronRight}
            label="Next month"
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Sessions this month"
          value={monthWorkouts.length}
          icon={Dumbbell}
          tone="accent"
        />
        <StatCard
          label="Volume"
          value={formatVolume(monthVolume, settings.unit)}
          icon={CalendarDays}
        />
        <StatCard
          label="Planned"
          value={monthScheduled.filter((s) => s.status === 'scheduled').length}
        />
        <StatCard
          label="Completed planned"
          value={monthScheduled.filter((s) => s.status === 'completed').length}
        />
      </div>

      <TrainingYear
        userId={user.id}
        year={cursor.getFullYear()}
        month={cursor.getMonth()}
        unit={settings.unit}
        onToast={toast}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card className="p-3 sm:p-4">
          <div className="mb-1 grid grid-cols-7 gap-1">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <span
                key={d}
                className="py-1 text-center text-[9px] font-semibold uppercase tracking-[0.1em] text-ink-500"
              >
                {d}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((date, i) => {
              if (!date) return <div key={`empty-${i}`} className="min-h-[64px]" />;
              const key = toDateKey(date);
              const entry = byDate.get(key);
              const isToday = key === todayKey;
              const isSelected = key === selected;
              const done = entry?.workouts.length ?? 0;
              const planned = entry?.scheduled.filter((s) => s.status === 'scheduled').length ?? 0;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelected(key)}
                  className={cn(
                    'relative flex min-h-[64px] flex-col items-start rounded-lg border p-1.5 text-left transition-colors',
                    isSelected
                      ? 'border-lime-400/50 bg-lime-400/[0.08]'
                      : 'border-white/[0.05] hover:border-white/[0.12] hover:bg-white/[0.03]',
                  )}
                >
                  <span
                    className={cn(
                      'font-mono text-[11px]',
                      isToday ? 'font-bold text-lime-300' : 'text-ink-300',
                    )}
                  >
                    {date.getDate()}
                  </span>
                  <div className="mt-auto flex w-full flex-wrap items-center gap-0.5">
                    {Array.from({ length: Math.min(done, 3) }).map((_, j) => (
                      <span key={j} className="h-1.5 w-1.5 rounded-full bg-lime-400" />
                    ))}
                    {planned > 0 && (
                      <span className="h-1.5 w-1.5 rounded-full border border-violet" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex items-center gap-4 border-t border-white/[0.05] pt-2.5 text-[10px] text-ink-400">
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-lime-400" /> Completed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full border border-violet" /> Planned
            </span>
          </div>
        </Card>

        <Card className="p-4">
          <p className="eyebrow">
            {new Date(selected + 'T00:00:00').toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </p>
          {!selectedEntry ||
          (selectedEntry.workouts.length === 0 && selectedEntry.scheduled.length === 0) ? (
            <div className="mt-4">
              <EmptyState
                icon={CalendarDays}
                title="Nothing logged"
                description="Rest day, or an opportunity."
                className="border-0 bg-transparent px-2 py-6"
                action={
                  <Button
                    size="sm"
                    icon={Play}
                    onClick={() => {
                      if (active) {
                        navigate('/workout');
                        return;
                      }
                      startWorkout(user.id);
                      navigate('/workout');
                    }}
                  >
                    Train this day
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {selectedEntry.workouts.map((w) => (
                <Link
                  key={w.id}
                  to={`/history/${w.id}`}
                  className="block rounded-lg border border-lime-400/20 bg-lime-400/[0.05] p-2.5 transition-colors hover:border-lime-400/40"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-lime-300" />
                    <span className="truncate text-xs font-semibold text-white">{w.name}</span>
                  </div>
                  <p className="mt-0.5 pl-5.5 text-[10px] text-ink-400">
                    {formatVolume(workoutVolume(w), settings.unit)} · {w.exercises.length} exercises
                  </p>
                </Link>
              ))}
              {selectedEntry.scheduled.map((s) => (
                <div
                  key={s.id}
                  className={cn(
                    'rounded-lg border p-2.5',
                    s.status === 'completed'
                      ? 'border-white/[0.06] bg-ink-900/40 opacity-70'
                      : 'border-violet/25 bg-violet/[0.06]',
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-violet" />
                    <span className="truncate text-xs font-semibold text-white">{s.name}</span>
                    <Badge
                      tone={s.status === 'completed' ? 'neutral' : 'violet'}
                      className="ml-auto"
                    >
                      {s.status}
                    </Badge>
                  </div>
                  {s.status === 'scheduled' && (
                    <div className="mt-2 flex gap-1.5">
                      <Button
                        size="sm"
                        icon={Play}
                        onClick={() => {
                          if (active) {
                            toast('Finish your current session first.', 'error');
                            navigate('/workout');
                            return;
                          }
                          startWorkout(user.id, {
                            routineId: s.routineId,
                            scheduleId: s.id,
                            name: s.name,
                          });
                          navigate('/workout');
                        }}
                      >
                        Start
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={XCircle}
                        onClick={() => {
                          skipScheduled(s.id);
                          toast('Marked as skipped', 'info');
                        }}
                      >
                        Skip
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

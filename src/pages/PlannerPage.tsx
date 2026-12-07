import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Dumbbell,
  Play,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button, IconButton } from '@/components/ui/Button';
import { Badge, Card, EmptyState, SectionHeader } from '@/components/ui/Card';
import { Field, Input, Select } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import {
  repeatWeek,
  routinesFor,
  scheduleWorkout,
  skipScheduled,
  unschedule,
  weekSchedule,
} from '@/lib/data/routines';
import { activeWorkout, startWorkout } from '@/lib/data/workouts';
import { addDays, cn, startOfWeek, toDateKey } from '@/lib/utils';
import type { Routine } from '@/lib/types';

export default function PlannerPage() {
  const { user, toast } = useApp();
  const navigate = useNavigate();
  const [weekOffset, setWeekOffset] = useState(0);
  const [modal, setModal] = useState<{ date: string; routineId?: string } | null>(null);
  if (!user) return null;

  const weekStart = useMemo(() => {
    const base = startOfWeek(new Date());
    return addDays(base, weekOffset * 7);
  }, [weekOffset]);

  const routines = routinesFor(user.id);
  const rows = weekSchedule(user.id, weekStart);
  const active = activeWorkout(user.id);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const todayKey = toDateKey();
  const planned = rows.filter((r) => r.status === 'scheduled').length;

  function startScheduled(scheduleId: string, routineId: string | null, name: string) {
    if (active) {
      toast('Finish your current session first.', 'error');
      navigate('/workout');
      return;
    }
    if (!routineId) {
      startWorkout(user!.id, { name, scheduleId });
      navigate('/workout');
      return;
    }
    startWorkout(user!.id, { routineId, scheduleId, name });
    navigate('/workout');
  }

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Programming</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Workout planner
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            {planned === 0
              ? 'Nothing scheduled yet — map out your week.'
              : `${planned} session${planned === 1 ? '' : 's'} scheduled this week.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-white/[0.08] bg-ink-900/70">
            <IconButton
              icon={ChevronLeft}
              label="Previous week"
              onClick={() => setWeekOffset((w) => w - 1)}
            />
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              className="px-2 py-1.5 text-[11px] font-medium text-ink-200 hover:text-white"
            >
              {weekOffset === 0 ? 'This week' : 'Back to this week'}
            </button>
            <IconButton
              icon={ChevronRight}
              label="Next week"
              onClick={() => setWeekOffset((w) => w + 1)}
            />
          </div>
          <Button
            variant="secondary"
            icon={Copy}
            onClick={() => {
              const nextWeek = addDays(weekStart, 7);
              const before = weekSchedule(user.id, nextWeek).length;
              repeatWeek(user.id, weekStart, nextWeek);
              const after = weekSchedule(user.id, nextWeek).length;
              toast(
                after > before
                  ? `Copied ${after - before} session${after - before === 1 ? '' : 's'} to next week`
                  : 'Next week is already up to date',
                after > before ? 'success' : 'info',
              );
              setWeekOffset(1);
            }}
          >
            Copy week
          </Button>
          <Button
            icon={CalendarPlus}
            onClick={() => setModal({ date: todayKey })}
            disabled={routines.length === 0}
          >
            Schedule session
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {days.map((day) => {
          const key = toDateKey(day);
          const entries = rows.filter((r) => r.date === key);
          const isToday = key === todayKey;
          return (
            <div
              key={key}
              className={cn(
                'flex min-h-[150px] flex-col rounded-xl border p-2.5 transition-colors',
                isToday
                  ? 'border-lime-400/30 bg-lime-400/[0.04]'
                  : 'border-white/[0.06] bg-ink-850/60',
              )}
            >
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-400">
                    {day.toLocaleDateString('en-US', { weekday: 'short' })}
                  </p>
                  <p
                    className={cn(
                      'font-display text-lg font-semibold leading-none',
                      isToday ? 'text-lime-300' : 'text-white',
                    )}
                  >
                    {day.getDate()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModal({ date: key })}
                  className="grid h-6 w-6 place-items-center rounded-md text-ink-400 transition-colors hover:bg-white/[0.08] hover:text-lime-300"
                  aria-label={`Add session on ${day.toDateString()}`}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex-1 space-y-1.5">
                {entries.length === 0 && <p className="px-1 py-2 text-[10px] text-ink-500">Rest</p>}
                {entries.map((entry) => {
                  const routine = routines.find((r) => r.id === entry.routineId);
                  return (
                    <div
                      key={entry.id}
                      className={cn(
                        'group relative rounded-lg border p-2',
                        entry.status === 'completed'
                          ? 'border-lime-400/25 bg-lime-400/[0.06]'
                          : entry.status === 'skipped'
                            ? 'border-white/[0.05] bg-ink-900/40 opacity-60'
                            : 'border-white/[0.08] bg-ink-900/70',
                      )}
                    >
                      <span
                        className="absolute left-0 top-2 h-[calc(100%-16px)] w-0.5 rounded-full"
                        style={{ background: routine?.color ?? '#556069' }}
                        aria-hidden
                      />
                      <p className="pl-1.5 text-[11px] font-semibold leading-tight text-white">
                        {entry.name}
                      </p>
                      <p className="pl-1.5 text-[9px] uppercase tracking-[0.1em] text-ink-400">
                        {routine ? `${routine.exercises.length} exercises` : 'Custom'}
                      </p>
                      <div className="mt-1.5 flex items-center gap-1 pl-1">
                        {entry.status === 'scheduled' && (
                          <>
                            <button
                              type="button"
                              onClick={() => startScheduled(entry.id, entry.routineId, entry.name)}
                              className="flex items-center gap-0.5 rounded bg-lime-400 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-ink-950 hover:bg-lime-300"
                            >
                              <Play className="h-2.5 w-2.5" /> Start
                            </button>
                            <button
                              type="button"
                              onClick={() => skipScheduled(entry.id)}
                              className="rounded p-0.5 text-ink-400 hover:text-ember"
                              aria-label="Skip session"
                            >
                              <XCircle className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => unschedule(entry.id)}
                              className="rounded p-0.5 text-ink-400 hover:text-ember"
                              aria-label="Remove session"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </>
                        )}
                        {entry.status === 'completed' && (
                          <span className="flex items-center gap-0.5 text-[9px] font-semibold uppercase text-lime-300">
                            <CheckCircle2 className="h-2.5 w-2.5" /> Done
                          </span>
                        )}
                        {entry.status === 'skipped' && (
                          <span className="text-[9px] uppercase text-ink-500">Skipped</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="Your routines"
          subtitle="Tap schedule to drop a routine into the week"
          icon={Dumbbell}
          action={
            <Button size="sm" variant="secondary" onClick={() => navigate('/routines')}>
              Manage
            </Button>
          }
        />
        {routines.length === 0 ? (
          <EmptyState
            icon={Dumbbell}
            title="No routines yet"
            description="Create a routine once, then schedule it all month."
            action={
              <Button size="sm" onClick={() => navigate('/routines')}>
                Create routine
              </Button>
            }
          />
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {routines.map((r) => (
              <div
                key={r.id}
                className="flex items-center gap-3 rounded-lg border border-white/[0.06] bg-ink-900/40 p-3"
              >
                <span className="h-8 w-1 rounded-full" style={{ background: r.color }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-white">{r.name}</p>
                  <p className="text-[10px] text-ink-400">
                    {r.exercises.length} exercises ·{' '}
                    {r.exercises.reduce((a, e) => a + e.targetSets, 0)} sets
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setModal({ date: todayKey, routineId: r.id })}
                >
                  Schedule
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ScheduleModal
        open={Boolean(modal)}
        date={modal?.date ?? todayKey}
        routineId={modal?.routineId}
        routines={routines}
        onClose={() => setModal(null)}
        onSave={(date, routineId) => {
          scheduleWorkout(user.id, date, routineId);
          toast('Session scheduled');
          setModal(null);
        }}
      />
    </div>
  );
}

function ScheduleModal({
  open,
  date,
  routineId,
  routines,
  onClose,
  onSave,
}: {
  open: boolean;
  date: string;
  routineId?: string;
  routines: Routine[];
  onClose: () => void;
  onSave: (date: string, routineId: string) => void;
}) {
  const [selectedDate, setSelectedDate] = useState(date);
  const [selectedRoutine, setSelectedRoutine] = useState(routineId ?? routines[0]?.id ?? '');

  // Keep local state aligned when the modal is reopened with new props.
  const [seed, setSeed] = useState(`${date}:${routineId}`);
  if (seed !== `${date}:${routineId}`) {
    setSeed(`${date}:${routineId}`);
    setSelectedDate(date);
    setSelectedRoutine(routineId ?? routines[0]?.id ?? '');
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Schedule a session"
      description="Pick a routine and the day it lands on."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!selectedRoutine || !selectedDate}
            onClick={() => onSave(selectedDate, selectedRoutine)}
          >
            Add to schedule
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Date">
          <Input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </Field>
        <Field label="Routine">
          <Select value={selectedRoutine} onChange={(e) => setSelectedRoutine(e.target.value)}>
            {routines.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} — {r.exercises.length} exercises
              </option>
            ))}
          </Select>
        </Field>
        {selectedRoutine && (
          <div className="rounded-lg border border-white/[0.06] bg-ink-900/50 p-3">
            <p className="text-[10px] uppercase tracking-[0.14em] text-ink-500">Session preview</p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {routines
                .find((r) => r.id === selectedRoutine)
                ?.exercises.map((e) => (
                  <Badge key={e.id}>{e.name}</Badge>
                ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

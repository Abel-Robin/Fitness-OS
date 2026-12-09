import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarRange, Layers, Plus, RefreshCw, Trash2, Trophy } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '@/app/AppContext';
import { Button } from '@/components/ui/Button';
import { Badge, Card, EmptyState, SectionHeader } from '@/components/ui/Card';
import { Field, Input, Select } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { routinesFor } from '@/lib/data/routines';
import {
  createProgram,
  deleteProgram,
  programSessions,
  programWeeks,
  programsFor,
  scheduleProgram,
  syncProgramCompletion,
} from '@/lib/data/programs';
import { PROGRESSION_LABEL } from '@/lib/program';
import { prettyDate, toDateKey } from '@/lib/utils';
import type { ProgressionRule } from '@/lib/types';

export default function ProgramsPage() {
  const { user, settings, toast } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('Strength block');
  const [weeks, setWeeks] = useState(4);
  const [routineId, setRoutineId] = useState('');
  const [kind, setKind] = useState<ProgressionRule['kind']>('linear_percent');
  const [percent, setPercent] = useState(5);
  const [increment, setIncrement] = useState(2.5);
  const [deloadWeek, setDeloadWeek] = useState<string>('4');
  const [startDate, setStartDate] = useState(toDateKey());
  const [trainingDays, setTrainingDays] = useState<number[]>([1, 3, 5]);
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  const routines = routinesFor(user.id);
  const programs = programsFor(user.id);

  function progression(): ProgressionRule {
    switch (kind) {
      case 'linear_absolute':
        return { kind, incrementKg: increment };
      case 'add_reps_then_load':
        return { kind, maxReps: 12, incrementKg: increment };
      case 'percent_wave':
        return { kind, percent };
      case 'rpe_target':
        return { kind, startRpe: 7, step: 0.5 };
      default:
        return { kind: 'linear_percent', percent };
    }
  }

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Programming</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Training blocks
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            3–12 week blocks with one progression rule and an optional deload.
          </p>
        </div>
        <Button icon={Plus} onClick={() => setOpen(true)} disabled={!routines.length}>
          New block
        </Button>
      </div>

      {programs.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No training blocks yet"
          description={
            routines.length
              ? 'Build a block from one of your routines to plan weeks ahead.'
              : 'Create a routine first — a block schedules that routine across several weeks.'
          }
          action={
            routines.length ? (
              <Button onClick={() => setOpen(true)}>Create a block</Button>
            ) : (
              <Link to="/routines">
                <Button>Go to routines</Button>
              </Link>
            )
          }
        />
      ) : (
        <div className="space-y-3">
          {programs.map((program) => {
            const weeksPlan = programWeeks(program);
            const sessions = programSessions(program.id);
            const completed = sessions.filter((s) => s.status === 'completed').length;
            return (
              <Card key={program.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-white">{program.name}</h2>
                      <Badge tone="violet">{program.weeks} weeks</Badge>
                      <Badge>{PROGRESSION_LABEL[program.progression.kind]}</Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-400">
                      Started {prettyDate(program.startDate + 'T00:00:00')} · {completed}/
                      {sessions.length} sessions completed
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={RefreshCw}
                      onClick={() => {
                        const offsets = trainingDays.length ? trainingDays : [1, 3, 5];
                        const created = scheduleProgram(program, offsets);
                        toast(`${created.length} sessions scheduled`);
                      }}
                    >
                      Fill schedule
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Trophy}
                      onClick={() => {
                        const xp = syncProgramCompletion(user.id, program.id);
                        toast(
                          xp > 0
                            ? `Block complete · +${xp} XP`
                            : 'All sessions must be completed first',
                          xp > 0 ? 'success' : 'info',
                        );
                      }}
                    >
                      Award
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      icon={Trash2}
                      aria-label={`Delete ${program.name}`}
                      onClick={() => {
                        deleteProgram(program.id);
                        toast('Block deleted — completed history kept', 'info');
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[420px] text-left text-[11px]">
                    <thead>
                      <tr className="text-[9px] uppercase tracking-[0.1em] text-ink-500">
                        <th className="pb-1 pr-2 font-medium">Week</th>
                        <th className="pb-1 pr-2 font-medium">Load ×</th>
                        <th className="pb-1 pr-2 font-medium">Load +kg</th>
                        <th className="pb-1 pr-2 font-medium">Reps +</th>
                        <th className="pb-1 pr-2 font-medium">RPE</th>
                        <th className="pb-1 font-medium">Sets</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04] text-ink-300">
                      {weeksPlan.map((week) => (
                        <tr key={week.week} className={week.deload ? 'text-amber-200' : ''}>
                          <td className="py-1 pr-2 font-mono">{week.week}</td>
                          <td className="py-1 pr-2 font-mono">{week.loadMultiplier}×</td>
                          <td className="py-1 pr-2 font-mono">+{week.loadDeltaKg}</td>
                          <td className="py-1 pr-2 font-mono">+{week.repsDelta}</td>
                          <td className="py-1 pr-2 font-mono">{week.targetRpe}</td>
                          <td className="py-1 font-mono">
                            {week.deload ? '60% (deload)' : '100%'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New training block"
        description="Editing a block with completed sessions asks before regenerating future weeks."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={busy}
              disabled={!routineId}
              onClick={() => {
                setBusy(true);
                try {
                  const program = createProgram(user.id, {
                    name,
                    weeks,
                    routineId,
                    progression: progression(),
                    deloadWeek: deloadWeek ? Number(deloadWeek) : null,
                    startDate,
                  });
                  scheduleProgram(program, trainingDays.length ? trainingDays : [1, 3, 5]);
                  toast('Block created and schedule filled');
                  setOpen(false);
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Could not create the block', 'error');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Create block
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Block name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Routine">
              <Select
                value={routineId}
                onChange={(e) => setRoutineId(e.target.value)}
                aria-label="Routine"
              >
                <option value="">Choose a routine…</option>
                {routines.map((routine) => (
                  <option key={routine.id} value={routine.id}>
                    {routine.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Weeks (3–12)">
              <Input
                type="number"
                min={3}
                max={12}
                value={weeks}
                onChange={(e) => setWeeks(Math.min(12, Math.max(3, Number(e.target.value) || 4)))}
              />
            </Field>
            <Field label="Progression">
              <Select
                value={kind}
                onChange={(e) => setKind(e.target.value as ProgressionRule['kind'])}
                aria-label="Progression rule"
              >
                {Object.entries(PROGRESSION_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label={
                kind === 'linear_absolute' || kind === 'add_reps_then_load'
                  ? 'Increment (kg)'
                  : 'Percent per step'
              }
            >
              <Input
                type="number"
                min={0.5}
                step={0.5}
                value={
                  kind === 'linear_absolute' || kind === 'add_reps_then_load' ? increment : percent
                }
                onChange={(e) => {
                  const value = Number(e.target.value) || 0;
                  if (kind === 'linear_absolute' || kind === 'add_reps_then_load')
                    setIncrement(value);
                  else setPercent(value);
                }}
              />
            </Field>
            <Field label="Deload week (optional)">
              <Select value={deloadWeek} onChange={(e) => setDeloadWeek(e.target.value)}>
                <option value="">No deload</option>
                {Array.from({ length: weeks }, (_, i) => i + 1).map((week) => (
                  <option key={week} value={String(week)}>
                    Week {week}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Start date">
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
          </div>
          <div>
            <p className="label">Training days</p>
            <div className="flex flex-wrap gap-1">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label, i) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={trainingDays.includes(i)}
                  onClick={() =>
                    setTrainingDays((prev) =>
                      prev.includes(i) ? prev.filter((d) => d !== i) : [...prev, i].sort(),
                    )
                  }
                  className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                    trainingDays.includes(i)
                      ? 'border-lime-400/40 bg-lime-400/10 text-lime-300'
                      : 'border-white/[0.08] text-ink-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <p className="text-[10px] text-ink-500">
            Deload reduces prescribed sets by 40% in the planner only. Completed history is never
            rewritten.
          </p>
        </div>
      </Modal>

      <Card className="p-4">
        <SectionHeader
          title="Week view"
          subtitle={`Week boundaries follow your ${settings.weekStart} setting`}
          icon={CalendarRange}
          action={
            <Link to="/calendar" className="text-[11px] text-lime-300">
              Calendar
            </Link>
          }
        />
        <p className="text-[11px] text-ink-500">
          Program sessions appear on the calendar and dashboard like any other planned session.
        </p>
      </Card>
    </div>
  );
}

import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  Dumbbell,
  Layers,
  RotateCcw,
  StickyNote,
  Trophy,
  Weight,
  Zap,
  Printer,
  Tags,
} from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button } from '@/components/ui/Button';
import { Badge, Card, EmptyState, StatCard } from '@/components/ui/Card';
import { Field, Input } from '@/components/ui/Input';
import { getWorkout, repeatWorkout, setWorkoutTags } from '@/lib/data/workouts';
import { printSheetModel } from '@/lib/printSheet';
import { formatDateIntl } from '@/lib/week';
import { formatTempo } from '@/lib/prescriptions';
import { filterBy } from '@/lib/store';
import {
  completedReps,
  completedSets,
  workoutDurationSec,
  workoutVolume,
} from '@/lib/data/analytics';
import { formatDuration, formatVolume, formatWeight, prettyDate } from '@/lib/utils';

export default function WorkoutDetailPage() {
  const { id } = useParams();
  const { user, settings, toast } = useApp();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [tagDraft, setTagDraft] = useState('');
  if (!user) return null;

  const workout = id ? getWorkout(id) : undefined;
  if (!workout || workout.userId !== user.id) {
    return (
      <EmptyState
        icon={Dumbbell}
        title="Session not found"
        description="This workout may have been deleted or belongs to another account."
        action={
          <Button onClick={() => navigate('/history')} icon={ArrowLeft}>
            Back to history
          </Button>
        }
      />
    );
  }

  const prs = filterBy('records', (r) => r.workoutId === workout.id);
  const volume = workoutVolume(workout);
  const sets = completedSets(workout);
  const sheet = printSheetModel(workout, formatDateIntl(new Date(), settings.dateFormat));

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/history"
          className="flex items-center gap-1.5 text-xs text-ink-400 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to history
        </Link>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="ghost"
            icon={Printer}
            onClick={() => window.print()}
            aria-label="Print workout sheet"
          >
            Print
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={RotateCcw}
            onClick={() => {
              repeatWorkout(user.id, workout.id);
              toast('Workout loaded — same exercises and loads, ready to log.');
              navigate('/workout');
            }}
          >
            Repeat workout
          </Button>
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="lime">{workout.status === 'completed' ? 'Completed' : workout.status}</Badge>
          <span className="flex items-center gap-1 text-[11px] text-ink-400">
            <CalendarDays className="h-3.5 w-3.5" />
            {prettyDate(workout.endedAt ?? workout.startedAt, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </span>
        </div>
        <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white">
          {workout.name}
        </h1>
        {workout.summary && (
          <p className="mt-1 text-sm text-ink-400">
            +{workout.summary.xpEarned} XP · {workout.summary.prCount} personal records
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Volume"
          value={formatVolume(volume, settings.unit)}
          icon={Weight}
          tone="accent"
        />
        <StatCard
          label="Duration"
          value={formatDuration(workoutDurationSec(workout))}
          icon={Clock}
        />
        <StatCard
          label="Sets"
          value={`${sets}`}
          unit={`/ ${workout.exercises.reduce((a, e) => a + e.sets.length, 0)}`}
          icon={Layers}
        />
        <StatCard label="Reps" value={completedReps(workout)} icon={Zap} />
      </div>

      {prs.length > 0 && (
        <Card className="border-lime-400/20 bg-lime-400/[0.04] p-4">
          <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-lime-300">
            <Trophy className="h-3.5 w-3.5" /> Records set in this session
          </p>
          <div className="flex flex-wrap gap-1.5">
            {prs.map((pr) => (
              <Badge key={pr.id} tone="lime">
                {pr.exerciseName} ·{' '}
                {pr.type === 'weight' ? formatWeight(pr.value, settings.unit) : pr.value}
              </Badge>
            ))}
          </div>
        </Card>
      )}

      <Card className="p-4">
        <p className="label flex items-center gap-1.5">
          <Tags className="h-3 w-3" /> Session tags
        </p>
        <div className="flex flex-wrap gap-1.5">
          {(workout.tags ?? []).map((tag) => (
            <Badge key={tag} tone="violet">
              {tag}
            </Badge>
          ))}
          {(workout.tags ?? []).length === 0 && (
            <span className="text-xs text-ink-500">No tags yet.</span>
          )}
        </div>
        <div className="mt-2 flex gap-2">
          <Input
            value={tagDraft}
            onChange={(e) => setTagDraft(e.target.value)}
            placeholder="e.g. heavy, push, deload"
            aria-label="Session tags, comma separated"
          />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setWorkoutTags(workout.id, tagDraft);
              setTagDraft('');
              toast('Tags saved');
            }}
          >
            Save tags
          </Button>
        </div>
      </Card>

      <div className="space-y-2">
        {workout.exercises.map((ex, index) => {
          const exVolume = ex.sets.reduce((a, s) => a + (s.completed ? s.weight * s.reps : 0), 0);
          const open = expanded === ex.id;
          return (
            <Card key={ex.id} className="overflow-hidden">
              <button
                type="button"
                onClick={() => setExpanded(open ? null : ex.id)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[0.05] font-mono text-[11px] text-ink-300">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{ex.name}</p>
                  <p className="text-[11px] text-ink-400">
                    {ex.sets.filter((s) => s.completed).length} sets ·{' '}
                    {formatVolume(exVolume, settings.unit)}
                  </p>
                </div>
                <Badge>{ex.muscleGroup}</Badge>
              </button>
              {(open || workout.exercises.length <= 4) && (
                <div className="border-t border-white/[0.05] px-4 py-2.5">
                  <div className="grid grid-cols-[40px_1fr_1fr_1fr] gap-2 pb-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-ink-500">
                    <span>Set</span>
                    <span className="text-center">{settings.unit}</span>
                    <span className="text-center">Reps</span>
                    <span className="text-center">Volume</span>
                  </div>
                  {ex.sets.map((s, i) => (
                    <div
                      key={s.id}
                      className={`grid grid-cols-[40px_1fr_1fr_1fr] gap-2 py-1 text-xs ${
                        s.completed ? 'text-ink-100' : 'text-ink-500 line-through'
                      }`}
                    >
                      <span className="font-mono text-[11px]">
                        {s.type === 'warmup' ? 'W' : i + 1}
                      </span>
                      <span className="text-center font-mono">
                        {s.weight ? formatWeight(s.weight, settings.unit) : '—'}
                      </span>
                      <span className="text-center font-mono">{s.reps || '—'}</span>
                      <span className="text-center font-mono">
                        {s.weight && s.reps ? Math.round(s.weight * s.reps) : '—'}
                      </span>
                    </div>
                  ))}
                  {ex.sets.some(
                    (s) => s.tempo || s.targetRpe !== undefined || s.restSec !== undefined,
                  ) && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {ex.sets.map((s, i) =>
                        s.tempo || s.targetRpe !== undefined || s.restSec !== undefined ? (
                          <Badge key={s.id}>
                            Set {i + 1}
                            {s.tempo ? ` · ${formatTempo(s.tempo)}` : ''}
                            {s.targetRpe !== undefined ? ` · RPE ${s.targetRpe}` : ''}
                            {s.restSec !== undefined ? ` · rest ${s.restSec}s` : ''}
                          </Badge>
                        ) : null,
                      )}
                    </div>
                  )}
                  {ex.notes && (
                    <p className="mt-2 flex gap-1.5 rounded-md bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-300">
                      <StickyNote className="mt-0.5 h-3 w-3 shrink-0 text-ink-500" />
                      {ex.notes}
                    </p>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {workout.notes && (
        <Card className="p-4">
          <p className="label flex items-center gap-1.5">
            <StickyNote className="h-3 w-3" /> Session notes
          </p>
          <p className="text-sm leading-relaxed text-ink-200">{workout.notes}</p>
        </Card>
      )}

      <div className="print-sheet" aria-hidden>
        <h1>{sheet.title}</h1>
        <p className="print-meta">
          {sheet.date} · {sheet.totalSets} sets
        </p>
        <table>
          <thead>
            <tr>
              <th>Exercise</th>
              <th>Set</th>
              <th>Target reps</th>
              <th>Tempo</th>
              <th>Target RPE</th>
              <th>Reps</th>
              <th>Weight</th>
            </tr>
          </thead>
          <tbody>
            {sheet.exercises.flatMap((exercise) =>
              exercise.rows.map((row) => (
                <tr key={`${exercise.name}-${row.setNumber}`}>
                  <td>{row.setNumber === 1 ? exercise.name : ''}</td>
                  <td>{row.setNumber}</td>
                  <td>{row.targetReps}</td>
                  <td>{row.tempo}</td>
                  <td>{row.targetRpe}</td>
                  <td className="blank" />
                  <td className="blank" />
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

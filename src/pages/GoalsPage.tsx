import { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, Check, Pencil, Plus, Target, Trash2, TrendingUp } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { ProjectionLine } from '@/components/goals/ProjectionLine';
import { Button, IconButton } from '@/components/ui/Button';
import { Badge, Card, EmptyState, Progress, StatCard } from '@/components/ui/Card';
import { Field, Input, Select } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import {
  createGoal,
  deleteGoal,
  goalProgress,
  goalTypeLabel,
  syncGoals,
  updateGoal,
} from '@/lib/data/gamification';
import { allExercises } from '@/lib/data/exercises';
import { filterBy } from '@/lib/store';
import { cn, formatNumber, pct, prettyDate, toDateKey } from '@/lib/utils';
import type { Goal, GoalPeriod, GoalType } from '@/lib/types';

const GOAL_TYPES: { value: GoalType; label: string; unit: string; placeholder: number }[] = [
  { value: 'workouts', label: 'Complete workouts', unit: 'sessions', placeholder: 12 },
  { value: 'volume', label: 'Move total volume', unit: 'kg', placeholder: 50000 },
  { value: 'duration', label: 'Train for minutes', unit: 'minutes', placeholder: 600 },
  { value: 'exercise_sets', label: 'Sets on an exercise', unit: 'sets', placeholder: 30 },
];

export default function GoalsPage() {
  const { user, settings, toast } = useApp();
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Goal | null>(null);
  const [form, setForm] = useState<{
    type: GoalType;
    title: string;
    target: string;
    period: GoalPeriod;
    exerciseId: string;
  }>({ type: 'workouts', title: '', target: '', period: 'month', exerciseId: '' });
  if (!user) return null;

  useEffect(() => {
    syncGoals(user.id);
  }, [user.id]);

  const goals = filterBy('goals', (g) => g.userId === user.id);
  const active = goals.filter((g) => g.status === 'active');
  const completed = goals.filter((g) => g.status === 'completed');
  const exercises = useMemo(() => allExercises(user.id), [user.id]);

  function openCreate() {
    setEditing(null);
    setForm({ type: 'workouts', title: '', target: '', period: 'month', exerciseId: '' });
    setModal(true);
  }

  function openEdit(goal: Goal) {
    setEditing(goal);
    setForm({
      type: goal.type,
      title: goal.title,
      target: String(goal.target),
      period: goal.period,
      exerciseId: goal.exerciseId ?? '',
    });
    setModal(true);
  }

  function save() {
    const typeMeta = GOAL_TYPES.find((t) => t.value === form.type)!;
    const target = Number(form.target);
    if (!Number.isFinite(target) || target <= 0) {
      toast('Enter a target greater than zero.', 'error');
      return;
    }
    const title = form.title.trim() || `${typeMeta.label} ${formatNumber(target)} ${typeMeta.unit}`;
    if (editing) {
      updateGoal(editing.id, {
        type: form.type,
        title,
        target,
        unit: typeMeta.unit,
        period: form.period,
        exerciseId: form.type === 'exercise_sets' ? form.exerciseId || undefined : undefined,
      });
      syncGoals(user!.id);
      toast('Goal updated');
    } else {
      createGoal({
        userId: user!.id,
        type: form.type,
        title,
        target,
        unit: typeMeta.unit,
        period: form.period,
        exerciseId: form.type === 'exercise_sets' ? form.exerciseId || undefined : undefined,
        startDate: toDateKey(),
        endDate: null,
      });
      toast('Goal created');
    }
    setModal(false);
  }

  const typeMeta = GOAL_TYPES.find((t) => t.value === form.type)!;

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Direction</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">Goals</h1>
          <p className="mt-1 text-sm text-ink-400">
            Targets update automatically as you log sessions.
          </p>
        </div>
        <Button icon={Plus} onClick={openCreate}>
          New goal
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Active goals" value={active.length} icon={Target} tone="accent" />
        <StatCard label="Completed" value={completed.length} icon={Check} />
        <StatCard
          label="On track"
          value={active.filter((g) => pct(goalProgress(user.id, g), g.target) >= 50).length}
          icon={TrendingUp}
        />
        <StatCard
          label="This month"
          value={active.filter((g) => g.period === 'month').length}
          icon={CalendarCheck}
        />
      </div>

      {active.length === 0 && completed.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No goals yet"
          description="Set a target you can measure — sessions per week, monthly volume, or sets on a lift."
          action={
            <Button icon={Plus} onClick={openCreate}>
              Create your first goal
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {active.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">
                In progress
              </h2>
              {active.map((goal) => {
                const progress = goalProgress(user.id, goal);
                const percent = pct(progress, goal.target);
                return (
                  <Card key={goal.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-white">{goal.title}</h3>
                          <Badge tone="lime">{goal.period}</Badge>
                          <Badge>{goalTypeLabel(goal.type)}</Badge>
                        </div>
                        <p className="mt-0.5 text-[11px] text-ink-400">
                          Started {prettyDate(goal.createdAt)} · target {formatNumber(goal.target)}{' '}
                          {goal.unit}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <IconButton
                          icon={Pencil}
                          label="Edit goal"
                          onClick={() => openEdit(goal)}
                        />
                        <IconButton
                          icon={Trash2}
                          label="Delete goal"
                          onClick={() => setConfirmDelete(goal)}
                        />
                      </div>
                    </div>
                    <div className="mt-3">
                      <Progress value={progress} max={goal.target} height="h-2" />
                      <div className="mt-1.5 flex items-baseline justify-between">
                        <span className="font-mono text-xs text-ink-200">
                          {goal.type === 'volume'
                            ? `${Math.round(progress).toLocaleString()} / ${goal.target.toLocaleString()} kg`
                            : `${formatNumber(progress)} / ${formatNumber(goal.target)} ${goal.unit}`}
                        </span>
                        <span className="font-mono text-xs font-semibold text-lime-300">
                          {Math.round(percent)}%
                        </span>
                      </div>
                      <ProjectionLine goal={goal} />
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {completed.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">
                Completed
              </h2>
              {completed.map((goal) => (
                <Card key={goal.id} className="flex items-center gap-3 p-3.5">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-lime-400/12 text-lime-300">
                    <Check className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">{goal.title}</p>
                    <p className="text-[11px] text-ink-400">
                      Completed {goal.completedAt ? prettyDate(goal.completedAt) : ''} ·{' '}
                      {formatNumber(goal.target)} {goal.unit}
                    </p>
                  </div>
                  <IconButton
                    icon={Trash2}
                    label="Delete goal"
                    onClick={() => setConfirmDelete(goal)}
                  />
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={editing ? 'Edit goal' : 'New goal'}
        description="Progress is calculated from your logged workouts."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModal(false)}>
              Cancel
            </Button>
            <Button onClick={save}>{editing ? 'Save goal' : 'Create goal'}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Goal type">
            <Select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as GoalType })}
            >
              {GOAL_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          </Field>
          {form.type === 'exercise_sets' && (
            <Field label="Exercise">
              <Select
                value={form.exerciseId}
                onChange={(e) => setForm({ ...form, exerciseId: e.target.value })}
              >
                <option value="">Any exercise</option>
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Target (${typeMeta.unit})`}>
              <Input
                type="number"
                min={1}
                value={form.target}
                onChange={(e) => setForm({ ...form, target: e.target.value })}
                placeholder={String(typeMeta.placeholder)}
              />
            </Field>
            <Field label="Period">
              <Select
                value={form.period}
                onChange={(e) => setForm({ ...form, period: e.target.value as GoalPeriod })}
              >
                <option value="week">This week</option>
                <option value="month">This month</option>
                <option value="all">All time</option>
              </Select>
            </Field>
          </div>
          <Field label="Title" hint="Optional — we'll generate one if left blank.">
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Move 60 tonnes in March"
            />
          </Field>
          <div
            className={cn(
              'rounded-lg border border-white/[0.06] bg-ink-900/50 px-3 py-2 text-[11px] text-ink-400',
            )}
          >
            Goals in progress are evaluated the moment a workout is completed. Completing one awards{' '}
            <span className="text-lime-300">120 XP</span>.
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Delete goal?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (confirmDelete) deleteGoal(confirmDelete.id);
                setConfirmDelete(null);
                toast('Goal deleted', 'info');
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-300">{confirmDelete?.title}</p>
      </Modal>
    </div>
  );
}

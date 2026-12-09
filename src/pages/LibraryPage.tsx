import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Dumbbell,
  Info,
  Plus,
  Play,
  Search,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button } from '@/components/ui/Button';
import { Badge, Card, EmptyState } from '@/components/ui/Card';
import { Field, Input, Select, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { allExercises, searchExercises } from '@/lib/data/exercises';
import { activeEquipmentProfile, activeEquipmentTags } from '@/lib/data/settings';
import { exerciseAvailable } from '@/lib/equipment';
import { createCustomExercise, deleteCustomExercise } from '@/lib/data/customExercises';
import { activeWorkout, addExercise, bestPr, startWorkout } from '@/lib/data/workouts';
import { lastPerformance } from '@/lib/data/analytics';
import {
  EQUIPMENT,
  MUSCLE_GROUPS,
  type Exercise,
  type MuscleGroup,
  type Equipment,
  type Difficulty,
} from '@/lib/types';
import { cn, formatWeight, timeAgo } from '@/lib/utils';

export default function LibraryPage() {
  const { user, settings, toast } = useApp();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('All');
  const [equipment, setEquipment] = useState('All');
  const [difficulty, setDifficulty] = useState('All');
  const [customOnly, setCustomOnly] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);
  const [detail, setDetail] = useState<Exercise | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    muscleGroup: 'Chest' as MuscleGroup,
    equipment: 'Barbell' as Equipment,
    difficulty: 'Beginner' as Difficulty,
    instructions: '',
  });
  if (!user) return null;

  const all = allExercises(user.id);
  const profile = activeEquipmentProfile(user.id);
  const equipmentTags = activeEquipmentTags(user.id);
  const results = useMemo(() => {
    const found = searchExercises(user.id, { query, group, equipment, difficulty, customOnly });
    return onlyMine ? found.filter((ex) => exerciseAvailable(ex, equipmentTags)) : found;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, group, equipment, difficulty, customOnly, onlyMine, user.id]);

  const active = activeWorkout(user.id);
  const customCount = all.filter((e) => e.isCustom && e.ownerId === user.id).length;

  function addToSession(ex: Exercise) {
    if (active) {
      addExercise(active.id, ex);
      toast(`${ex.name} added to your session`);
      navigate('/workout');
      return;
    }
    startWorkout(user!.id, { exercises: [{ exercise: ex, sets: 3, reps: 10 }] });
    navigate('/workout');
  }

  const pr = detail ? bestPr(user.id, detail.id, 'weight') : undefined;
  const last = detail ? lastPerformance(user.id, detail.id) : null;

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Reference</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Exercise library
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            {all.length} movements across 12 muscle groups · {customCount} custom
          </p>
        </div>
        <Button icon={Plus} variant="secondary" onClick={() => setCreateOpen(true)}>
          New custom exercise
        </Button>
      </div>

      <Card className="p-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, muscle or equipment…"
              className="pl-9"
            />
          </div>
          <Select
            value={equipment}
            onChange={(e) => setEquipment(e.target.value)}
            className="sm:w-44"
          >
            <option value="All">All equipment</option>
            {EQUIPMENT.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </Select>
          <Select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="sm:w-40"
          >
            <option value="All">All levels</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </Select>
        </div>

        <div className="no-scrollbar mt-2.5 flex items-center gap-1 overflow-x-auto pb-1">
          {['All', ...MUSCLE_GROUPS].map((g) => {
            const count = g === 'All' ? all.length : all.filter((e) => e.muscleGroup === g).length;
            return (
              <button
                key={g}
                type="button"
                onClick={() => setGroup(g)}
                className={cn(
                  'shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                  group === g
                    ? 'border-lime-400/50 bg-lime-400/12 text-lime-300'
                    : 'border-white/[0.07] text-ink-300 hover:border-white/[0.16] hover:text-white',
                )}
              >
                {g}
                <span className="ml-1 text-[9px] text-ink-500">{count}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setOnlyMine((v) => !v)}
            aria-pressed={onlyMine}
            title={profile ? `Filter for ${profile.name}` : 'No equipment profile active'}
            className={cn(
              'ml-auto shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
              onlyMine
                ? 'border-lime-400/50 bg-lime-400/12 text-lime-300'
                : 'border-white/[0.07] text-ink-300 hover:text-white',
            )}
          >
            My equipment
          </button>
          <button
            type="button"
            onClick={() => setCustomOnly((v) => !v)}
            className={cn(
              'ml-auto shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
              customOnly
                ? 'border-violet/50 bg-violet/15 text-violet'
                : 'border-white/[0.07] text-ink-300 hover:text-white',
            )}
          >
            Custom only
          </button>
        </div>
      </Card>

      {results.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No exercises found"
          description="Try a different search, clear the filters, or build your own custom movement."
          action={
            <Button variant="secondary" icon={Plus} onClick={() => setCreateOpen(true)}>
              Create custom exercise
            </Button>
          }
        />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {results.map((ex) => {
            const best = bestPr(user.id, ex.id, 'weight');
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => setDetail(ex)}
                className="group surface surface-hover flex items-start gap-3 p-3.5 text-left"
              >
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/[0.05] text-ink-300 group-hover:text-lime-300">
                  <Dumbbell className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-medium text-white">{ex.name}</p>
                    {ex.isCustom && <Badge tone="violet">Custom</Badge>}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-ink-400">
                    {ex.muscleGroup} · {ex.equipment}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <Badge
                      tone={
                        ex.difficulty === 'Advanced'
                          ? 'ember'
                          : ex.difficulty === 'Intermediate'
                            ? 'sky'
                            : 'neutral'
                      }
                    >
                      {ex.difficulty}
                    </Badge>
                    {best && (
                      <span className="flex items-center gap-1 text-[10px] text-lime-300">
                        <Trophy className="h-2.5 w-2.5" />
                        {formatWeight(best.value, settings.unit)}
                      </span>
                    )}
                  </div>
                </div>
                <ArrowRight className="mt-3 h-3.5 w-3.5 shrink-0 text-ink-500 opacity-0 transition-opacity group-hover:opacity-100" />
              </button>
            );
          })}
        </div>
      )}

      {/* Detail */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.name ?? ''}
        description={
          detail ? `${detail.muscleGroup} · ${detail.equipment} · ${detail.difficulty}` : ''
        }
        size="md"
        footer={
          <>
            {detail?.isCustom && detail.ownerId === user.id && (
              <Button
                variant="danger"
                icon={Trash2}
                onClick={() => {
                  deleteCustomExercise(detail.id, user.id);
                  setDetail(null);
                  toast('Custom exercise deleted', 'info');
                }}
              >
                Delete
              </Button>
            )}
            <Button
              icon={active ? Plus : Play}
              onClick={() => {
                if (detail) addToSession(detail);
                setDetail(null);
              }}
            >
              {active ? 'Add to session' : 'Start workout'}
            </Button>
          </>
        }
      >
        {detail && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-white/[0.06] bg-ink-900/50 p-3">
                <p className="text-[10px] uppercase tracking-[0.12em] text-ink-500">Your best</p>
                <p className="mt-1 font-mono text-sm font-semibold text-white">
                  {pr ? formatWeight(pr.value, settings.unit) : '—'}
                </p>
                {pr && (
                  <p className="text-[10px] text-ink-500">
                    {pr.reps} reps · {timeAgo(pr.achievedAt)}
                  </p>
                )}
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-ink-900/50 p-3">
                <p className="text-[10px] uppercase tracking-[0.12em] text-ink-500">Last session</p>
                <p className="mt-1 font-mono text-sm font-semibold text-white">
                  {last ? formatWeight(last.topWeight, settings.unit) : '—'}
                </p>
                {last && (
                  <p className="text-[10px] text-ink-500">
                    {new Date(last.date).toLocaleDateString()}
                  </p>
                )}
              </div>
            </div>

            {detail.secondary.length > 0 && (
              <div>
                <p className="label">Secondary muscles</p>
                <div className="flex flex-wrap gap-1">
                  {detail.secondary.map((s) => (
                    <Badge key={s}>{s}</Badge>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="label">How to perform</p>
              <ol className="space-y-2">
                {detail.instructions.map((step, i) => (
                  <li key={i} className="flex gap-2.5 text-[13px] leading-relaxed text-ink-200">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/[0.06] font-mono text-[10px] text-ink-300">
                      {i + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
            </div>

            {detail.tips && (
              <div className="flex gap-2.5 rounded-lg border border-lime-400/20 bg-lime-400/[0.05] p-3">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-lime-300" />
                <p className="text-xs leading-relaxed text-ink-200">{detail.tips}</p>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Create custom */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New custom exercise"
        description="Add a movement that isn't in the library yet."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (form.name.trim().length < 3) {
                  toast('Name must be at least 3 characters.', 'error');
                  return;
                }
                createCustomExercise(user.id, {
                  name: form.name.trim(),
                  muscleGroup: form.muscleGroup,
                  equipment: form.equipment,
                  difficulty: form.difficulty,
                  instructions: form.instructions
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean),
                });
                toast('Custom exercise created');
                setCreateOpen(false);
                setForm({ ...form, name: '', instructions: '' });
              }}
            >
              Create exercise
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Name">
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Landmine press"
              autoFocus
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Muscle group">
              <Select
                value={form.muscleGroup}
                onChange={(e) => setForm({ ...form, muscleGroup: e.target.value as MuscleGroup })}
              >
                {MUSCLE_GROUPS.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </Select>
            </Field>
            <Field label="Equipment">
              <Select
                value={form.equipment}
                onChange={(e) => setForm({ ...form, equipment: e.target.value as Equipment })}
              >
                {EQUIPMENT.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Difficulty">
            <Select
              value={form.difficulty}
              onChange={(e) => setForm({ ...form, difficulty: e.target.value as Difficulty })}
            >
              {['Beginner', 'Intermediate', 'Advanced'].map((d) => (
                <option key={d}>{d}</option>
              ))}
            </Select>
          </Field>
          <Field label="Form cues" hint="One instruction per line.">
            <Textarea
              value={form.instructions}
              onChange={(e) => setForm({ ...form, instructions: e.target.value })}
              placeholder={'Set up…\nPress…'}
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

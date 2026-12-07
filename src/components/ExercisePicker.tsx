import { useMemo, useState } from 'react';
import { Plus, Search, Sparkles } from 'lucide-react';
import type { Difficulty, Equipment, Exercise, MuscleGroup } from '@/lib/types';
import { EQUIPMENT, MUSCLE_GROUPS } from '@/lib/types';
import { searchExercises, exerciseById } from '@/lib/data/exercises';
import { createCustomExercise } from '@/lib/data/customExercises';
import { useApp } from '@/app/AppContext';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Badge, EmptyState } from './ui/Card';
import { Input, Select, Textarea, Field } from './ui/Input';
import { cn, formatWeight } from '@/lib/utils';
import { lastPerformance } from '@/lib/data/analytics';

export function ExercisePicker({
  open,
  onClose,
  onPick,
  title = 'Add exercise',
  multi = false,
  onPickMany,
}: {
  open: boolean;
  onClose: () => void;
  onPick?: (exercise: Exercise) => void;
  title?: string;
  multi?: boolean;
  onPickMany?: (exercises: Exercise[]) => void;
}) {
  const { user, toast, settings } = useApp();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('All');
  const [equipment, setEquipment] = useState('All');
  const [selected, setSelected] = useState<Exercise[]>([]);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    name: '',
    muscleGroup: 'Chest' as MuscleGroup,
    equipment: 'Barbell' as Equipment,
    difficulty: 'Beginner' as Difficulty,
    instructions: '',
  });

  const results = useMemo(
    () => searchExercises(user?.id ?? null, { query, group, equipment }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query, group, equipment, user?.id],
  );

  function reset() {
    setQuery('');
    setGroup('All');
    setEquipment('All');
    setSelected([]);
    setCreating(false);
  }

  function close() {
    reset();
    onClose();
  }

  function pick(ex: Exercise) {
    if (multi) {
      setSelected((prev) =>
        prev.some((s) => s.id === ex.id) ? prev.filter((s) => s.id !== ex.id) : [...prev, ex],
      );
    } else {
      onPick?.(ex);
      close();
    }
  }

  function saveCustom() {
    if (!user) return;
    if (form.name.trim().length < 3) {
      toast('Give the exercise a name of at least 3 characters.', 'error');
      return;
    }
    const ex = createCustomExercise(user.id, {
      name: form.name.trim(),
      muscleGroup: form.muscleGroup,
      equipment: form.equipment,
      difficulty: form.difficulty,
      instructions: form.instructions
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    toast(`${ex.name} added to your library`);
    setCreating(false);
    setForm({ ...form, name: '', instructions: '' });
    if (multi) setSelected((prev) => [...prev, ex]);
    else {
      onPick?.(ex);
      close();
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      description="Search the full library or add your own movement."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          {multi ? (
            <Button
              disabled={!selected.length}
              onClick={() => {
                onPickMany?.(selected);
                close();
              }}
            >
              Add {selected.length || ''} exercise{selected.length === 1 ? '' : 's'}
            </Button>
          ) : (
            <Button variant="secondary" icon={Plus} onClick={() => setCreating((v) => !v)}>
              {creating ? 'Back to library' : 'Custom exercise'}
            </Button>
          )}
        </>
      }
    >
      {creating ? (
        <div className="space-y-3">
          <Field label="Exercise name">
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Landmine Press"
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
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Equipment">
              <Select
                value={form.equipment}
                onChange={(e) => setForm({ ...form, equipment: e.target.value as Equipment })}
              >
                {EQUIPMENT.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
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
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Form cues" hint="One instruction per line.">
            <Textarea
              value={form.instructions}
              onChange={(e) => setForm({ ...form, instructions: e.target.value })}
              placeholder={'Set up with…\nPress…'}
            />
          </Field>
          <Button className="w-full" onClick={saveCustom}>
            Create exercise
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Bench press, squat, dumbbell…"
              className="pl-9"
              autoFocus
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Select value={group} onChange={(e) => setGroup(e.target.value)}>
              <option value="All">All muscle groups</option>
              {MUSCLE_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>
            <Select value={equipment} onChange={(e) => setEquipment(e.target.value)}>
              <option value="All">All equipment</option>
              {EQUIPMENT.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>
          </div>

          <div className="max-h-[380px] space-y-1 overflow-y-auto pr-1">
            {results.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="No exercises match"
                description="Adjust the filters or create a custom exercise."
              />
            ) : (
              results.map((ex) => {
                const last = user ? lastPerformance(user.id, ex.id) : null;
                const isSel = selected.some((s) => s.id === ex.id);
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => pick(ex)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors',
                      isSel
                        ? 'border-lime-400/40 bg-lime-400/[0.07]'
                        : 'border-transparent hover:border-white/[0.08] hover:bg-white/[0.04]',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-white">{ex.name}</span>
                        {ex.isCustom && <Badge tone="violet">Custom</Badge>}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-ink-400">
                        {ex.muscleGroup} · {ex.equipment} · {ex.difficulty}
                        {last ? ` · last ${formatWeight(last.topWeight, settings.unit)}` : ''}
                      </p>
                    </div>
                    {isSel ? (
                      <Badge tone="lime">Added</Badge>
                    ) : (
                      <Plus className="h-4 w-4 shrink-0 text-ink-400" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

export function useExerciseName(id: string) {
  return exerciseById(id)?.name ?? 'Exercise';
}

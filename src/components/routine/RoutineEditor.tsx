import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { Exercise, MuscleGroup, Routine } from '@/lib/types';
import { useApp } from '@/app/AppContext';
import { Modal } from '@/components/ui/Modal';
import { Button, IconButton } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Card';
import { ExercisePicker } from '@/components/ExercisePicker';
import { createRoutine, updateRoutine } from '@/lib/data/routines';
import { cn, uid } from '@/lib/utils';

const COLORS = ['#a8f21c', '#8b7bff', '#ff5c39', '#3ecbff', '#ffd23f', '#4be3a1', '#ff6fb5'];

interface DraftExercise {
  id: string;
  exerciseId: string;
  name: string;
  muscleGroup: MuscleGroup;
  targetSets: number;
  targetRepsMin: number;
  targetRepsMax: number;
  restSec: number;
  notes: string;
}

export function RoutineEditor({
  open,
  routine,
  onClose,
}: {
  open: boolean;
  routine: Routine | null;
  onClose: () => void;
}) {
  const { user, settings, toast } = useApp();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [rows, setRows] = useState<DraftExercise[]>([]);
  const [picker, setPicker] = useState(false);
  const [seedId, setSeedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const key = routine?.id ?? 'new';
    if (seedId === key) return;
    setSeedId(key);
    setName(routine?.name ?? '');
    setDescription(routine?.description ?? '');
    setColor(routine?.color ?? COLORS[0]);
    setRows(
      routine?.exercises.map((e) => ({
        id: e.id,
        exerciseId: e.exerciseId,
        name: e.name,
        muscleGroup: e.muscleGroup,
        targetSets: e.targetSets,
        targetRepsMin: e.targetRepsMin,
        targetRepsMax: e.targetRepsMax,
        restSec: e.restSec,
        notes: e.notes,
      })) ?? [],
    );
  }, [open, routine, seedId]);

  if (!user) return null;

  function addExercises(exercises: Exercise[]) {
    setRows((prev) => [
      ...prev,
      ...exercises.map((ex) => ({
        id: uid('draft'),
        exerciseId: ex.id,
        name: ex.name,
        muscleGroup: ex.muscleGroup,
        targetSets: 3,
        targetRepsMin: 8,
        targetRepsMax: 12,
        restSec: settings.defaultRestSec,
        notes: '',
      })),
    ]);
  }

  function save() {
    if (!name.trim()) {
      toast('Give your routine a name.', 'error');
      return;
    }
    if (rows.length === 0) {
      toast('Add at least one exercise.', 'error');
      return;
    }
    const payload = {
      name: name.trim(),
      description: description.trim(),
      color,
      exercises: rows.map((r) => ({
        exerciseId: r.exerciseId,
        name: r.name,
        muscleGroup: r.muscleGroup,
        targetSets: r.targetSets,
        targetRepsMin: r.targetRepsMin,
        targetRepsMax: r.targetRepsMax,
        restSec: r.restSec,
        notes: r.notes,
      })),
    };
    if (routine) {
      updateRoutine(routine.id, payload);
      toast('Routine updated');
    } else {
      createRoutine(user!.id, payload);
      toast('Routine created');
    }
    setSeedId(null);
    onClose();
  }

  const totalSets = rows.reduce((a, r) => a + r.targetSets, 0);

  return (
    <>
      <Modal
        open={open}
        onClose={() => {
          setSeedId(null);
          onClose();
        }}
        title={routine ? 'Edit routine' : 'New routine'}
        description={`${rows.length} exercises · ${totalSets} planned sets`}
        size="lg"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setSeedId(null);
                onClose();
              }}
            >
              Cancel
            </Button>
            <Button onClick={save}>{routine ? 'Save changes' : 'Create routine'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Routine name">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Push A — strength"
                autoFocus
              />
            </Field>
            <Field label="Accent colour">
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={`Select colour ${c}`}
                    className={cn(
                      'h-8 w-8 rounded-lg border-2 transition-transform',
                      color === c ? 'scale-110 border-white' : 'border-transparent',
                    )}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </Field>
          </div>
          <Field label="Description">
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this session for? Tempo, focus, progression…"
              className="min-h-[64px]"
            />
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="label mb-0">Exercises</span>
              <Button size="sm" variant="secondary" icon={Plus} onClick={() => setPicker(true)}>
                Add exercises
              </Button>
            </div>

            {rows.length === 0 ? (
              <p className="rounded-lg border border-dashed border-white/[0.08] px-3 py-6 text-center text-xs text-ink-500">
                No exercises yet. Add a few to shape this routine.
              </p>
            ) : (
              <div className="space-y-1.5">
                {rows.map((row, index) => (
                  <div
                    key={row.id}
                    className="rounded-lg border border-white/[0.06] bg-ink-900/50 p-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-ink-500">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-xs font-medium text-white">
                        {row.name}
                      </span>
                      <Badge>{row.muscleGroup}</Badge>
                      <IconButton
                        icon={ArrowUp}
                        label="Move up"
                        className="h-6 w-6 disabled:opacity-30"
                        disabled={index === 0}
                        onClick={() =>
                          setRows((prev) => {
                            const next = [...prev];
                            [next[index - 1], next[index]] = [next[index], next[index - 1]];
                            return next;
                          })
                        }
                      />
                      <IconButton
                        icon={ArrowDown}
                        label="Move down"
                        className="h-6 w-6 disabled:opacity-30"
                        disabled={index === rows.length - 1}
                        onClick={() =>
                          setRows((prev) => {
                            const next = [...prev];
                            [next[index + 1], next[index]] = [next[index], next[index + 1]];
                            return next;
                          })
                        }
                      />
                      <IconButton
                        icon={Trash2}
                        label="Remove"
                        className="h-6 w-6 text-ink-400 hover:text-ember"
                        onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}
                      />
                    </div>
                    <div className="mt-2 grid grid-cols-4 gap-2">
                      <label className="block">
                        <span className="text-[9px] uppercase tracking-[0.1em] text-ink-500">
                          Sets
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={row.targetSets}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id
                                  ? { ...r, targetSets: Math.max(1, Number(e.target.value) || 1) }
                                  : r,
                              ),
                            )
                          }
                          className="field mt-0.5 px-1.5 py-1 text-center font-mono text-xs"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[9px] uppercase tracking-[0.1em] text-ink-500">
                          Min reps
                        </span>
                        <input
                          type="number"
                          min={1}
                          value={row.targetRepsMin}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id
                                  ? {
                                      ...r,
                                      targetRepsMin: Math.max(1, Number(e.target.value) || 1),
                                    }
                                  : r,
                              ),
                            )
                          }
                          className="field mt-0.5 px-1.5 py-1 text-center font-mono text-xs"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[9px] uppercase tracking-[0.1em] text-ink-500">
                          Max reps
                        </span>
                        <input
                          type="number"
                          min={1}
                          value={row.targetRepsMax}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id
                                  ? {
                                      ...r,
                                      targetRepsMax: Math.max(1, Number(e.target.value) || 1),
                                    }
                                  : r,
                              ),
                            )
                          }
                          className="field mt-0.5 px-1.5 py-1 text-center font-mono text-xs"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[9px] uppercase tracking-[0.1em] text-ink-500">
                          Rest s
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={15}
                          value={row.restSec}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id
                                  ? { ...r, restSec: Math.max(0, Number(e.target.value) || 0) }
                                  : r,
                              ),
                            )
                          }
                          className="field mt-0.5 px-1.5 py-1 text-center font-mono text-xs"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>

      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        title="Add exercises to routine"
        multi
        onPickMany={addExercises}
      />
    </>
  );
}

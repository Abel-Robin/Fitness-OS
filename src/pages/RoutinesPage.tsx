import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarPlus,
  Copy,
  Dumbbell,
  ListChecks,
  MoreVertical,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Layers,
} from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button, IconButton } from '@/components/ui/Button';
import { Badge, Card, EmptyState } from '@/components/ui/Card';
import { Dropdown, DropdownItem, Modal } from '@/components/ui/Modal';
import { RoutineEditor } from '@/components/routine/RoutineEditor';
import { GeneratorModal } from '@/components/routines/GeneratorModal';
import {
  createRoutine,
  deleteRoutine,
  duplicateRoutine,
  routinesFor,
  scheduleWorkout,
} from '@/lib/data/routines';
import { activeWorkout, startWorkout } from '@/lib/data/workouts';
import { prettyDate, toDateKey } from '@/lib/utils';
import type { Routine } from '@/lib/types';

export default function RoutinesPage() {
  const { user, toast } = useApp();
  const navigate = useNavigate();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Routine | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Routine | null>(null);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  if (!user) return null;

  const routines = routinesFor(user.id);
  const active = activeWorkout(user.id);

  function start(routine: Routine) {
    if (active) {
      toast('You already have a session in progress.', 'error');
      navigate('/workout');
      return;
    }
    startWorkout(user!.id, { routineId: routine.id, name: routine.name });
    navigate('/workout');
  }

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Programming</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            My routines
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            Reusable templates with target sets, rep ranges and rest times.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={Sparkles} onClick={() => setGeneratorOpen(true)}>
            Generate
          </Button>
          <Link to="/programs">
            <Button variant="ghost" icon={Layers}>
              Blocks
            </Button>
          </Link>
          <Button
            icon={Plus}
            onClick={() => {
              setEditing(null);
              setEditorOpen(true);
            }}
          >
            New routine
          </Button>
        </div>
      </div>

      {routines.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No routines yet"
          description="A routine is your blueprint — exercises, sets, reps and rest. Build one to plan your week."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                icon={Plus}
                onClick={() => {
                  setEditing(null);
                  setEditorOpen(true);
                }}
              >
                Create routine
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  createRoutine(user.id, {
                    name: 'Full Body Starter',
                    description:
                      'A balanced three-day-friendly full body session covering every major pattern.',
                    color: '#a8f21c',
                    exercises: [
                      {
                        exerciseId: 'ex_back_squat',
                        name: 'Back Squat',
                        muscleGroup: 'Quadriceps',
                        targetSets: 4,
                        targetRepsMin: 5,
                        targetRepsMax: 8,
                        restSec: 180,
                        notes: '',
                      },
                      {
                        exerciseId: 'ex_barbell_bench_press',
                        name: 'Barbell Bench Press',
                        muscleGroup: 'Chest',
                        targetSets: 4,
                        targetRepsMin: 6,
                        targetRepsMax: 8,
                        restSec: 150,
                        notes: '',
                      },
                      {
                        exerciseId: 'ex_seated_cable_row',
                        name: 'Seated Cable Row',
                        muscleGroup: 'Back',
                        targetSets: 3,
                        targetRepsMin: 10,
                        targetRepsMax: 12,
                        restSec: 90,
                        notes: '',
                      },
                      {
                        exerciseId: 'ex_romanian_deadlift',
                        name: 'Romanian Deadlift',
                        muscleGroup: 'Hamstrings',
                        targetSets: 3,
                        targetRepsMin: 8,
                        targetRepsMax: 10,
                        restSec: 120,
                        notes: '',
                      },
                      {
                        exerciseId: 'ex_plank',
                        name: 'Plank',
                        muscleGroup: 'Abs',
                        targetSets: 3,
                        targetRepsMin: 30,
                        targetRepsMax: 45,
                        restSec: 45,
                        notes: 'Seconds, not reps.',
                      },
                    ],
                  });
                  toast('Starter routine created');
                }}
              >
                Add starter template
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {routines.map((routine) => {
            const sets = routine.exercises.reduce((a, e) => a + e.targetSets, 0);
            const groups = [...new Set(routine.exercises.map((e) => e.muscleGroup))];
            return (
              <Card key={routine.id} className="relative overflow-hidden">
                <span
                  className="absolute inset-x-0 top-0 h-1"
                  style={{ background: routine.color }}
                />
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-base font-semibold text-white">
                        {routine.name}
                      </h3>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-ink-400">
                        {routine.description || 'No description yet.'}
                      </p>
                    </div>
                    <div className="relative shrink-0" data-dropdown-root>
                      <IconButton
                        icon={MoreVertical}
                        label="Routine options"
                        onClick={() => setMenu(menu === routine.id ? null : routine.id)}
                      />
                      <Dropdown open={menu === routine.id} onClose={() => setMenu(null)}>
                        <DropdownItem
                          onClick={() => {
                            setEditing(routine);
                            setEditorOpen(true);
                            setMenu(null);
                          }}
                        >
                          <Pencil className="h-4 w-4" /> Edit routine
                        </DropdownItem>
                        <DropdownItem
                          onClick={() => {
                            const copy = duplicateRoutine(routine.id);
                            setMenu(null);
                            if (copy) toast(`Duplicated as ${copy.name}`);
                          }}
                        >
                          <Copy className="h-4 w-4" /> Duplicate
                        </DropdownItem>
                        <DropdownItem
                          onClick={() => {
                            scheduleWorkout(user.id, toDateKey(), routine.id);
                            setMenu(null);
                            toast(`Scheduled for ${prettyDate(toDateKey())}`);
                          }}
                        >
                          <CalendarPlus className="h-4 w-4" /> Schedule today
                        </DropdownItem>
                        <DropdownItem
                          danger
                          onClick={() => {
                            setConfirmDelete(routine);
                            setMenu(null);
                          }}
                        >
                          <Trash2 className="h-4 w-4" /> Delete
                        </DropdownItem>
                      </Dropdown>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1">
                    {groups.slice(0, 4).map((g) => (
                      <Badge key={g}>{g}</Badge>
                    ))}
                    {groups.length > 4 && <Badge>+{groups.length - 4}</Badge>}
                  </div>

                  <div className="mt-3 space-y-1">
                    {routine.exercises.slice(0, 5).map((e) => (
                      <div key={e.id} className="flex items-center justify-between text-[11px]">
                        <span className="truncate text-ink-300">{e.name}</span>
                        <span className="ml-2 shrink-0 font-mono text-ink-500">
                          {e.targetSets}×{e.targetRepsMin}-{e.targetRepsMax}
                        </span>
                      </div>
                    ))}
                    {routine.exercises.length > 5 && (
                      <p className="text-[10px] text-ink-500">
                        +{routine.exercises.length - 5} more
                      </p>
                    )}
                    {routine.exercises.length === 0 && (
                      <p className="text-[11px] text-ink-500">No exercises yet.</p>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-white/[0.05] pt-3">
                    <span className="text-[10px] uppercase tracking-[0.12em] text-ink-500">
                      {routine.exercises.length} ex · {sets} sets
                    </span>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditing(routine);
                          setEditorOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        icon={Play}
                        onClick={() => start(routine)}
                        disabled={Boolean(active)}
                      >
                        Start
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setEditorOpen(true);
            }}
            className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/[0.1] text-ink-400 transition-colors hover:border-lime-400/40 hover:text-lime-300"
          >
            <Plus className="h-5 w-5" />
            <span className="text-xs font-medium">New routine</span>
          </button>
        </div>
      )}

      <RoutineEditor open={editorOpen} routine={editing} onClose={() => setEditorOpen(false)} />

      <GeneratorModal
        open={generatorOpen}
        onClose={() => setGeneratorOpen(false)}
        userId={user.id}
        onToast={toast}
        onStart={() => navigate('/workout')}
      />

      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Delete routine?"
        description="Scheduled sessions using this routine will also be removed. Completed workouts are kept."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (confirmDelete) {
                  deleteRoutine(confirmDelete.id);
                  toast('Routine deleted', 'info');
                }
                setConfirmDelete(null);
              }}
            >
              Delete routine
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-300">{confirmDelete?.name}</p>
      </Modal>
    </div>
  );
}

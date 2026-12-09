import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  CircleSlash,
  Clock,
  Dumbbell,
  Flag,
  Gauge,
  Layers,
  MoreVertical,
  Pause,
  Play,
  Plus,
  StickyNote,
  Timer,
  Trash2,
  Weight,
  X,
} from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button, IconButton } from '@/components/ui/Button';
import { Badge, Card, EmptyState, StatCard } from '@/components/ui/Card';
import { Modal, Dropdown, DropdownItem } from '@/components/ui/Modal';
import { Input, Textarea } from '@/components/ui/Input';
import { ExercisePicker } from '@/components/ExercisePicker';
import { WeightInput } from '@/components/ui/WeightInput';
import { CompletionModal } from '@/components/workout/CompletionModal';
import {
  activeWorkout,
  addExercise,
  addSet,
  completeWorkout,
  discardWorkout,
  elapsedSeconds,
  moveExercise,
  pauseWorkout,
  removeExercise,
  removeSet,
  resumeWorkout,
  setExerciseNotes,
  startWorkout,
  toggleSetComplete,
  updateSet,
  updateWorkoutName,
  updateWorkoutNotes,
  type CompletionResult,
} from '@/lib/data/workouts';
import { lastPerformance, workoutVolume, completedSets } from '@/lib/data/analytics';
import { routinesFor } from '@/lib/data/routines';
import { cn, formatClock, formatVolume, formatWeight, timeAgo } from '@/lib/utils';
import type { Routine, WorkoutExercise } from '@/lib/types';
import {
  IntervalPanel,
  PrescriptionPanel,
  SubstituteModal,
  SupersetModal,
  SupersetPosition,
  VoiceLogModal,
} from '@/components/workout/SessionTools';
import { createRestNotifier, createWakeLockController } from '@/lib/wakeLock';
import { printSheetModel } from '@/lib/printSheet';
import { Mic, Printer } from 'lucide-react';
import { formatDateIntl } from '@/lib/week';

interface RestState {
  endsAt: number;
  total: number;
  label: string;
}

const restKey = (id: string) => `forge.rest.${id}`;

function readRest(id: string): RestState | null {
  try {
    const raw = localStorage.getItem(restKey(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RestState;
    if (parsed.endsAt < Date.now() - 5000) return null;
    return parsed;
  } catch {
    return null;
  }
}

function beep(sound = true, haptics = true) {
  if (!sound && !haptics) return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
    if (haptics) navigator.vibrate?.(120);
  } catch {
    /* audio is optional */
  }
}

export default function WorkoutPage() {
  const { user, settings, toast } = useApp();
  const navigate = useNavigate();
  const [tick, setTick] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [completion, setCompletion] = useState<CompletionResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [notesFor, setNotesFor] = useState<string | null>(null);
  const [rest, setRest] = useState<RestState | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [supersetOpen, setSupersetOpen] = useState(false);
  const [toolsFor, setToolsFor] = useState<WorkoutExercise | null>(null);
  const [voiceFor, setVoiceFor] = useState<WorkoutExercise | null>(null);
  const lastBeeped = useRef<number>(0);
  const notifier = useMemo(
    () => createRestNotifier(typeof Notification !== 'undefined' ? Notification : undefined),
    [],
  );

  const workout = user ? activeWorkout(user.id) : null;
  const routines = useMemo(() => (user ? routinesFor(user.id) : []), [user]);

  useEffect(() => {
    if (workout) setRest(readRest(workout.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workout?.id]);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (workout) setNameDraft(workout.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workout?.id]);

  // Optional screen wake lock, re-acquired on visibility change and released on end.
  useEffect(() => {
    if (!workout || !settings.wakeLock) return;
    const controller = createWakeLockController(navigator as never);
    void controller.start();
    const onVisibility = () => void controller.onVisibilityChange(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      void controller.stop();
    };
  }, [workout?.id, settings.wakeLock]);

  // Rest countdown completion.
  useEffect(() => {
    if (!rest || !workout) return;
    const remaining = Math.round((rest.endsAt - Date.now()) / 1000);
    if (remaining <= 0 && lastBeeped.current !== rest.endsAt) {
      lastBeeped.current = rest.endsAt;
      beep(settings.cues.sound, settings.cues.haptics);
      if (settings.restNotification) {
        notifier.notifyOnce(
          `rest:${workout.id}:${rest.endsAt}`,
          'Rest complete',
          'Next set is ready.',
          document.hidden,
        );
      }
      toast('Rest complete — next set ready.', 'info');
      localStorage.removeItem(restKey(workout.id));
      setRest(null);
    }
  }, [tick, rest, workout, toast]);

  if (!user) return null;

  // Lives outside the "session in progress" branch: finishing a session clears
  // the active workout, and the summary must still be shown after that.
  const completionModal = (
    <CompletionModal
      result={completion}
      unit={settings.unit}
      onClose={() => {
        setCompletion(null);
        navigate('/dashboard');
      }}
      onViewHistory={() => {
        const id = completion?.workout.id;
        setCompletion(null);
        if (id) navigate(`/history/${id}`);
      }}
    />
  );

  if (!workout) {
    return (
      <div className="space-y-6 animate-fade-up">
        <div>
          <p className="eyebrow">Live training</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Start a session
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            Pick a routine to load exercises, or start empty and add as you go.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Card className="p-5">
            <div className="flex items-start justify-between">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-lime-400/12 text-lime-300">
                <Dumbbell className="h-5 w-5" />
              </span>
              <Badge tone="lime">Recommended</Badge>
            </div>
            <h2 className="mt-3 font-display text-base font-semibold text-white">
              Freestyle session
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-400">
              Start with a blank session and add exercises from the library as you train.
            </p>
            <Button
              className="mt-4 w-full"
              icon={Play}
              onClick={() => {
                startWorkout(user.id);
                toast('Session started');
              }}
            >
              Start empty session
            </Button>
          </Card>

          <Card className="p-5">
            <div className="flex items-start justify-between">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/[0.05] text-ink-200">
                <Layers className="h-5 w-5" />
              </span>
              <Badge>{routines.length} routines</Badge>
            </div>
            <h2 className="mt-3 font-display text-base font-semibold text-white">
              Follow a routine
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-400">
              Load your saved sets, reps and rest targets automatically.
            </p>
            <Button
              variant="secondary"
              className="mt-4 w-full"
              onClick={() => navigate('/routines')}
            >
              Browse routines
            </Button>
          </Card>
        </div>

        {routines.length > 0 && (
          <div>
            <h2 className="mb-3 font-display text-sm font-semibold text-white">Your routines</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {routines.slice(0, 6).map((r) => (
                <RoutineStartCard
                  key={r.id}
                  routine={r}
                  onStart={() => {
                    startWorkout(user.id, { routineId: r.id, name: r.name });
                    toast(`${r.name} loaded`);
                  }}
                />
              ))}
            </div>
          </div>
        )}
        {completionModal}
      </div>
    );
  }

  const volume = workoutVolume(workout);
  const sets = completedSets(workout);
  const totalSets = workout.exercises.reduce((a, e) => a + e.sets.length, 0);
  const paused = workout.status === 'paused';
  const seconds = elapsedSeconds(workout);
  const sheet = printSheetModel(workout, formatDateIntl(new Date(), settings.dateFormat));

  function startRest(secondsToRest: number, label: string) {
    if (!workout) return;
    if (!settings.autoRestTimer) return;
    const next = { endsAt: Date.now() + secondsToRest * 1000, total: secondsToRest, label };
    localStorage.setItem(restKey(workout.id), JSON.stringify(next));
    setRest(next);
  }

  function restFor(ex: WorkoutExercise): number {
    const routine: Routine | undefined = workout?.routineId
      ? routines.find((r) => r.id === workout.routineId)
      : undefined;
    const match = routine?.exercises.find((re) => re.exerciseId === ex.exerciseId);
    return match?.restSec ?? settings.defaultRestSec;
  }

  function handleToggleSet(ex: WorkoutExercise, setId: string, wasCompleted: boolean) {
    if (!workout) return;
    toggleSetComplete(workout.id, ex.id, setId);
    if (!wasCompleted) startRest(restFor(ex), ex.name);
  }

  function handleFinish() {
    if (!workout) return;
    setSaving(true);
    try {
      const result = completeWorkout(workout.id);
      setFinishOpen(false);
      setCompletion(result);
      if (!result.alreadyCompleted) {
        toast(`Session saved · +${result.summary.xpEarned} XP`, 'success');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save session', 'error');
    } finally {
      setSaving(false);
    }
  }

  const restRemaining = rest ? Math.max(0, Math.ceil((rest.endsAt - Date.now()) / 1000)) : 0;

  return (
    <div className="space-y-5 pb-24 animate-fade-up">
      {/* Session header */}
      <div className="surface p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Badge tone={paused ? 'ember' : 'lime'}>{paused ? 'Paused' : 'Live'}</Badge>
              <span className="text-[11px] text-ink-400">Started {timeAgo(workout.startedAt)}</span>
            </div>
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => {
                if (nameDraft.trim()) updateWorkoutName(workout.id, nameDraft.trim());
                else setNameDraft(workout.name);
              }}
              className="mt-1.5 w-full bg-transparent font-display text-xl font-semibold tracking-tight text-white outline-none placeholder:text-ink-500 sm:text-2xl"
              aria-label="Workout name"
            />
            <div className="mt-2 flex items-center gap-4 text-[11px] text-ink-400">
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> {formatClock(seconds)}
              </span>
              <span className="flex items-center gap-1">
                <Weight className="h-3.5 w-3.5" /> {formatVolume(volume, settings.unit)}
              </span>
              <span className="flex items-center gap-1">
                <Layers className="h-3.5 w-3.5" /> {sets}/{totalSets} sets
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={paused ? Play : Pause}
              onClick={() => {
                if (paused) {
                  resumeWorkout(workout.id);
                  toast('Session resumed');
                } else {
                  pauseWorkout(workout.id);
                  toast('Session paused — the clock is stopped', 'info');
                }
              }}
            >
              {paused ? 'Resume' : 'Pause'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon={CircleSlash}
              onClick={() => setDiscardOpen(true)}
            >
              Discard
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={Printer}
              onClick={() => window.print()}
              aria-label="Print workout sheet"
            >
              Print
            </Button>
            <Button size="sm" icon={Flag} onClick={() => setFinishOpen(true)}>
              Finish
            </Button>
          </div>
        </div>
      </div>

      {/* Rest timer */}
      {rest && restRemaining > 0 && (
        <div className="surface flex items-center gap-3 border-lime-400/25 bg-lime-400/[0.06] p-3.5">
          <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-lime-400/30 text-lime-300">
            <span className="absolute inset-0 rounded-full border-2 border-lime-400 border-t-transparent animate-spin [animation-duration:1.4s]" />
            <Timer className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-lime-300/80">
              Rest · {rest.label}
            </p>
            <p className="font-mono text-xl font-semibold text-white">
              {formatClock(restRemaining)}
            </p>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-lime-400 transition-[width] duration-1000"
                style={{ width: `${Math.min(100, (restRemaining / rest.total) * 100)}%` }}
              />
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const next = { ...rest, endsAt: rest.endsAt - 15000, total: rest.total };
                localStorage.setItem(restKey(workout.id), JSON.stringify(next));
                setRest(next);
              }}
            >
              −15s
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const next = { ...rest, endsAt: rest.endsAt + 30000, total: rest.total + 30 };
                localStorage.setItem(restKey(workout.id), JSON.stringify(next));
                setRest(next);
              }}
            >
              +30s
            </Button>
            <IconButton
              icon={X}
              label="Skip rest"
              onClick={() => {
                localStorage.removeItem(restKey(workout.id));
                setRest(null);
              }}
            />
          </div>
        </div>
      )}

      <IntervalPanel workout={workout} tick={tick} onToast={toast} />

      {paused && (
        <div className="rounded-xl border border-ember/25 bg-ember/[0.07] px-4 py-3 text-xs text-ember">
          Session paused. Timer and set logging are locked until you resume.
        </div>
      )}

      {/* Exercises */}
      <div className="space-y-3">
        {workout.exercises.length === 0 ? (
          <EmptyState
            icon={Dumbbell}
            title="Add your first exercise"
            description="Search 69 movements across 12 muscle groups, or create a custom exercise."
            action={
              <Button icon={Plus} onClick={() => setPickerOpen(true)}>
                Add exercise
              </Button>
            }
          />
        ) : (
          workout.exercises.map((ex, index) => {
            const last = lastPerformance(user.id, ex.exerciseId);
            const exVolume = ex.sets.reduce((a, s) => a + (s.completed ? s.weight * s.reps : 0), 0);
            return (
              <Card key={ex.id} className="overflow-hidden">
                <div className="flex items-start gap-3 border-b border-white/[0.05] px-4 py-3">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[0.05] font-mono text-[11px] text-ink-300">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-white">{ex.name}</h3>
                      <Badge>{ex.muscleGroup}</Badge>
                      <SupersetPosition workout={workout} exercise={ex} />
                      {ex.substitutedFor && <Badge tone="violet">Substituted</Badge>}
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-400">
                      {last
                        ? `Last: ${formatWeight(last.topWeight, settings.unit)} · ${new Date(last.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
                        : 'No previous data'}
                      {exVolume > 0 && ` · ${formatVolume(exVolume, settings.unit)} this session`}
                    </p>
                  </div>
                  <div className="relative shrink-0" data-dropdown-root>
                    <IconButton
                      icon={MoreVertical}
                      label={`Options for ${ex.name}`}
                      onClick={() => setMenuFor(menuFor === ex.id ? null : ex.id)}
                    />
                    <Dropdown open={menuFor === ex.id} onClose={() => setMenuFor(null)}>
                      <DropdownItem
                        onClick={() => {
                          moveExercise(workout.id, ex.id, -1);
                          setMenuFor(null);
                        }}
                      >
                        <ArrowUp className="h-4 w-4" /> Move up
                      </DropdownItem>
                      <DropdownItem
                        onClick={() => {
                          moveExercise(workout.id, ex.id, 1);
                          setMenuFor(null);
                        }}
                      >
                        <ArrowDown className="h-4 w-4" /> Move down
                      </DropdownItem>
                      <DropdownItem
                        onClick={() => {
                          setNotesFor(notesFor === ex.id ? null : ex.id);
                          setMenuFor(null);
                        }}
                      >
                        <StickyNote className="h-4 w-4" /> Exercise notes
                      </DropdownItem>
                      <DropdownItem
                        onClick={() => {
                          setToolsFor(ex);
                          setMenuFor(null);
                        }}
                      >
                        <Gauge className="h-4 w-4" /> Substitute or flag pain
                      </DropdownItem>
                      <DropdownItem
                        onClick={() => {
                          setVoiceFor(ex);
                          setMenuFor(null);
                        }}
                      >
                        <Mic className="h-4 w-4" /> Voice log set
                      </DropdownItem>
                      <DropdownItem
                        onClick={() => {
                          setSupersetOpen(true);
                          setMenuFor(null);
                        }}
                      >
                        <Layers className="h-4 w-4" /> Group superset
                      </DropdownItem>
                      <DropdownItem
                        danger
                        onClick={() => {
                          removeExercise(workout.id, ex.id);
                          setMenuFor(null);
                          toast('Exercise removed', 'info');
                        }}
                      >
                        <Trash2 className="h-4 w-4" /> Remove exercise
                      </DropdownItem>
                    </Dropdown>
                  </div>
                </div>

                <div className="px-4 py-3">
                  <div className="mb-1.5 grid grid-cols-[36px_1fr_1fr_40px_32px] items-center gap-2 px-1 sm:grid-cols-[44px_1fr_1fr_60px_40px_32px]">
                    <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-ink-500">
                      Set
                    </span>
                    <span className="text-center text-[9px] font-semibold uppercase tracking-[0.12em] text-ink-500">
                      {settings.unit}
                    </span>
                    <span className="text-center text-[9px] font-semibold uppercase tracking-[0.12em] text-ink-500">
                      Reps
                    </span>
                    {settings.rpeEnabled ? (
                      <span className="text-center text-[9px] font-semibold uppercase tracking-[0.12em] text-ink-500">
                        RPE
                      </span>
                    ) : (
                      <span className="hidden text-center text-[9px] font-semibold uppercase tracking-[0.12em] text-ink-500 sm:block">
                        Vol
                      </span>
                    )}
                    <span />
                    <span />
                  </div>

                  <div className="space-y-1.5">
                    {ex.sets.map((set, setIndex) => (
                      <div
                        key={set.id}
                        className={cn(
                          'grid grid-cols-[36px_1fr_1fr_40px_32px] items-center gap-2 rounded-lg px-1 py-1 transition-colors sm:grid-cols-[44px_1fr_1fr_60px_40px_32px]',
                          set.completed ? 'bg-lime-400/[0.06]' : 'hover:bg-white/[0.02]',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            updateSet(workout.id, ex.id, set.id, {
                              type: set.type === 'warmup' ? 'normal' : 'warmup',
                            })
                          }
                          className={cn(
                            'h-7 rounded-md font-mono text-[11px] font-semibold transition-colors',
                            set.type === 'warmup'
                              ? 'bg-violet/15 text-violet'
                              : set.type === 'drop'
                                ? 'bg-ember/15 text-ember'
                                : 'bg-white/[0.05] text-ink-300 hover:bg-white/[0.09]',
                          )}
                          title="Toggle warm-up set"
                        >
                          {set.type === 'warmup' ? 'W' : setIndex + 1}
                        </button>
                        <WeightInput
                          valueKg={set.weight}
                          onChangeKg={(kg) =>
                            updateSet(workout.id, ex.id, set.id, {
                              weight: Math.round(kg * 100) / 100,
                            })
                          }
                          unit={settings.unit}
                          disabled={paused}
                          ariaLabel={`${ex.name} set ${setIndex + 1} weight`}
                        />
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={set.reps || ''}
                          placeholder="0"
                          disabled={paused}
                          aria-label={`${ex.name} set ${setIndex + 1} reps`}
                          onChange={(e) =>
                            updateSet(workout.id, ex.id, set.id, {
                              reps: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="field px-2 py-1.5 text-center font-mono text-sm"
                        />
                        {settings.rpeEnabled ? (
                          <input
                            type="number"
                            min={1}
                            max={10}
                            step={0.5}
                            value={set.rpe ?? ''}
                            placeholder="—"
                            disabled={paused}
                            aria-label={`${ex.name} set ${setIndex + 1} RPE`}
                            onChange={(e) =>
                              updateSet(workout.id, ex.id, set.id, {
                                rpe: e.target.value ? Number(e.target.value) : undefined,
                              })
                            }
                            className="field px-1 py-1.5 text-center font-mono text-xs"
                          />
                        ) : (
                          <span className="hidden text-center font-mono text-[11px] text-ink-500 sm:block">
                            {set.weight && set.reps ? Math.round(set.weight * set.reps) : '—'}
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={paused}
                          onClick={() => handleToggleSet(ex, set.id, set.completed)}
                          aria-label={set.completed ? 'Mark set incomplete' : 'Complete set'}
                          className={cn(
                            'grid h-8 w-8 place-items-center rounded-lg border transition-colors disabled:opacity-40',
                            set.completed
                              ? 'border-lime-400 bg-lime-400 text-ink-950'
                              : 'border-white/[0.12] text-ink-400 hover:border-lime-400/50 hover:text-lime-300',
                          )}
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <IconButton
                          icon={X}
                          label="Remove set"
                          disabled={paused || ex.sets.length <= 1}
                          className="h-7 w-7 disabled:opacity-30"
                          onClick={() => removeSet(workout.id, ex.id, set.id)}
                        />
                      </div>
                    ))}
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="subtle"
                      icon={Plus}
                      disabled={paused}
                      onClick={() => addSet(workout.id, ex.id)}
                    >
                      Add set
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Gauge}
                      onClick={() => {
                        addSet(workout.id, ex.id, true);
                        toast('Set added from last entry', 'info');
                      }}
                      disabled={paused}
                    >
                      Duplicate last
                    </Button>
                  </div>

                  <PrescriptionPanel workoutId={workout.id} exercise={ex} />

                  {(notesFor === ex.id || ex.notes) && (
                    <div className="mt-3">
                      <Textarea
                        value={ex.notes}
                        placeholder="Cues, tempo, machine settings…"
                        onChange={(e) => setExerciseNotes(workout.id, ex.id, e.target.value)}
                        className="min-h-[56px] text-xs"
                      />
                    </div>
                  )}
                </div>
              </Card>
            );
          })
        )}

        {workout.exercises.length > 0 && (
          <Button
            variant="outline"
            className="w-full border-dashed py-6"
            icon={Plus}
            onClick={() => setPickerOpen(true)}
          >
            Add exercise
          </Button>
        )}
      </div>

      {/* Session notes */}
      <Card className="p-4">
        <label className="label" htmlFor="workout-notes">
          Session notes
        </label>
        <Textarea
          id="workout-notes"
          value={workout.notes}
          placeholder="How did it feel? Anything to adjust next session? (saved automatically)"
          onChange={(e) => updateWorkoutNotes(workout.id, e.target.value)}
        />
      </Card>

      {/* Sticky action bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-white/[0.08] bg-ink-950/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1400px] items-center gap-3 px-4 py-3 sm:px-6">
          <div className="hidden flex-1 items-center gap-5 text-[11px] text-ink-400 sm:flex">
            <span>
              <span className="font-mono text-sm font-semibold text-white">
                {formatClock(seconds)}
              </span>{' '}
              elapsed
            </span>
            <span>
              <span className="font-mono text-sm font-semibold text-white">
                {formatVolume(volume, settings.unit)}
              </span>{' '}
              volume
            </span>
            <span>
              <span className="font-mono text-sm font-semibold text-white">
                {sets}/{totalSets}
              </span>{' '}
              sets
            </span>
          </div>
          <div className="ml-auto flex w-full gap-2 sm:w-auto">
            <Button
              variant="secondary"
              icon={Plus}
              className="flex-1 sm:flex-none"
              onClick={() => setPickerOpen(true)}
            >
              Exercise
            </Button>
            <Button
              className="flex-1 sm:flex-none sm:min-w-[160px]"
              icon={Flag}
              onClick={() => setFinishOpen(true)}
            >
              Finish workout
            </Button>
          </div>
        </div>
      </div>

      <ExercisePicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={(ex) => {
          addExercise(workout.id, ex);
          toast(`${ex.name} added`);
        }}
      />

      {/* Finish confirmation */}
      <Modal
        open={finishOpen}
        onClose={() => setFinishOpen(false)}
        title="Finish this session?"
        description="Your workout will be saved, PRs evaluated and XP awarded."
        footer={
          <>
            <Button variant="ghost" onClick={() => setFinishOpen(false)}>
              Keep training
            </Button>
            <Button loading={saving} onClick={handleFinish} icon={Flag}>
              Finish & save
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: 'Duration', value: formatClock(seconds) },
            { label: 'Volume', value: formatVolume(volume, settings.unit) },
            { label: 'Sets', value: `${sets}/${totalSets}` },
            { label: 'Exercises', value: String(workout.exercises.length) },
          ].map((s) => (
            <div key={s.label} className="rounded-lg border border-white/[0.06] bg-ink-900/60 p-3">
              <p className="text-[10px] uppercase tracking-[0.12em] text-ink-500">{s.label}</p>
              <p className="mt-1 font-mono text-sm font-semibold text-white">{s.value}</p>
            </div>
          ))}
        </div>
        {sets === 0 && (
          <p className="mt-3 rounded-lg border border-ember/25 bg-ember/[0.07] px-3 py-2 text-xs text-ember">
            No completed sets yet. The session will still be saved, but it won't count toward volume
            or PRs.
          </p>
        )}
      </Modal>

      {/* Discard confirmation */}
      <Modal
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        title="Discard this session?"
        description="The in-progress workout and all logged sets will be deleted."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDiscardOpen(false)}>
              Keep session
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                discardWorkout(workout.id);
                setDiscardOpen(false);
                toast('Session discarded', 'info');
                navigate('/dashboard');
              }}
            >
              Discard session
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-300">
          {workout.name} · {sets} completed sets. This cannot be undone.
        </p>
      </Modal>

      <SupersetModal
        open={supersetOpen}
        onClose={() => setSupersetOpen(false)}
        workout={workout}
        onDone={() => toast('Superset grouped — rest fires after the round')}
      />

      <SubstituteModal
        open={Boolean(toolsFor)}
        onClose={() => setToolsFor(null)}
        workout={workout}
        exercise={toolsFor}
        onDone={() => undefined}
        onToast={toast}
      />

      <VoiceLogModal
        open={Boolean(voiceFor)}
        onClose={() => setVoiceFor(null)}
        exercise={voiceFor}
        onApply={(values) => {
          if (!voiceFor) return;
          const target =
            voiceFor.sets.find((set) => !set.completed) ?? voiceFor.sets[voiceFor.sets.length - 1];
          if (!target) return;
          updateSet(workout.id, voiceFor.id, target.id, {
            weight: values.weight,
            reps: values.reps,
            ...(values.rpe !== undefined ? { rpe: values.rpe } : {}),
          });
          toast('Voice entry applied to the next set');
        }}
      />

      <div className="print-sheet" aria-hidden>
        <h1>{sheet.title}</h1>
        <p className="print-meta">
          {sheet.date} · {sheet.mode} · {sheet.totalSets} prescribed sets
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

      {completionModal}
    </div>
  );
}

function RoutineStartCard({ routine, onStart }: { routine: Routine; onStart: () => void }) {
  const { settings } = useApp();
  const totalSets = routine.exercises.reduce((a, e) => a + e.targetSets, 0);
  const groups = [...new Set(routine.exercises.map((e) => e.muscleGroup))];
  return (
    <Card className="group relative overflow-hidden p-4 transition-colors hover:border-white/[0.14]">
      <span
        className="absolute inset-x-0 top-0 h-0.5"
        style={{ background: routine.color }}
        aria-hidden
      />
      <div className="flex items-start justify-between">
        <div>
          <h3 className="font-display text-sm font-semibold text-white">{routine.name}</h3>
          <p className="mt-0.5 text-[11px] text-ink-400">
            {routine.exercises.length} exercises · {totalSets} sets
          </p>
        </div>
        <Button size="sm" icon={Play} onClick={onStart}>
          Start
        </Button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {groups.slice(0, 3).map((g) => (
          <Badge key={g}>{g}</Badge>
        ))}
        <Badge tone="lime">{settings.unit === 'kg' ? 'KG' : 'LB'}</Badge>
      </div>
    </Card>
  );
}

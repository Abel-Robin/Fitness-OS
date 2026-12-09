import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, HeartPulse, Layers, Mic, Timer, X } from 'lucide-react';
import { Badge, Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import {
  groupSuperset,
  recordIntervalResult,
  setWorkoutMode,
  substituteExercise,
  updateSet,
} from '@/lib/data/workouts';
import { allExercises } from '@/lib/data/exercises';
import { activeEquipmentTags } from '@/lib/data/settings';
import { activePainFlagsFor, flagPain } from '@/lib/data/insights';
import { rankSubstitutes, PAIN_SEVERITY_LABEL } from '@/lib/pain';
import {
  createSupersetRound,
  restoreSuperset,
  serialiseSuperset,
  type SupersetRound,
} from '@/lib/timers';
import { parseSetPhrase, speechRecognitionAvailable } from '@/lib/voice';
import { validateRestOverride, validateTargetRpe, validateTempo } from '@/lib/prescriptions';
import type { PainSeverity, Workout, WorkoutExercise, WorkoutMode } from '@/lib/types';
import { cn, formatClock } from '@/lib/utils';

/* -------------------------- Per-set prescriptions -------------------------- */

export function PrescriptionPanel({
  workoutId,
  exercise,
}: {
  workoutId: string;
  exercise: WorkoutExercise;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});

  function setError(key: string, message: string | null) {
    setErrors((prev) => {
      const next = { ...prev };
      if (message) next[key] = message;
      else delete next[key];
      return next;
    });
  }

  return (
    <details className="mt-2 rounded-lg border border-white/[0.04] bg-ink-900/30 px-2 py-1.5">
      <summary className="cursor-pointer select-none text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-400">
        Per-set prescription
      </summary>
      <div className="mt-2 space-y-1.5">
        {exercise.sets.map((set, index) => {
          const key = (field: string) => `${set.id}:${field}`;
          return (
            <div key={set.id} className="grid grid-cols-[28px_1fr_1fr_1fr] items-center gap-1.5">
              <span className="font-mono text-[10px] text-ink-500">{index + 1}</span>
              <label className="block">
                <span className="sr-only">Tempo for set {index + 1}</span>
                <Input
                  defaultValue={set.tempo ?? ''}
                  placeholder="Tempo 3010"
                  inputMode="numeric"
                  maxLength={4}
                  className="h-7 px-1.5 text-center font-mono text-[11px]"
                  onBlur={(e) => {
                    const raw = e.target.value.trim();
                    if (!raw) {
                      updateSet(workoutId, exercise.id, set.id, { tempo: undefined });
                      setError(key('tempo'), null);
                      return;
                    }
                    const result = validateTempo(raw);
                    if (!result.ok) {
                      setError(key('tempo'), result.error ?? 'Invalid tempo');
                      return;
                    }
                    updateSet(workoutId, exercise.id, set.id, { tempo: result.value });
                    setError(key('tempo'), null);
                  }}
                />
              </label>
              <label className="block">
                <span className="sr-only">Target RPE for set {index + 1}</span>
                <Input
                  defaultValue={typeof set.targetRpe === 'number' ? String(set.targetRpe) : ''}
                  placeholder="Target RPE"
                  inputMode="decimal"
                  className="h-7 px-1.5 text-center font-mono text-[11px]"
                  onBlur={(e) => {
                    const raw = e.target.value.trim();
                    if (!raw) {
                      updateSet(workoutId, exercise.id, set.id, { targetRpe: undefined });
                      setError(key('rpe'), null);
                      return;
                    }
                    const value = Number(raw);
                    const result = validateTargetRpe(value);
                    if (!result.ok) {
                      setError(key('rpe'), result.error ?? 'Invalid RPE');
                      return;
                    }
                    updateSet(workoutId, exercise.id, set.id, { targetRpe: value });
                    setError(key('rpe'), null);
                  }}
                />
              </label>
              <label className="block">
                <span className="sr-only">Rest override in seconds for set {index + 1}</span>
                <Input
                  defaultValue={typeof set.restSec === 'number' ? String(set.restSec) : ''}
                  placeholder="Rest s"
                  inputMode="numeric"
                  className="h-7 px-1.5 text-center font-mono text-[11px]"
                  onBlur={(e) => {
                    const raw = e.target.value.trim();
                    if (!raw) {
                      updateSet(workoutId, exercise.id, set.id, { restSec: undefined });
                      setError(key('rest'), null);
                      return;
                    }
                    const value = Number(raw);
                    const result = validateRestOverride(value);
                    if (!result.ok) {
                      setError(key('rest'), result.error ?? 'Invalid rest');
                      return;
                    }
                    updateSet(workoutId, exercise.id, set.id, { restSec: value });
                    setError(key('rest'), null);
                  }}
                />
              </label>
              {(errors[key('tempo')] || errors[key('rpe')] || errors[key('rest')]) && (
                <p role="alert" className="col-span-4 text-[10px] text-ember">
                  {errors[key('tempo')] ?? errors[key('rpe')] ?? errors[key('rest')]}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-1 text-[10px] text-ink-500">
        Tempo is eccentric-pause-concentric-pause. A rest override of 0 is immediate, not "unset".
      </p>
    </details>
  );
}

/* ------------------------------ Interval modes ------------------------------ */

interface StoredClock {
  startedAt: number;
  capSec: number;
}

const intervalKey = (id: string) => `forge.interval.${id}`;

export function IntervalPanel({
  workout,
  tick,
  onToast,
}: {
  workout: Workout;
  tick: number;
  onToast: (m: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [mode, setMode] = useState<WorkoutMode>(workout.mode ?? 'standard');
  const [capMinutes, setCapMinutes] = useState(10);
  const [clock, setClock] = useState<StoredClock | null>(null);
  const [rounds, setRounds] = useState(0);
  const [partial, setPartial] = useState(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(intervalKey(workout.id));
      setClock(raw ? (JSON.parse(raw) as StoredClock) : null);
    } catch {
      setClock(null);
    }
  }, [workout.id]);

  const now = Date.now() + tick * 0;
  const remaining = clock
    ? Math.max(0, clock.capSec - Math.floor((now - clock.startedAt) / 1000))
    : 0;
  const complete = Boolean(clock) && remaining === 0;

  function start() {
    const next = { startedAt: Date.now(), capSec: Math.min(60, Math.max(1, capMinutes)) * 60 };
    localStorage.setItem(intervalKey(workout.id), JSON.stringify(next));
    setWorkoutMode(workout.id, mode);
    setClock(next);
    onToast(`${mode.toUpperCase()} started — capped at ${capMinutes} min`, 'info');
  }

  function stop() {
    localStorage.removeItem(intervalKey(workout.id));
    setClock(null);
  }

  return (
    <Card className="p-3.5">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[120px] flex-1">
          <span className="label">Session mode</span>
          <Select
            value={mode}
            onChange={(e) => setMode(e.target.value as WorkoutMode)}
            aria-label="Session mode"
          >
            <option value="standard">Standard</option>
            <option value="emom">EMOM</option>
            <option value="amrap">AMRAP</option>
          </Select>
        </label>
        <label className="w-24">
          <span className="label">Cap (min)</span>
          <Input
            type="number"
            min={1}
            max={60}
            value={capMinutes}
            onChange={(e) => setCapMinutes(Math.min(60, Math.max(1, Number(e.target.value) || 10)))}
            aria-label="Interval cap in minutes"
          />
        </label>
        {!clock ? (
          <Button size="sm" icon={Timer} onClick={start} disabled={mode === 'standard'}>
            Start {mode === 'standard' ? 'interval' : mode.toUpperCase()}
          </Button>
        ) : (
          <Button size="sm" variant="secondary" icon={X} onClick={stop}>
            End interval
          </Button>
        )}
        {clock && (
          <div className="ml-auto text-right">
            <p className="font-mono text-lg font-semibold text-white" aria-live="polite">
              {formatClock(remaining)}
            </p>
            <Badge tone={complete ? 'ember' : 'lime'}>
              {complete ? 'Complete' : mode.toUpperCase()}
            </Badge>
          </div>
        )}
      </div>

      {clock && mode === 'amrap' && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label>
            <span className="label">Rounds</span>
            <Input
              type="number"
              min={0}
              value={rounds}
              onChange={(e) => setRounds(Math.max(0, Number(e.target.value) || 0))}
              aria-label="Completed rounds"
            />
          </label>
          <label>
            <span className="label">Partial reps</span>
            <Input
              type="number"
              min={0}
              value={partial}
              onChange={(e) => setPartial(Math.max(0, Number(e.target.value) || 0))}
              aria-label="Partial reps"
            />
          </label>
          <Button
            size="sm"
            onClick={() => {
              recordIntervalResult(workout.id, {
                rounds,
                partialReps: partial,
                capSec: clock.capSec,
              });
              onToast(`AMRAP saved: ${rounds} rounds + ${partial} reps`);
              stop();
            }}
          >
            Save result
          </Button>
        </div>
      )}
      {clock && mode === 'emom' && (
        <p className="mt-2 text-[11px] text-ink-400">
          Each minute fires a cue exactly once. Ending the interval records{' '}
          {Math.floor((clock.capSec - remaining) / 60)} completed minutes.
        </p>
      )}
    </Card>
  );
}

/* ------------------------------- Supersets ------------------------------- */

export function SupersetModal({
  open,
  onClose,
  workout,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  workout: Workout;
  onDone: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [restSec, setRestSec] = useState(90);
  const [error, setError] = useState('');

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Group a superset"
      description="Pick 2–4 exercises. Rest fires only after the last exercise of each round."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              try {
                groupSuperset(workout.id, selected, restSec);
                setSelected([]);
                onDone();
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Could not group those exercises.');
              }
            }}
            disabled={selected.length < 2 || selected.length > 4}
          >
            Group {selected.length || ''}
          </Button>
        </>
      }
    >
      <div className="space-y-1.5">
        {workout.exercises.map((ex) => (
          <label
            key={ex.id}
            className="flex items-center gap-2 rounded-lg border border-white/[0.06] px-2.5 py-2 text-xs text-ink-200"
          >
            <input
              type="checkbox"
              checked={selected.includes(ex.id)}
              onChange={(e) =>
                setSelected((prev) =>
                  e.target.checked
                    ? [...prev, ex.id].slice(0, 4)
                    : prev.filter((id) => id !== ex.id),
                )
              }
              className="accent-lime-400"
            />
            {ex.name}
          </label>
        ))}
        <label className="mt-2 block">
          <span className="label">Rest after the round (seconds)</span>
          <Input
            type="number"
            min={0}
            value={restSec}
            onChange={(e) => setRestSec(Math.max(0, Number(e.target.value) || 0))}
          />
        </label>
        {error && <p className="text-xs text-ember">{error}</p>}
      </div>
    </Modal>
  );
}

export function SupersetPosition({
  workout,
  exercise,
}: {
  workout: Workout;
  exercise: WorkoutExercise;
}) {
  const group = workout.exercises.filter(
    (ex) => ex.supersetId && ex.supersetId === exercise.supersetId,
  );
  const index = group.findIndex((ex) => ex.id === exercise.id);
  const storageKey = `forge.superset.${workout.id}.${exercise.supersetId}`;
  const [state, setState] = useState<SupersetRound | null>(null);

  useEffect(() => {
    if (!exercise.supersetId) return;
    const restored = restoreSuperset(localStorage.getItem(storageKey) ?? '');
    setState(restored ?? createSupersetRound(group.length));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workout.id, exercise.supersetId, group.length]);

  if (!exercise.supersetId || !state) return null;
  return (
    <span
      className="inline-flex items-center gap-1 text-[10px] text-violet"
      aria-label={`Superset position ${index + 1} of ${group.length}`}
    >
      <Layers className="h-3 w-3" /> Superset {index + 1}/{group.length}
      <button
        type="button"
        className="ml-1 text-ink-500 hover:text-white"
        onClick={() => {
          const next = { ...state, position: (state.position + 1) % state.roundLength };
          setState(next);
          localStorage.setItem(storageKey, serialiseSuperset(next));
        }}
        aria-label="Advance superset position"
      >
        next
      </button>
    </span>
  );
}

/* --------------------------- Substitution & pain --------------------------- */

export function SubstituteModal({
  open,
  onClose,
  workout,
  exercise,
  onDone,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  workout: Workout;
  exercise: WorkoutExercise | null;
  onDone: () => void;
  onToast: (m: string) => void;
}) {
  const [severity, setSeverity] = useState<PainSeverity>('mild');
  const userId = workout.userId;
  const source = exercise
    ? allExercises(userId).find((e) => e.id === exercise.exerciseId)
    : undefined;
  const ranked = useMemo(() => {
    if (!source) return [];
    return rankSubstitutes({
      source,
      candidates: allExercises(userId),
      flags: activePainFlagsFor(userId),
      equipmentTags: activeEquipmentTags(userId),
      now: new Date(),
      limit: 6,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source?.id, userId, open]);

  if (!exercise) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Replace ${exercise.name}`}
      description="Ranked by primary muscle, then equipment, then movement pattern."
      size="lg"
    >
      <div className="space-y-3">
        <div className="rounded-lg border border-ember/20 bg-ember/[0.05] p-2.5">
          <p className="text-xs font-medium text-ember">Pain flag</p>
          <div className="mt-1.5 flex flex-wrap items-end gap-2">
            <label className="min-w-[140px] flex-1">
              <span className="label">Severity</span>
              <Select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as PainSeverity)}
                aria-label="Pain severity"
              >
                {(['mild', 'moderate', 'severe'] as PainSeverity[]).map((s) => (
                  <option key={s} value={s}>
                    {PAIN_SEVERITY_LABEL[s]}
                    {s === 'severe' ? ' — needs explicit re-enable' : ' — expires in 14 days'}
                  </option>
                ))}
              </Select>
            </label>
            <Button
              size="sm"
              variant="danger"
              icon={HeartPulse}
              onClick={() => {
                flagPain(userId, exercise.exerciseId, severity);
                onToast('Pain flag saved — this exercise is now excluded');
                onDone();
              }}
            >
              Flag as painful
            </Button>
          </div>
          {severity === 'severe' && (
            <p className="mt-1 text-[10px] text-ink-400">
              Severe flags keep excluding after 14 days until you re-enable them in Settings.
            </p>
          )}
        </div>

        {ranked.length === 0 ? (
          <p className="flex items-center gap-1.5 text-xs text-ink-500">
            <AlertTriangle className="h-3.5 w-3.5" /> No available alternatives with this equipment
            profile.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {ranked.map((candidate) => (
              <li
                key={candidate.exercise.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.06] px-2.5 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-ink-100">
                    {candidate.exercise.name}
                  </p>
                  <p className="text-[10px] text-ink-500">{candidate.reasons.join(' · ')}</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={Check}
                  onClick={() => {
                    substituteExercise(workout.id, exercise.id, candidate.exercise);
                    onToast('Exercise substituted — logged sets kept');
                    onDone();
                    onClose();
                  }}
                >
                  Use
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/* ------------------------------- Voice logging ------------------------------- */

export function VoiceLogModal({
  open,
  onClose,
  exercise,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  exercise: WorkoutExercise | null;
  onApply: (values: { weight: number; reps: number; rpe?: number }) => void;
}) {
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState('');
  const [parsed, setParsed] = useState<{ weight: number; reps: number; rpe?: number } | null>(null);
  const [held, setHeld] = useState(false);
  const [listening, setListening] = useState(false);
  const supported =
    typeof window !== 'undefined' &&
    speechRecognitionAvailable(window as unknown as Record<string, unknown>);

  const result = transcript ? parseSetPhrase(transcript) : null;

  useEffect(() => {
    if (!open) {
      setTranscript('');
      setParsed(null);
      setError('');
      setListening(false);
    }
  }, [open]);

  function startListening() {
    interface RecognitionLike {
      lang: string;
      interimResults: boolean;
      onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start(): void;
    }
    const scope = window as unknown as {
      SpeechRecognition?: new () => RecognitionLike;
      webkitSpeechRecognition?: new () => RecognitionLike;
    };
    const Ctor = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
    if (!Ctor) return;
    const recognition = new Ctor();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript ?? '';
      setTranscript(text);
      setHeld(false);
    };
    recognition.onerror = () => {
      setError('Dictation failed. Type the phrase instead.');
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    setListening(true);
    recognition.start();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={exercise ? `Voice log — ${exercise.name}` : 'Voice log'}
      description="Nothing is written until you confirm."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!parsed}
            onClick={() => {
              if (!parsed) return;
              onApply(parsed);
              onClose();
            }}
          >
            Apply to set
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {!supported ? (
          <p className="rounded-lg border border-white/[0.06] bg-ink-900/50 p-3 text-xs text-ink-400">
            Voice input is not supported by this browser. Use the set fields instead — logging is
            never voice-only.
          </p>
        ) : (
          <Button variant="secondary" icon={Mic} onClick={startListening} loading={listening}>
            {listening ? 'Listening…' : 'Start dictation'}
          </Button>
        )}
        <label className="block">
          <span className="label">Heard or typed phrase</span>
          <Textarea
            value={transcript}
            onChange={(e) => {
              setTranscript(e.target.value);
              setParsed(null);
            }}
            placeholder='e.g. "one hundred and thirty five for five at RPE 8"'
          />
        </label>
        {result && !result.ok && (
          <p role="alert" className="text-xs text-ember">
            {result.error}
          </p>
        )}
        {result?.ok && (
          <div className="rounded-lg border border-lime-400/25 bg-lime-400/[0.06] p-3">
            <p className="text-[10px] uppercase tracking-[0.14em] text-lime-300/80">Parsed</p>
            <p className="mt-1 font-mono text-sm text-white">
              {result.value.weight} × {result.value.reps}
              {result.value.rpe ? ` @ RPE ${result.value.rpe}` : ''}
            </p>
            <Button
              size="sm"
              className="mt-2"
              onClick={() => {
                setParsed(result.value);
                setHeld(true);
              }}
            >
              Hold for confirmation
            </Button>
            {held && (
              <Badge tone="lime" className="ml-2">
                Ready to apply
              </Badge>
            )}
          </div>
        )}
        {error && <p className="text-xs text-ember">{error}</p>}
      </div>
    </Modal>
  );
}

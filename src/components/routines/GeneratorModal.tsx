import { useState } from 'react';
import { Play, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge, Card } from '@/components/ui/Card';
import { Field, Input, Select } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { generateProgram, type GeneratedProgram, type GeneratorGoal } from '@/lib/generator';
import { allExercises } from '@/lib/data/exercises';
import { activeEquipmentTags, activeEquipmentProfile } from '@/lib/data/settings';
import { activePainFlagsFor } from '@/lib/data/insights';
import { createRoutine } from '@/lib/data/routines';
import { startWorkout } from '@/lib/data/workouts';
import type { Exercise } from '@/lib/types';

export function GeneratorModal({
  open,
  onClose,
  userId,
  onToast,
  onStart,
}: {
  open: boolean;
  onClose: () => void;
  userId: string;
  onToast: (m: string, tone?: 'success' | 'error' | 'info') => void;
  onStart: () => void;
}) {
  const [daysPerWeek, setDaysPerWeek] = useState(3);
  const [goal, setGoal] = useState<GeneratorGoal>('hypertrophy');
  const [experience, setExperience] = useState<'beginner' | 'intermediate' | 'advanced'>(
    'intermediate',
  );
  const [sessionMinutes, setSessionMinutes] = useState(60);
  const [generated, setGenerated] = useState<GeneratedProgram | null>(null);
  const [error, setError] = useState('');
  const [accepted, setAccepted] = useState(false);

  const profile = activeEquipmentProfile(userId);

  function generate() {
    const result = generateProgram({
      daysPerWeek,
      goal,
      experience,
      equipmentTags: activeEquipmentTags(userId),
      sessionMinutes,
      exercises: allExercises(userId),
      flaggedExerciseIds: activePainFlagsFor(userId).map((f) => f.exerciseId),
    });
    if (!result.ok) {
      setGenerated(null);
      setError(result.error);
      return;
    }
    setError('');
    setAccepted(false);
    setGenerated(result.program);
  }

  function accept() {
    if (!generated) return;
    generated.days.forEach((day) => {
      createRoutine(userId, {
        name: `${generated.splitName} · ${day.name}`,
        description: day.explanation,
        color: '#a8f21c',
        exercises: day.exercises.map((ex) => ({
          exerciseId: ex.exerciseId,
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          targetSets: ex.sets,
          targetRepsMin: ex.repsMin,
          targetRepsMax: ex.repsMax,
          restSec: ex.restSec,
          notes: '',
        })),
      });
    });
    setAccepted(true);
    onToast(`${generated.days.length} routines created from ${generated.splitName}`);
  }

  function startFirstDay() {
    if (!generated) return;
    const day = generated.days[0];
    const library = allExercises(userId);
    const exercises = day.exercises
      .map((ex) => library.find((e) => e.id === ex.exerciseId))
      .filter((e): e is Exercise => Boolean(e))
      .map((exercise) => ({ exercise, sets: 3, reps: 8 }));
    if (!exercises.length) return;
    startWorkout(userId, { name: day.name, exercises });
    onClose();
    onStart();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Generate a weekly split"
      description="Deterministic: the same inputs always produce the same program."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button variant="secondary" onClick={generate}>
            Generate
          </Button>
          {generated && !accepted && <Button onClick={accept}>Save as routines</Button>}
          {generated && accepted && (
            <Button icon={Play} onClick={startFirstDay}>
              Start day 1
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="Days per week">
            <Select
              value={String(daysPerWeek)}
              onChange={(e) => setDaysPerWeek(Number(e.target.value))}
              aria-label="Days per week"
            >
              {[2, 3, 4, 5, 6].map((d) => (
                <option key={d} value={d}>
                  {d} days
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Goal">
            <Select
              value={goal}
              onChange={(e) => setGoal(e.target.value as GeneratorGoal)}
              aria-label="Goal"
            >
              <option value="strength">Strength</option>
              <option value="hypertrophy">Hypertrophy</option>
              <option value="general">General fitness</option>
              <option value="fatloss">Fat loss</option>
            </Select>
          </Field>
          <Field label="Experience">
            <Select
              value={experience}
              onChange={(e) => setExperience(e.target.value as typeof experience)}
              aria-label="Experience"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </Select>
          </Field>
          <Field label="Session length (minutes)">
            <Input
              type="number"
              min={20}
              max={120}
              value={sessionMinutes}
              onChange={(e) => setSessionMinutes(Math.max(20, Number(e.target.value) || 60))}
              aria-label="Session length in minutes"
            />
          </Field>
        </div>
        <p className="text-[11px] text-ink-400">
          Equipment: <Badge tone="violet">{profile?.name ?? 'All equipment'}</Badge> · apply an
          equipment profile in Settings to change what can be generated.
        </p>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-ember/25 bg-ember/[0.07] p-2.5 text-xs text-ember"
          >
            {error}
          </p>
        )}

        {generated && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm font-semibold text-white">
                {generated.splitName}
              </h3>
              <Badge tone="lime">
                <Sparkles className="h-2.5 w-2.5" /> {generated.days.length} days
              </Badge>
            </div>
            {generated.volumeWarnings.length > 0 && (
              <ul className="rounded-lg border border-amber-300/20 bg-amber-300/[0.06] p-2 text-[11px] text-amber-200">
                {generated.volumeWarnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            )}
            {generated.days.map((day) => (
              <Card key={day.index} className="p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold text-white">{day.name}</p>
                  <span className="font-mono text-[10px] text-ink-400">
                    ~{Math.round(day.estimatedMinutes)} min
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-ink-400">{day.explanation}</p>
                <ul className="mt-1.5 flex flex-wrap gap-1">
                  {day.exercises.map((ex) => (
                    <li key={ex.exerciseId}>
                      <Badge>
                        {ex.name} · {ex.sets}×{ex.repsMin}-{ex.repsMax}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

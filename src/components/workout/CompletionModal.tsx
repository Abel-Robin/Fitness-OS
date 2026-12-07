import { Award, Clock, Dumbbell, Layers, Sparkles, Trophy, Weight, Zap } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Card';
import { ACHIEVEMENT_BY_KEY } from '@/lib/seed/achievements';
import type { CompletionResult } from '@/lib/data/workouts';
import { formatDuration, formatVolume, formatWeight } from '@/lib/utils';
import type { WeightUnit } from '@/lib/types';

export function CompletionModal({
  result,
  unit,
  onClose,
  onViewHistory,
}: {
  result: CompletionResult | null;
  unit: WeightUnit;
  onClose: () => void;
  onViewHistory: () => void;
}) {
  if (!result) return null;
  const { summary, prs, achievements } = result;
  const weightPrs = prs.filter((p) => p.type === 'weight');

  return (
    <Modal
      open
      onClose={onClose}
      title="Session complete"
      description={result.workout.name}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Back to dashboard
          </Button>
          <Button onClick={onViewHistory}>View session</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="relative overflow-hidden rounded-xl border border-lime-400/25 bg-lime-400/[0.07] p-4">
          <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-lime-400/15 blur-2xl" />
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-lime-300" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-lime-300">
              +{summary.xpEarned} XP earned
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-semibold tracking-tight text-white">
            {formatVolume(summary.volume, unit)} moved
          </p>
          <p className="mt-1 text-xs text-ink-300">
            {summary.exercises} exercises · {summary.sets} sets · {summary.reps} reps
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { icon: Clock, label: 'Duration', value: formatDuration(summary.durationSec) },
            { icon: Layers, label: 'Sets', value: String(summary.sets) },
            { icon: Trophy, label: 'PRs', value: String(summary.prCount) },
          ].map((s) => (
            <div key={s.label} className="rounded-lg border border-white/[0.06] bg-ink-900/60 p-3">
              <s.icon className="h-3.5 w-3.5 text-ink-400" />
              <p className="mt-1.5 font-mono text-sm font-semibold text-white">{s.value}</p>
              <p className="text-[10px] uppercase tracking-[0.12em] text-ink-500">{s.label}</p>
            </div>
          ))}
        </div>

        {weightPrs.length > 0 && (
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-400">
              <Trophy className="h-3.5 w-3.5 text-lime-300" /> New personal records
            </p>
            <div className="space-y-1.5">
              {weightPrs.slice(0, 6).map((pr) => (
                <div
                  key={pr.id}
                  className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-ink-900/50 px-3 py-2"
                >
                  <span className="text-sm text-ink-100">{pr.exerciseName}</span>
                  <span className="font-mono text-xs font-semibold text-lime-300">
                    {formatWeight(pr.weight, unit)} × {pr.reps}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {achievements.length > 0 && (
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-400">
              <Award className="h-3.5 w-3.5 text-violet" /> Achievements unlocked
            </p>
            <div className="flex flex-wrap gap-1.5">
              {achievements.map((key) => {
                const a = ACHIEVEMENT_BY_KEY[key];
                if (!a) return null;
                return (
                  <Badge key={key} tone="violet">
                    {a.name} · +{a.xp} XP
                  </Badge>
                );
              })}
            </div>
          </div>
        )}

        <p className="flex items-center gap-1.5 text-[11px] text-ink-500">
          <Sparkles className="h-3 w-3" /> Progress, PRs and achievements were saved automatically.
        </p>
      </div>
    </Modal>
  );
}

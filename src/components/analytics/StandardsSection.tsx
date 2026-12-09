import { Link } from 'react-router-dom';
import { ArrowUpRight, Scale } from 'lucide-react';
import { Badge, Card, SectionHeader } from '@/components/ui/Card';
import { standardsSummary } from '@/lib/data/insights';
import { STANDARD_LIFT_LABEL, ratioDisplay } from '@/lib/standards';
import { formatWeight } from '@/lib/utils';
import type { WeightUnit } from '@/lib/types';

const BAND_TONE = {
  untrained: 'neutral',
  beginner: 'sky',
  intermediate: 'lime',
  advanced: 'violet',
  elite: 'ember',
} as const;

export function StandardsSection({ userId, unit }: { userId: string; unit: WeightUnit }) {
  const rows = standardsSummary(userId);

  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader
        title="Strength standards"
        subtitle="Estimated 1RM as a bodyweight multiple"
        icon={Scale}
        action={
          <Link to="/records" className="flex items-center gap-1 text-[11px] text-lime-300">
            Records <ArrowUpRight className="h-3 w-3" />
          </Link>
        }
      />
      <p className="mb-3 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] px-2.5 py-2 text-[11px] text-amber-200">
        Estimate, not a ranking — a rough bodyweight-multiple heuristic for orientation only.
      </p>
      {rows.length === 0 ? (
        <p className="py-4 text-center text-xs text-ink-500">
          Log a heavy set of squat, bench, deadlift, press or row to see an estimate.
        </p>
      ) : (
        <ul className="space-y-2">
          {rows.map(({ row, outcome }) => (
            <li
              key={row.exerciseId}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.06] bg-ink-900/40 px-2.5 py-2"
            >
              <span className="min-w-0 flex-1 truncate text-xs text-ink-100">
                {outcome.ok ? STANDARD_LIFT_LABEL[outcome.result.lift] : row.name}
              </span>
              <span className="font-mono text-[11px] text-ink-300">
                {formatWeight(row.e1rm, unit)} est.
              </span>
              {outcome.ok ? (
                <>
                  <span className="font-mono text-[11px] text-ink-200">
                    {ratioDisplay(outcome.result.ratio)}
                  </span>
                  <Badge tone={BAND_TONE[outcome.result.band]}>{outcome.result.band}</Badge>
                  <span className="w-full text-[10px] text-ink-500">
                    Bodyweight {formatWeight(outcome.result.bodyweightKg, unit)} from{' '}
                    {outcome.result.bodyweightDate}
                  </span>
                </>
              ) : (
                <span className="text-[11px] text-ember">{outcome.message}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

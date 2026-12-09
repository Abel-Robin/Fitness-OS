import { useApp } from '@/app/AppContext';
import { projectionForGoal } from '@/lib/data/insights';
import { prettyDate } from '@/lib/utils';
import type { Goal } from '@/lib/types';

/**
 * Least-squares projection over the last eight weeks of weekly bests. It renders
 * the documented reason instead of a date whenever the requirements are unmet.
 */
export function ProjectionLine({ goal }: { goal: Goal }) {
  const { user } = useApp();
  if (!user) return null;
  const result = projectionForGoal(user.id, goal);
  if (!result) return null;

  if (!result.ok) {
    return (
      <p className="mt-2 rounded-md bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-400">
        {result.message}
      </p>
    );
  }

  return (
    <p className="mt-2 rounded-md border border-lime-400/15 bg-lime-400/[0.05] px-2 py-1.5 text-[11px] text-lime-200">
      Projected{' '}
      {prettyDate(result.date + 'T00:00:00', { month: 'long', day: 'numeric', year: 'numeric' })}
      {' · '}
      {result.explanation}
    </p>
  );
}

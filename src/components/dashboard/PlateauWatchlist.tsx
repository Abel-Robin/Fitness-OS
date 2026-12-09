import { Link } from 'react-router-dom';
import { ArrowRight, TrendingDown } from 'lucide-react';
import { Card, SectionHeader } from '@/components/ui/Card';
import { plateauEntriesFor } from '@/lib/data/insights';
import { prettyDate } from '@/lib/utils';

/** Hidden entirely when nothing has plateaued. */
export function PlateauWatchlist({ userId }: { userId: string }) {
  const entries = plateauEntriesFor(userId);
  if (!entries.length) return null;

  return (
    <Card className="p-4" data-testid="plateau-watchlist">
      <SectionHeader
        title="Plateau watchlist"
        subtitle="Best estimated 1RM has moved under 1% across the last four sessions"
        icon={TrendingDown}
        className="mb-2"
      />
      <ul className="space-y-1">
        {entries.slice(0, 4).map((entry) => (
          <li key={entry.exerciseId}>
            <Link
              to={`/history?exercise=${encodeURIComponent(entry.exerciseId)}`}
              className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.04]"
            >
              <span className="min-w-0">
                <span className="block truncate text-xs font-medium text-ink-100">
                  {entry.name}
                </span>
                <span className="block text-[10px] text-ink-500">
                  {entry.sessionsStalled} session{entry.sessionsStalled === 1 ? '' : 's'} stalled ·
                  last {prettyDate(entry.lastSessionAt)}
                </span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-500" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

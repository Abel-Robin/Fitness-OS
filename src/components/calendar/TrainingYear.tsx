import { useMemo, useState } from 'react';
import { CalendarRange, Copy, Share2 } from 'lucide-react';
import { Badge, Card, SectionHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { yearGridFor, recapFor } from '@/lib/data/insights';
import { cn, formatVolume } from '@/lib/utils';
import type { WeightUnit } from '@/lib/types';

const BAND_CLASS = [
  'bg-white/[0.04]',
  'bg-lime-400/20',
  'bg-lime-400/40',
  'bg-lime-400/65',
  'bg-lime-400/90',
] as const;

export function TrainingYear({
  userId,
  year,
  month,
  unit,
  onToast,
}: {
  userId: string;
  year: number;
  month: number;
  unit: WeightUnit;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const grid = useMemo(() => yearGridFor(userId, year), [userId, year]);
  const recap = useMemo(() => recapFor(userId, year, month), [userId, year, month]);
  const [copied, setCopied] = useState(false);

  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader
        title={`${year} in training`}
        subtitle="Daily volume, four quartile bands plus empty days"
        icon={CalendarRange}
        action={<Badge tone="lime">{recap.label}</Badge>}
      />
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[560px]" role="grid" aria-label={`${year} daily training heatmap`}>
          <div className="mb-1 grid grid-cols-[repeat(7,1fr)] gap-1" role="row">
            {grid.headers.map((day) => (
              <span
                key={day}
                role="columnheader"
                className="text-center text-[9px] font-semibold uppercase tracking-[0.1em] text-ink-500"
              >
                {day}
              </span>
            ))}
          </div>
          {grid.weeks.map((week, wi) => (
            <div key={wi} className="mb-1 grid grid-cols-[repeat(7,1fr)] gap-1" role="row">
              {week.map((cell, ci) =>
                cell ? (
                  <button
                    key={cell.date}
                    type="button"
                    role="gridcell"
                    aria-label={`${cell.date}: ${cell.sessions} session${cell.sessions === 1 ? '' : 's'}, ${formatVolume(cell.volume, unit)}`}
                    title={`${cell.date} · ${cell.sessions} session${cell.sessions === 1 ? '' : 's'} · ${formatVolume(cell.volume, unit)}`}
                    className={cn(
                      'aspect-square rounded-[3px] border border-white/[0.04] transition-transform hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-lime-400',
                      BAND_CLASS[cell.band],
                    )}
                  >
                    <span className="sr-only">{cell.day}</span>
                  </button>
                ) : (
                  <span key={`${wi}-${ci}`} aria-hidden className="aspect-square" />
                ),
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-1.5 text-[10px] text-ink-500">
        <span>Less</span>
        {BAND_CLASS.map((cls, i) => (
          <span
            key={i}
            className={cn('h-2.5 w-2.5 rounded-[2px] border border-white/[0.05]', cls)}
          />
        ))}
        <span>More</span>
      </div>

      <div className="mt-4 rounded-xl border border-white/[0.06] bg-ink-900/50 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-400">
              Monthly recap
            </p>
            <p className="mt-0.5 text-sm font-semibold text-white">{recap.label}</p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            icon={copied ? Copy : Share2}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(recap.toText());
                setCopied(true);
                onToast('Recap copied as text');
                setTimeout(() => setCopied(false), 2000);
              } catch {
                onToast('Clipboard is unavailable on this device', 'error');
              }
            }}
          >
            {copied ? 'Copied' : 'Share as text'}
          </Button>
        </div>
        <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: 'Sessions', value: recap.sessions },
            { label: 'Tonnage', value: formatVolume(recap.tonnage, unit) },
            { label: 'PRs', value: recap.prs },
            { label: 'Best streak', value: `${recap.bestStreak}d` },
          ].map((row) => (
            <div key={row.label}>
              <dt className="text-[9px] uppercase tracking-[0.1em] text-ink-500">{row.label}</dt>
              <dd className="font-mono text-sm font-semibold text-ink-100">{row.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-[10px] text-ink-500">
          Image sharing is deferred — no canvas share-card renderer exists in this app.
        </p>
      </div>
    </Card>
  );
}

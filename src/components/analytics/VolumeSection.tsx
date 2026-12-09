import { AlertTriangle, Gauge, Layers } from 'lucide-react';
import { Badge, Card, SectionHeader } from '@/components/ui/Card';
import { acwrFor, weeklyVolumeFor } from '@/lib/data/insights';
import {
  ACWR_BAND_LABEL,
  VOLUME_BAND_LABEL,
  VOLUME_TARGET_HIGH,
  VOLUME_TARGET_LOW,
  volumeBand,
} from '@/lib/volume';
import { MUSCLE_GROUPS } from '@/lib/types';
import { cn } from '@/lib/utils';

const BAND_TONE: Record<string, string> = {
  none: 'text-ink-500',
  undertrained: 'text-ember',
  low: 'text-amber-300',
  optimal: 'text-lime-300',
  elevated: 'text-violet',
  high: 'text-ember',
};

const BAND_BG: Record<string, string> = {
  none: 'bg-white/[0.03]',
  undertrained: 'bg-ember/10',
  optimal: 'bg-lime-400/10',
  elevated: 'bg-violet/10',
  high: 'bg-ember/15',
};

export function VolumeSection({ userId, weekLabel }: { userId: string; weekLabel: string }) {
  const volumes = weeklyVolumeFor(userId);
  const acwr = acwrFor(userId);
  const trained = MUSCLE_GROUPS.filter((group) => volumes[group] > 0);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="Weekly volume heatmap"
          subtitle={`Working sets per muscle group · ${weekLabel}`}
          icon={Layers}
          action={
            <Badge>
              {VOLUME_TARGET_LOW}–{VOLUME_TARGET_HIGH} sets target
            </Badge>
          }
        />
        {trained.length === 0 ? (
          <p className="py-6 text-center text-xs text-ink-500">
            No working sets this week yet — warm-ups and incomplete sets never count.
          </p>
        ) : (
          <ul
            className="grid grid-cols-2 gap-1.5 sm:grid-cols-3"
            aria-label="Weekly volume by muscle group"
          >
            {MUSCLE_GROUPS.map((group) => {
              const sets = volumes[group];
              const band = volumeBand(sets);
              return (
                <li
                  key={group}
                  className={cn('rounded-lg border border-white/[0.05] px-2.5 py-2', BAND_BG[band])}
                  aria-label={`${group}: ${sets} sets, ${VOLUME_BAND_LABEL[band]}`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[11px] text-ink-200">{group}</span>
                    <span className={cn('font-mono text-xs font-semibold', BAND_TONE[band])}>
                      {sets}
                    </span>
                  </div>
                  <p className={cn('text-[9px] uppercase tracking-[0.08em]', BAND_TONE[band])}>
                    {VOLUME_BAND_LABEL[band]}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-[10px] text-ink-500">
          Primary muscle = 1.0 set, secondary = 0.5. Below 6 is undertrained, above 25 is high.
        </p>
      </Card>

      <Card className="p-4 sm:p-5">
        <SectionHeader
          title="Acute : chronic"
          subtitle="This week vs trailing 4-week mean"
          icon={Gauge}
        />
        {!acwr.available ? (
          <div className="rounded-lg border border-white/[0.06] bg-ink-900/50 p-3 text-[11px] leading-relaxed text-ink-400">
            <AlertTriangle className="mb-1 h-3.5 w-3.5 text-amber-300" />
            <p>{acwr.reason ?? 'Four full weeks of tonnage are required.'}</p>
          </div>
        ) : (
          <div>
            <p className="font-display text-3xl font-bold text-white" aria-live="polite">
              {acwr.ratio?.toFixed(2)}
            </p>
            <Badge
              tone={acwr.band === 'optimal' ? 'lime' : acwr.band === 'caution' ? 'violet' : 'ember'}
              className="mt-1"
            >
              {acwr.band ? ACWR_BAND_LABEL[acwr.band] : 'Unavailable'}
            </Badge>
            <dl className="mt-3 space-y-1 text-[11px] text-ink-400">
              <div className="flex justify-between">
                <dt>This week</dt>
                <dd className="font-mono text-ink-200">
                  {Math.round(acwr.acute).toLocaleString()} kg
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>4-week mean</dt>
                <dd className="font-mono text-ink-200">
                  {Math.round(acwr.chronic).toLocaleString()} kg
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-[10px] leading-relaxed text-ink-500">
              Under 0.8 undertraining · 0.8–1.3 optimal · above 1.3 caution · above 1.5 spike.
            </p>
          </div>
        )}
      </Card>
    </div>
  );
}

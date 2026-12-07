import type { LucideIcon } from 'lucide-react';
import { cn, pct } from '@/lib/utils';

export function Card({
  children,
  className,
  as: Tag = 'div',
}: {
  children: React.ReactNode;
  className?: string;
  as?: 'div' | 'section' | 'article';
}) {
  return <Tag className={cn('surface', className)}>{children}</Tag>;
}

export function SectionHeader({
  title,
  subtitle,
  action,
  icon: Icon,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <div className={cn('mb-4 flex items-start justify-between gap-4', className)}>
      <div className="flex items-start gap-3">
        {Icon && (
          <span className="mt-0.5 grid h-8 w-8 place-items-center rounded-lg bg-white/[0.05] text-lime-300">
            <Icon className="h-4 w-4" />
          </span>
        )}
        <div>
          <h2 className="font-display text-base font-semibold tracking-tight text-white">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs text-ink-400">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  unit,
  icon: Icon,
  hint,
  tone = 'default',
  className,
}: {
  label: string;
  value: string | number;
  unit?: string;
  icon?: LucideIcon;
  hint?: React.ReactNode;
  tone?: 'default' | 'accent';
  className?: string;
}) {
  return (
    <div
      className={cn(
        'surface surface-hover relative overflow-hidden p-4',
        tone === 'accent' && 'border-lime-400/20 bg-lime-400/[0.06]',
        className,
      )}
    >
      <div className="flex items-center justify-between">
        <span className="eyebrow">{label}</span>
        {Icon && (
          <Icon className={cn('h-4 w-4', tone === 'accent' ? 'text-lime-300' : 'text-ink-400')} />
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="metric">{value}</span>
        {unit && <span className="text-xs font-medium text-ink-400">{unit}</span>}
      </div>
      {hint && <div className="mt-1.5 text-xs text-ink-400">{hint}</div>}
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'lime' | 'violet' | 'ember' | 'sky';
  className?: string;
}) {
  const tones = {
    neutral: 'bg-white/[0.06] text-ink-200 border-white/[0.08]',
    lime: 'bg-lime-400/12 text-lime-300 border-lime-400/25',
    violet: 'bg-violet/15 text-violet border-violet/30',
    ember: 'bg-ember/12 text-ember border-ember/25',
    sky: 'bg-sky-400/12 text-sky-300 border-sky-400/25',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em]',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Progress({
  value,
  max = 100,
  className,
  tone = 'lime',
  height = 'h-1.5',
}: {
  value: number;
  max?: number;
  className?: string;
  tone?: 'lime' | 'violet' | 'ember';
  height?: string;
}) {
  const percent = pct(value, max);
  const tones = { lime: 'bg-lime-400', violet: 'bg-violet', ember: 'bg-ember' };
  return (
    <div
      className={cn('w-full overflow-hidden rounded-full bg-white/[0.07]', height, className)}
      role="progressbar"
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn('h-full rounded-full transition-[width] duration-500', tones[tone])}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.08] bg-ink-900/40 px-6 py-12 text-center',
        className,
      )}
    >
      <span className="grid h-12 w-12 place-items-center rounded-xl bg-white/[0.04] text-ink-300">
        <Icon className="h-5 w-5" />
      </span>
      <h3 className="mt-3 font-display text-sm font-semibold text-white">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-400">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: { value: T; label: string; icon?: LucideIcon; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'no-scrollbar flex gap-1 overflow-x-auto border-b border-white/[0.06]',
        className,
      )}
    >
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            onClick={() => onChange(tab.value)}
            className={cn(
              'relative flex shrink-0 items-center gap-2 px-3.5 py-2.5 text-sm font-medium transition-colors',
              active ? 'text-white' : 'text-ink-400 hover:text-ink-100',
            )}
          >
            {tab.icon && <tab.icon className="h-4 w-4" />}
            {tab.label}
            {typeof tab.count === 'number' && (
              <span className="rounded-full bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-semibold text-ink-200">
                {tab.count}
              </span>
            )}
            {active && (
              <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-lime-400" />
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Avatar({
  name,
  accent,
  size = 36,
  className,
}: {
  name: string;
  accent?: string;
  size?: number;
  className?: string;
}) {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return (
    <span
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-full font-display font-semibold text-ink-950',
        className,
      )}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${accent ?? '#a8f21c'}, ${accent ?? '#a8f21c'}99)`,
        fontSize: size * 0.36,
      }}
    >
      {letters || '?'}
    </span>
  );
}

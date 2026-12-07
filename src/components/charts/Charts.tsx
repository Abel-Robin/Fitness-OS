import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn, formatNumber } from '@/lib/utils';

export const AXIS_STYLE = {
  stroke: '#556069',
  fontSize: 10,
  tickLine: false,
  axisLine: false,
} as const;

export const GRID_STYLE = {
  stroke: 'rgba(255,255,255,0.05)',
  strokeDasharray: '3 6',
  vertical: false,
} as const;

const PALETTE = [
  '#a8f21c',
  '#8b7bff',
  '#ff5c39',
  '#3ecbff',
  '#ffd23f',
  '#4be3a1',
  '#ff6fb5',
  '#9aa4ad',
];

function TooltipBox({
  active,
  payload,
  label,
  unit,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number | string; color?: string; dataKey?: string }[];
  label?: string | number;
  unit?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-white/[0.1] bg-ink-800/98 px-3 py-2 shadow-lift">
      {label !== undefined && (
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-400">
          {label}
        </p>
      )}
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2 text-xs text-ink-100">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />
          <span className="capitalize text-ink-400">{p.name}</span>
          <span className="ml-auto font-mono font-semibold text-white">
            {typeof p.value === 'number' ? formatNumber(p.value) : p.value}
            {unit ? ` ${unit}` : ''}
          </span>
        </div>
      ))}
    </div>
  );
}

export function ChartFrame({
  title,
  subtitle,
  action,
  children,
  className,
  height = 240,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  height?: number;
}) {
  return (
    <div className={cn('surface p-4 sm:p-5', className)}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-white">{title}</h3>
          {subtitle && <p className="mt-0.5 text-[11px] text-ink-400">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div style={{ height }}>{children}</div>
    </div>
  );
}

export function VolumeAreaChart({
  data,
  unit = 'kg',
}: {
  data: { label: string; volume: number }[];
  unit?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="volumeFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a8f21c" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#a8f21c" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid {...GRID_STYLE} />
        <XAxis dataKey="label" {...AXIS_STYLE} />
        <YAxis
          {...AXIS_STYLE}
          width={48}
          tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
        />
        <Tooltip
          content={<TooltipBox unit={unit} />}
          cursor={{ stroke: 'rgba(255,255,255,0.12)' }}
        />
        <Area
          type="monotone"
          dataKey="volume"
          name="Volume"
          stroke="#a8f21c"
          strokeWidth={2}
          fill="url(#volumeFill)"
          activeDot={{ r: 4, fill: '#a8f21c', stroke: '#08090a', strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function FrequencyBarChart({ data }: { data: { day: string; workouts: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 6, right: 4, left: -24, bottom: 0 }}>
        <CartesianGrid {...GRID_STYLE} />
        <XAxis dataKey="day" {...AXIS_STYLE} />
        <YAxis {...AXIS_STYLE} width={40} allowDecimals={false} />
        <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
        <Bar dataKey="workouts" name="Sessions" radius={[4, 4, 0, 0]} maxBarSize={34}>
          {data.map((_, i) => (
            <Cell key={i} fill={i === data.length - 1 ? '#a8f21c' : '#3a444d'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function StrengthLineChart({
  data,
  unit = 'kg',
  metric = 'topWeight',
}: {
  data: { date: string; topWeight: number; volume: number; best1rm: number }[];
  unit?: string;
  metric?: 'topWeight' | 'best1rm' | 'volume';
}) {
  const mapped = data.map((d) => ({
    label: new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    topWeight: d.topWeight,
    est1rm: d.best1rm,
    volume: d.volume,
  }));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={mapped} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid {...GRID_STYLE} />
        <XAxis dataKey="label" {...AXIS_STYLE} />
        <YAxis {...AXIS_STYLE} width={48} />
        <Tooltip content={<TooltipBox unit={unit} />} />
        <Legend
          iconType="circle"
          iconSize={6}
          wrapperStyle={{ fontSize: 10, color: '#79848d', paddingTop: 6 }}
        />
        <Line
          type="monotone"
          dataKey={metric === 'volume' ? 'volume' : 'topWeight'}
          name={metric === 'volume' ? 'Volume' : 'Top set'}
          stroke="#a8f21c"
          strokeWidth={2}
          dot={{ r: 2.5, fill: '#a8f21c', strokeWidth: 0 }}
        />
        {metric !== 'volume' && (
          <Line
            type="monotone"
            dataKey="est1rm"
            name="Est. 1RM"
            stroke="#8b7bff"
            strokeWidth={1.5}
            strokeDasharray="4 4"
            dot={false}
          />
        )}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function MusclePieChart({ data }: { data: { group: string; sets: number }[] }) {
  const total = data.reduce((a, d) => a + d.sets, 0);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Tooltip content={<TooltipBox />} />
        <Pie
          data={data}
          dataKey="sets"
          nameKey="group"
          innerRadius="56%"
          outerRadius="82%"
          paddingAngle={2}
          stroke="#101316"
          strokeWidth={2}
        >
          {data.map((entry, i) => (
            <Cell key={entry.group} fill={PALETTE[i % PALETTE.length]} />
          ))}
        </Pie>
        <Legend
          iconType="circle"
          iconSize={6}
          wrapperStyle={{ fontSize: 10, color: '#79848d' }}
          formatter={(value) => {
            const row = data.find((d) => d.group === value);
            const pct = row && total ? Math.round((row.sets / total) * 100) : 0;
            return `${value} ${pct}%`;
          }}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function MonthlyBarChart({
  data,
}: {
  data: { label: string; workouts: number; volume: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 6, right: 4, left: -22, bottom: 0 }}>
        <CartesianGrid {...GRID_STYLE} />
        <XAxis dataKey="label" {...AXIS_STYLE} />
        <YAxis {...AXIS_STYLE} width={40} allowDecimals={false} />
        <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
        <Bar
          dataKey="workouts"
          name="Sessions"
          fill="#8b7bff"
          radius={[4, 4, 0, 0]}
          maxBarSize={38}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

export { PALETTE };

import type { PRType, WeekStart } from './types';
import { addCalendarDays, dayKey, startOfWeekFor, weekdayHeaders } from './week';
import { bestStreakFromKeys } from './records';

/**
 * Year heatmap grid and monthly recap. The grid is built from the shared
 * week-start helper, so its column order and week boundaries follow the
 * setting; leap days and year boundaries fall out of calendar arithmetic.
 */

export interface DailyStat {
  volume: number;
  sessions: number;
}

export interface HeatCell {
  date: string;
  day: number;
  volume: number;
  sessions: number;
  /** 0 = no work, 1–4 = quartile band. */
  band: 0 | 1 | 2 | 3 | 4;
}

export interface YearGrid {
  year: number;
  headers: string[];
  weeks: (HeatCell | null)[][];
}

export function quartileBands(values: number[]): (value: number) => 0 | 1 | 2 | 3 | 4 {
  const positive = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (!positive.length) return () => 0;
  const at = (q: number) =>
    positive[Math.min(positive.length - 1, Math.floor(q * positive.length))];
  const q1 = at(0.25);
  const q2 = at(0.5);
  const q3 = at(0.75);
  return (value: number) => {
    if (value <= 0) return 0;
    if (value <= q1) return 1;
    if (value <= q2) return 2;
    if (value <= q3) return 3;
    return 4;
  };
}

export function buildYearGrid(
  year: number,
  weekStart: WeekStart,
  days: Map<string, DailyStat>,
): YearGrid {
  const jan1 = new Date(year, 0, 1);
  const dec31 = new Date(year, 11, 31);
  const gridStart = startOfWeekFor(jan1, weekStart);
  const lastWeekStart = startOfWeekFor(dec31, weekStart);
  const bandFor = quartileBands([...days.values()].map((d) => d.volume));

  const weeks: (HeatCell | null)[][] = [];
  for (
    let cursor = new Date(gridStart);
    cursor.getTime() <= lastWeekStart.getTime();
    cursor = addCalendarDays(cursor, 7)
  ) {
    const week: (HeatCell | null)[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addCalendarDays(cursor, i);
      if (date.getFullYear() !== year) {
        week.push(null);
        continue;
      }
      const key = dayKey(date);
      const stat = days.get(key) ?? { volume: 0, sessions: 0 };
      week.push({
        date: key,
        day: date.getDate(),
        volume: stat.volume,
        sessions: stat.sessions,
        band: bandFor(stat.volume),
      });
    }
    weeks.push(week);
  }
  return { year, headers: weekdayHeaders(weekStart), weeks };
}

/* ----------------------------- Monthly recap ----------------------------- */

export interface RecapWorkout {
  id: string;
  name: string;
  startedAt: string;
  endedAt: string | null;
  tags?: string[];
  volume: number;
}

export interface RecapRecord {
  type: PRType;
  achievedAt: string;
  exerciseName: string;
}

export interface MonthlyRecap {
  monthKey: string; // YYYY-MM
  label: string;
  sessions: number;
  tonnage: number;
  prs: number;
  bestStreak: number;
  toText(): string;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function monthOf(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthlyRecap(input: {
  year: number;
  month: number; // 0-indexed
  workouts: RecapWorkout[];
  records: RecapRecord[];
  /** When false, the share text omits session names and tags (privacy). */
  includeNames?: boolean;
}): MonthlyRecap {
  const monthKey = `${input.year}-${String(input.month + 1).padStart(2, '0')}`;
  const rows = input.workouts.filter((w) => monthOf(w.endedAt ?? w.startedAt) === monthKey);
  const prs = input.records.filter((r) => monthOf(r.achievedAt) === monthKey);
  const trainedDays = new Set(rows.map((w) => dayKey(new Date(w.endedAt ?? w.startedAt))));
  const sessions = rows.length;
  const tonnage = Math.round(rows.reduce((a, w) => a + w.volume, 0));
  const bestStreak = bestStreakFromKeys(trainedDays);
  const label = `${MONTH_NAMES[input.month]} ${input.year}`;
  const includeNames = input.includeNames ?? true;

  return {
    monthKey,
    label,
    sessions,
    tonnage,
    prs: prs.length,
    bestStreak,
    toText() {
      const lines = [
        `FORGE — ${label}`,
        `${sessions} session${sessions === 1 ? '' : 's'} · ${tonnage.toLocaleString('en-US')} kg tonnage`,
        `${prs.length} personal record${prs.length === 1 ? '' : 's'} · best streak ${bestStreak} day${bestStreak === 1 ? '' : 's'}`,
      ];
      if (includeNames) {
        rows
          .slice()
          .sort((a, b) => (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? a.startedAt))
          .slice(0, 8)
          .forEach((w) => {
            const tagText = w.tags?.length ? ` [${w.tags.join(', ')}]` : '';
            lines.push(`• ${w.name}${tagText}`);
          });
      }
      return lines.join('\n');
    },
  };
}

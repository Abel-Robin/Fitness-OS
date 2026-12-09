import { useEffect, useRef, useState } from 'react';
import { Bell, HeartPulse, QrCode, Scale, Settings2, Wifi } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge, Card, SectionHeader } from '@/components/ui/Card';
import { Field, Input, SegmentedControl, Select, Switch } from '@/components/ui/Input';
import { activePainFlagsFor, painFlagState } from '@/lib/data/insights';
import {
  equipmentProfilesFor,
  revokePainFlag,
  clearSeverePainFlag,
  bodyweightsFor,
  addBodyweight,
  digestFor,
  flagPain,
} from '@/lib/data/insights';
import { activeEquipmentProfile, setEquipmentProfile, updateSettings } from '@/lib/data/settings';
import { allExercises } from '@/lib/data/exercises';
import { db, replaceDatabase, write } from '@/lib/store';
import { threeWayMerge } from '@/lib/backend/merge';
import {
  adoptTransferDocument,
  decodeTransferCode,
  encodeTransferCode,
  summariseTransfer,
  type TransferSummary,
} from '@/lib/transfer';
import { deleteAllPhotos } from '@/lib/photos';
import { downloadJson, formatWeight, levelForXp, prettyDate, toDateKey } from '@/lib/utils';
import { PAIN_SEVERITY_LABEL } from '@/lib/pain';
import { DIGEST_KIND_LABEL, muteKind } from '@/lib/digest';
import type { Database } from '@/lib/store';
import type { PainSeverity, UserSettings, WeightUnit } from '@/lib/types';

export function LocaleCard({
  userId,
  settings,
  onToast,
}: {
  userId: string;
  settings: UserSettings;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader
        title="Week & time"
        subtitle="Every week-based number follows these settings"
        icon={Settings2}
      />
      <div className="space-y-3">
        <div>
          <p className="label">Week starts on</p>
          <SegmentedControl
            value={settings.weekStart}
            onChange={(v) => {
              updateSettings(userId, { weekStart: v });
              onToast(`Weeks now start on ${v === 'monday' ? 'Monday' : 'Sunday'}`);
            }}
            options={[
              { value: 'monday', label: 'Monday' },
              { value: 'sunday', label: 'Sunday' },
            ]}
          />
        </div>
        <div>
          <p className="label">Clock</p>
          <SegmentedControl
            value={settings.timeFormat}
            onChange={(v) => updateSettings(userId, { timeFormat: v })}
            options={[
              { value: '24', label: '24-hour' },
              { value: '12', label: '12-hour' },
            ]}
          />
          <p className="mt-1 text-[11px] text-ink-500">
            Display only — stored timestamps never change.
          </p>
        </div>
        <Field label="Date format">
          <Select
            value={settings.dateFormat}
            onChange={(e) =>
              updateSettings(userId, { dateFormat: e.target.value as UserSettings['dateFormat'] })
            }
          >
            <option value="iso">2026-01-31 (ISO)</option>
            <option value="mdy">Jan 31, 2026</option>
            <option value="dmy">31 Jan 2026</option>
          </Select>
        </Field>
      </div>
    </Card>
  );
}

export function EquipmentCard({
  userId,
  onToast,
}: {
  userId: string;
  onToast: (m: string) => void;
}) {
  const profiles = equipmentProfilesFor(userId);
  const active = activeEquipmentProfile(userId);
  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader
        title="Equipment profile"
        subtitle="Filters suggestions, generators and substitutions"
      />
      <div className="space-y-1.5">
        {profiles.map((profile) => (
          <button
            key={profile.id}
            type="button"
            onClick={() => {
              setEquipmentProfile(userId, profile.id);
              onToast(`${profile.name} selected`);
            }}
            aria-pressed={active?.id === profile.id}
            className={`flex w-full items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
              active?.id === profile.id
                ? 'border-lime-400/40 bg-lime-400/[0.05]'
                : 'border-white/[0.07] hover:border-white/[0.15]'
            }`}
          >
            <span>
              <span className="block text-sm font-medium text-white">{profile.name}</span>
              <span className="mt-0.5 block text-[11px] text-ink-400">
                {profile.tags.length} equipment tags
              </span>
            </span>
            {active?.id === profile.id && <Badge tone="lime">Active</Badge>}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-ink-500">
        An exercise that needs two pieces requires both. Unknown tags are rejected rather than
        silently ignored.
      </p>
    </Card>
  );
}

export function CuesDigestCard({
  userId,
  settings,
  onToast,
}: {
  userId: string;
  settings: UserSettings;
  onToast: (m: string) => void;
}) {
  const digest = digestFor(userId);
  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader
        title="Cues, digest & device"
        subtitle="All optional and suppressible"
        icon={Bell}
      />
      <div className="divide-y divide-white/[0.05]">
        <Switch
          label="Timer cues"
          description="Audible cue when rest or an interval ends."
          checked={settings.cues.sound}
          onChange={(v) => updateSettings(userId, { cues: { ...settings.cues, sound: v } })}
        />
        <Switch
          label="Haptic cues"
          description="Vibrate where the device supports it."
          checked={settings.cues.haptics}
          onChange={(v) => updateSettings(userId, { cues: { ...settings.cues, haptics: v } })}
        />
        <Switch
          label="Keep screen awake in a session"
          description="Uses the Screen Wake Lock API; degrades silently where unsupported."
          checked={settings.wakeLock}
          onChange={(v) => updateSettings(userId, { wakeLock: v })}
        />
        <Switch
          label="Rest-timer notification"
          description="Fires once per timer, only while the tab is hidden. Permission is requested only when you enable this."
          checked={settings.restNotification}
          onChange={async (v) => {
            updateSettings(userId, { restNotification: v });
            if (v && typeof Notification !== 'undefined' && Notification.permission === 'default') {
              try {
                await Notification.requestPermission();
              } catch {
                /* optional */
              }
            }
          }}
        />
        <Switch
          label="Daily digest"
          description="Groups unread notifications by kind into one rollup. Never marks them read."
          checked={settings.digest.enabled}
          onChange={(v) => updateSettings(userId, { digest: { ...settings.digest, enabled: v } })}
        />
      </div>
      {settings.digest.enabled && (
        <div className="mt-3 rounded-lg border border-white/[0.06] bg-ink-900/50 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-400">
            Today's digest
          </p>
          {digest.length === 0 ? (
            <p className="mt-1 text-xs text-ink-500">Nothing new to group today.</p>
          ) : (
            <ul className="mt-1.5 space-y-1.5">
              {digest.map((group) => (
                <li key={group.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-ink-200">
                    {group.title} · {group.count}
                  </span>
                  <button
                    type="button"
                    className="text-[11px] text-ink-400 hover:text-white"
                    onClick={() => {
                      updateSettings(userId, {
                        digest: {
                          ...settings.digest,
                          muted: muteKind(settings.digest.muted, group.type),
                        },
                      });
                      onToast(`${group.title} muted in the digest`);
                    }}
                  >
                    Mute
                  </button>
                </li>
              ))}
            </ul>
          )}
          {settings.digest.muted.length > 0 && (
            <p className="mt-2 text-[10px] text-ink-500">
              Muted: {settings.digest.muted.map((t) => DIGEST_KIND_LABEL[t]).join(', ')}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

export function BodyweightCard({ userId, unit }: { userId: string; unit: WeightUnit }) {
  const entries = bodyweightsFor(userId).slice(0, 5);
  const [kg, setKg] = useState('');
  const [date, setDate] = useState(toDateKey());
  const [error, setError] = useState('');
  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader
        title="Bodyweight"
        subtitle="Used for strength standards and projections"
        icon={Scale}
      />
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label={`Weight (${unit})`}>
          <Input type="number" min={1} value={kg} onChange={(e) => setKg(e.target.value)} />
        </Field>
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Button
          variant="secondary"
          onClick={() => {
            const value = Number(kg);
            if (!(value > 0)) {
              setError('Enter a bodyweight greater than zero.');
              return;
            }
            addBodyweight(userId, value, date);
            setKg('');
            setError('');
          }}
        >
          Add
        </Button>
      </div>
      {error && <p className="mt-1.5 text-xs text-ember">{error}</p>}
      <ul className="mt-2 space-y-1 text-xs text-ink-300">
        {entries.map((entry) => (
          <li key={entry.id} className="flex justify-between">
            <span>
              {prettyDate(entry.date + 'T00:00:00', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })}
            </span>
            <span className="font-mono">{formatWeight(entry.kg, unit)}</span>
          </li>
        ))}
        {entries.length === 0 && <li className="text-ink-500">No entries yet.</li>}
      </ul>
    </Card>
  );
}

export function PainFlagsCard({
  userId,
  onToast,
}: {
  userId: string;
  onToast: (m: string) => void;
}) {
  const flags = activePainFlagsFor(userId);
  const exercises = allExercises(userId);
  const [exerciseId, setExerciseId] = useState('');
  const [severity, setSeverity] = useState<PainSeverity>('mild');
  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader
        title="Pain flags"
        subtitle="Excluded from suggestions and substitutions while active"
        icon={HeartPulse}
      />
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label="Exercise">
          <Select value={exerciseId} onChange={(e) => setExerciseId(e.target.value)}>
            <option value="">Choose an exercise…</option>
            {exercises.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Severity">
          <Select value={severity} onChange={(e) => setSeverity(e.target.value as PainSeverity)}>
            <option value="mild">Mild — expires in 14 days</option>
            <option value="moderate">Moderate — expires in 14 days</option>
            <option value="severe">Severe — needs explicit re-enable</option>
          </Select>
        </Field>
        <Button
          variant="secondary"
          disabled={!exerciseId}
          onClick={() => {
            flagPain(userId, exerciseId, severity);
            onToast('Pain flag added');
            setExerciseId('');
          }}
        >
          Flag
        </Button>
      </div>
      <ul className="mt-3 space-y-1.5">
        {flags.map((flag) => {
          const state = painFlagState(flag);
          const exercise = exercises.find((e) => e.id === flag.exerciseId);
          return (
            <li
              key={flag.id}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.06] px-2.5 py-2 text-xs"
            >
              <span className="min-w-0 flex-1 truncate text-ink-200">
                {exercise?.name ?? flag.exerciseId}
              </span>
              <Badge tone={flag.severity === 'severe' ? 'ember' : 'neutral'}>
                {PAIN_SEVERITY_LABEL[flag.severity]}
              </Badge>
              <span className="text-[10px] text-ink-500">
                {state === 'expired'
                  ? 'Expired — still excluding'
                  : `Until ${prettyDate(flag.expiresAt)}`}
              </span>
              {flag.severity === 'severe' && (
                <button
                  type="button"
                  className="text-[11px] text-lime-300"
                  onClick={() => {
                    clearSeverePainFlag(userId, flag.exerciseId);
                    onToast('Severe flag cleared');
                  }}
                >
                  Re-enable
                </button>
              )}
              <button
                type="button"
                className="text-[11px] text-ink-400 hover:text-white"
                onClick={() => {
                  revokePainFlag(userId, flag.exerciseId);
                  onToast('Pain flag revoked');
                }}
              >
                Revoke
              </button>
            </li>
          );
        })}
        {flags.length === 0 && (
          <li className="text-xs text-ink-500">No active flags. Flag pain from a live session.</li>
        )}
      </ul>
    </Card>
  );
}

/** First names stay short; the rest are one tap away, never cut off. */
const NAMES_PREVIEW = 6;

function NameList({ title, names }: { title: string; names: string[] }) {
  const [open, setOpen] = useState(false);
  const shown = open ? names : names.slice(0, NAMES_PREVIEW);
  return (
    <div role="group" aria-label={title}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[11px] font-medium text-ink-200">
          {title} ({names.length})
        </p>
        {names.length > NAMES_PREVIEW && (
          <button
            type="button"
            className="shrink-0 px-1 py-1 text-[11px] text-lime-300"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? 'Show fewer' : `Show all ${names.length}`}
          </button>
        )}
      </div>
      <ul className="mt-1 space-y-0.5 text-[11px] text-ink-300">
        {shown.map((name, i) => (
          <li key={`${name}-${i}`} className="flex gap-1.5">
            <span aria-hidden="true" className="text-ink-500">
              •
            </span>
            <span className="min-w-0 break-words">{name || 'Untitled'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Plain lines for the confirmation panel: only what will really be added. */
function summaryLines(summary: TransferSummary): string[] {
  const lines: string[] = [];
  const add = (n: number, one: string, many: string) => {
    if (n > 0) lines.push(`${n} ${n === 1 ? one : many}`);
  };
  // Routine and workout counts sit in the list headings, so they are not repeated here.
  add(summary.records, 'personal record', 'personal records');
  add(summary.goals, 'goal', 'goals');
  add(summary.achievements, 'achievement', 'achievements');
  add(summary.schedule, 'scheduled session', 'scheduled sessions');
  add(summary.bodyweights, 'bodyweight entry', 'bodyweight entries');
  add(summary.painFlags, 'pain flag', 'pain flags');
  add(summary.programs, 'program', 'programs');
  if (summary.xpEntries > 0) {
    lines.push(`${summary.xpEntries} XP entries (+${summary.xpAmount} XP)`);
  }
  const hasNames = summary.routineNames.length > 0 || summary.workoutNames.length > 0;
  if (lines.length === 0 && !hasNames) {
    lines.push('No new records. This code is already in your account.');
  }
  return lines;
}

export function TransferCard({
  userId,
  onToast,
}: {
  userId: string;
  onToast: (m: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [code, setCode] = useState('');
  const [fallback, setFallback] = useState<string | null>(null);
  const [importCode, setImportCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showQr, setShowQr] = useState(false);
  const [pending, setPending] = useState<{ document: Database; summary: TransferSummary } | null>(
    null,
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const confirmRef = useRef<HTMLDivElement | null>(null);

  // On a phone the panel opens below the paste box, where the user cannot see
  // it. Bring it into view when it appears, clear of the sticky header.
  useEffect(() => {
    if (!pending) return;
    confirmRef.current?.scrollIntoView({ block: 'center' });
    confirmRef.current?.focus({ preventScroll: true });
  }, [pending]);

  useEffect(() => {
    if (!showQr || !code || !canvasRef.current) return;
    let cancelled = false;
    import('qrcode')
      .then((module) => {
        // Whole pixels per module: a fractional scale makes modules uneven and
        // real decoders then fail. A dense code is wide; the wrapper scrolls.
        const { size } = module.default.create(code, { errorCorrectionLevel: 'L' }).modules;
        // The QR standard asks for a 4-module quiet zone; a thin one makes
        // dense codes fail to decode.
        const margin = 4;
        // Dense codes need more pixels per module to decode reliably.
        const minScale = size > 160 ? 5 : 4;
        const scale = Math.max(minScale, Math.ceil(320 / (size + margin * 2)));
        const width = (size + margin * 2) * scale;
        return module.default.toCanvas(canvasRef.current!, code, {
          width,
          margin,
          errorCorrectionLevel: 'L',
          color: { dark: '#08090a', light: '#ffffff' },
        });
      })
      .catch(() => {
        if (!cancelled) onToast('Could not render the QR image', 'error');
      });
    return () => {
      cancelled = true;
    };
  }, [showQr, code, onToast]);

  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader
        title="Offline transfer code"
        subtitle="Move this account to another device with no server"
        icon={Wifi}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setError('');
            try {
              const result = await encodeTransferCode(db());
              setCode(result.code);
              setFallback(result.fallback ? (result.reason ?? 'Too large for a code.') : null);
              setShowQr(false);
            } finally {
              setBusy(false);
            }
          }}
        >
          Create transfer code
        </Button>
        <Button variant="ghost" onClick={() => downloadJson('forge-export.json', db())}>
          Download JSON instead
        </Button>
      </div>
      {fallback && (
        <p className="mt-2 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] p-2.5 text-[11px] leading-relaxed text-amber-200">
          {fallback}
        </p>
      )}
      {code && !fallback && (
        <div className="mt-3 space-y-2">
          <Field label={`Transfer code (${code.length} characters)`}>
            <textarea
              readOnly
              value={code}
              className="field h-24 font-mono text-[11px]"
              aria-label="Transfer code"
              onFocus={(e) => e.currentTarget.select()}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(code);
                  onToast('Transfer code copied');
                } catch {
                  onToast('Select the code and copy it manually', 'error');
                }
              }}
            >
              Copy code
            </Button>
            <Button size="sm" variant="ghost" icon={QrCode} onClick={() => setShowQr((v) => !v)}>
              {showQr ? 'Hide QR' : 'Show QR'}
            </Button>
          </div>
          {showQr && (
            <div className="overflow-x-auto rounded-lg bg-white p-2">
              <canvas ref={canvasRef} aria-label="Transfer code QR" role="img" />
            </div>
          )}
        </div>
      )}
      <div className="mt-4 border-t border-white/[0.06] pt-3">
        <Field label="Import a transfer code">
          <textarea
            value={importCode}
            onChange={(e) => setImportCode(e.target.value)}
            className="field h-20 font-mono text-[11px]"
            placeholder="Paste a FORGE transfer code"
          />
        </Field>
        {pending ? (
          <div
            ref={confirmRef}
            role="group"
            aria-label="Confirm import"
            tabIndex={-1}
            className="mt-2 rounded-lg border border-lime-300/25 bg-lime-300/[0.04] p-3 outline-none scroll-mt-24"
          >
            <p className="text-xs font-medium text-white">Check what will be added</p>
            {/* A long code must not push the buttons off the screen. */}
            <div className="mt-2 space-y-2 border-b border-white/[0.08] pb-2">
              {summaryLines(pending.summary).length > 0 && (
                <ul className="space-y-1 text-[11px] text-ink-300">
                  {summaryLines(pending.summary).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              )}
              {pending.summary.routineNames.length > 0 && (
                <NameList title="Routines" names={pending.summary.routineNames} />
              )}
              {pending.summary.workoutNames.length > 0 && (
                <NameList title="Workouts" names={pending.summary.workoutNames} />
              )}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-ink-500">
              Nothing already in your account is removed. Your XP total is recalculated from the
              combined history.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                size="sm"
                loading={busy}
                onClick={() => {
                  setBusy(true);
                  setError('');
                  try {
                    const merged = threeWayMerge(null, db(), pending.document);
                    replaceDatabase(merged);
                    // The cached XP total follows the ledger after the merge.
                    write((d) => {
                      const profile = d.profiles.find((p) => p.id === userId);
                      if (!profile) return;
                      profile.xp = d.xp
                        .filter((t) => t.userId === userId)
                        .reduce((sum, t) => sum + t.amount, 0);
                      profile.level = levelForXp(profile.xp);
                    });
                    setImportCode('');
                    setPending(null);
                    onToast('Transfer added to your account');
                  } catch {
                    setError('The transfer code could not be applied.');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Add to my account
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPending(null)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button
            className="mt-2"
            size="sm"
            loading={busy}
            disabled={!importCode.trim()}
            onClick={async () => {
              setBusy(true);
              setError('');
              try {
                const result = await decodeTransferCode(importCode);
                if (!result.ok) {
                  setError(result.error);
                  return;
                }
                // Re-own the code's training records to the account that
                // imports them: the code has no profile or credentials.
                const current = db();
                const adopted = adoptTransferDocument(result.document, userId, current);
                setPending({ document: adopted, summary: summariseTransfer(adopted, current) });
              } catch {
                setError('The transfer code could not be read.');
              } finally {
                setBusy(false);
              }
            }}
          >
            Import code
          </Button>
        )}
        {error && (
          <p role="alert" className="mt-2 text-xs text-ember">
            {error}
          </p>
        )}
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-ink-500">
        Codes carry your training records. Importing adds them to the account you are signed in to:
        workouts, routines, records, goals and XP become part of this account, so they show up here.
        Login details, the profile name, social data, custom exercises and progress photos never
        travel — photos stay on the sending device in IndexedDB.
      </p>
    </Card>
  );
}

/** Used by account deletion to clear the photo store. */
export async function purgePhotosForAccount(userId: string) {
  await deleteAllPhotos(userId);
}

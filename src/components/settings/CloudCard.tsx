import { useState } from 'react';
import { Cloud, CloudOff, HardDrive, RefreshCw, ShieldCheck } from 'lucide-react';
import { Badge, Card, SectionHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useCloudStatus } from '@/app/useCloud';
import { cloud } from '@/lib/backend';
import { timeAgo } from '@/lib/utils';

/**
 * Cloud backup status. With Supabase credentials present this drives the real
 * sync engine; without them it documents the local-only mode and never shows a
 * control that would do nothing.
 */
export function CloudCard() {
  const status = useCloudStatus();
  const [busy, setBusy] = useState(false);
  const enabled = cloud.enabled;
  const lastSync = cloud.lastSyncedAt();

  const tone =
    status === 'synced'
      ? 'lime'
      : status === 'error'
        ? 'ember'
        : status === 'disabled'
          ? 'neutral'
          : 'sky';

  const label =
    status === 'disabled'
      ? 'Local only'
      : status === 'signed-out'
        ? 'Not connected'
        : status === 'connecting'
          ? 'Connecting'
          : status === 'syncing'
            ? 'Syncing'
            : status === 'error'
              ? 'Sync error'
              : 'Up to date';

  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader
        title="Cloud backup"
        subtitle={enabled ? 'Supabase mirror of this account' : 'Your data stays on this device'}
        icon={enabled ? Cloud : HardDrive}
        action={<Badge tone={tone}>{label}</Badge>}
      />

      {!enabled ? (
        <div className="space-y-3">
          <p className="text-[11px] leading-relaxed text-ink-400">
            Every workout, routine and setting is stored locally. Set the two public Supabase values
            below to mirror this account to Postgres — no other code changes are required.
          </p>
          <div className="rounded-lg border border-white/[0.06] bg-ink-900/60 p-3 font-mono text-[11px] text-ink-300">
            VITE_SUPABASE_URL
            <br />
            VITE_SUPABASE_ANON_KEY
          </div>
          <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-ink-500">
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
            Only public keys belong in the browser. The service role key stays server-side.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[11px] text-ink-400">
            <span>Last successful sync</span>
            <span className="font-mono text-ink-200">{lastSync ? timeAgo(lastSync) : 'never'}</span>
          </div>

          {cloud.lastError && (
            <p className="rounded-lg border border-ember/25 bg-ember/[0.07] px-3 py-2 text-[11px] leading-relaxed text-ember">
              {cloud.lastError}
            </p>
          )}

          {status === 'signed-out' && (
            <p className="text-[11px] leading-relaxed text-ink-400">
              Sign in again with your email and password to reconnect cloud backup.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              icon={RefreshCw}
              loading={busy}
              disabled={status === 'signed-out' || status === 'disabled'}
              onClick={async () => {
                setBusy(true);
                try {
                  await cloud.syncNow();
                } finally {
                  setBusy(false);
                }
              }}
            >
              Sync now
            </Button>
            {status === 'signed-out' && (
              <span className="flex items-center gap-1.5 text-[10px] text-ink-500">
                <CloudOff className="h-3 w-3" /> Waiting for a cloud session
              </span>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

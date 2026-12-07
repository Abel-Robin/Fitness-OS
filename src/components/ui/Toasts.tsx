import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { cn } from '@/lib/utils';

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  if (!toasts.length) return null;
  const icons = { success: CheckCircle2, error: AlertTriangle, info: Info };
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-[60] flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-4 sm:bottom-6">
      {toasts.map((t) => {
        const Icon = icons[t.tone];
        return (
          <div
            key={t.id}
            role="status"
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-xl border px-3.5 py-3 shadow-lift backdrop-blur animate-fade-up',
              t.tone === 'error'
                ? 'border-ember/30 bg-ember/10 text-ember'
                : t.tone === 'info'
                  ? 'border-white/10 bg-ink-800/95 text-ink-100'
                  : 'border-lime-400/25 bg-ink-800/95 text-ink-50',
            )}
          >
            <Icon
              className={cn('mt-0.5 h-4 w-4 shrink-0', t.tone === 'success' && 'text-lime-400')}
            />
            <p className="flex-1 text-sm leading-snug">{t.message}</p>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-ink-400 transition-colors hover:text-white"
              aria-label="Dismiss"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

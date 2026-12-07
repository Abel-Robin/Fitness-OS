import { cn } from '@/lib/utils';

export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={cn('shrink-0', className)}
      aria-hidden
    >
      <rect width="32" height="32" rx="9" fill="#101316" />
      <rect
        x="0.5"
        y="0.5"
        width="31"
        height="31"
        rx="8.5"
        stroke="rgba(255,255,255,0.08)"
        fill="none"
      />
      <path d="M7.8 21.8 16 7.6l8.2 14.2h-3.9L16 13.9l-4.3 7.9H7.8Z" fill="#a8f21c" />
      <rect x="11.4" y="23.2" width="9.2" height="2.4" rx="1.2" fill="#a8f21c" opacity="0.5" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark size={30} />
      {!compact && (
        <div className="leading-none">
          <span className="font-display text-[17px] font-bold tracking-[0.14em] text-white">
            FORGE
          </span>
          <span className="mt-0.5 block text-[9px] font-medium uppercase tracking-[0.24em] text-lime-400/80">
            Performance
          </span>
        </div>
      )}
    </div>
  );
}

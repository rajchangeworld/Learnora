import { cn } from '../../lib/cn';

/** Learnora mark: an "L" drawn as a path with two milestones. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="currentColor" />
      <path d="M10 22.5V9.5M10 22.5h7" stroke="var(--color-canvas)" strokeWidth="3" strokeLinecap="round" />
      <circle cx="22.5" cy="22.5" r="2.6" fill="var(--color-muted)" />
      <circle cx="22.5" cy="13.5" r="2.6" fill="var(--color-brand-500)" />
    </svg>
  );
}

export function Logo({ inverse = false }: { inverse?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className={'text-fg'} />
      <span className={cn('text-[19px] font-semibold tracking-tight', inverse ? 'text-fg' : 'text-fg')}>Learnora</span>
    </span>
  );
}

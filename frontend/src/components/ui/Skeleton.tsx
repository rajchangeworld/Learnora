import { cn } from '../../lib/cn';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-shimmer rounded-lg bg-[linear-gradient(90deg,var(--color-line)_0%,#f1f2f8_50%,var(--color-line)_100%)] bg-[length:200%_100%]',
        className,
      )}
    />
  );
}

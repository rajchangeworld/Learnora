import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

type Tone = 'neutral' | 'brand' | 'leaf' | 'warn';

const tones: Record<Tone, string> = {
  neutral: 'bg-white/5 text-muted',
  brand: 'bg-brand-50 text-brand-700',
  leaf: 'bg-leaf-50 text-leaf-700',
  warn: 'bg-warn-50 text-warn-600',
};

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium', tones[tone], className)}>
      {children}
    </span>
  );
}

/** Small shared building blocks used across student and admin pages. */
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn';
import { STATUS_LABELS } from '../../lib/format';
import { Button } from './Button';

export function PageHeader({ title, description, actions, crumbs }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; crumbs?: { to?: string; label: string }[] }) {
  return (
    <div className="mb-8">
      {crumbs && <Breadcrumbs items={crumbs} />}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
          {description && <p className="mt-2 max-w-2xl text-muted">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Breadcrumbs({ items }: { items: { to?: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-sm text-muted">
      {items.map((c, i) => (
        <span key={i} className="flex items-center gap-1.5">
          {i > 0 && <ChevronRight className="size-3.5" aria-hidden="true" />}
          {c.to ? (
            <Link to={c.to} className="hover:text-fg">
              {c.label}
            </Link>
          ) : (
            <span aria-current="page" className="text-fg">
              {c.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            '-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors',
            value === t.value ? 'border-brand-500 text-fg' : 'border-transparent text-muted hover:text-fg',
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="rounded-full bg-raised px-1.5 text-xs text-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function ProgressBar({ value, className, tone = 'leaf' }: { value: number; className?: string; tone?: 'leaf' | 'brand' }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={cn('h-2 overflow-hidden rounded-full bg-raised', className)} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn('h-full rounded-full transition-[width] duration-500', tone === 'leaf' ? 'bg-leaf-500' : 'bg-brand-500')} style={{ width: `${v}%` }} />
    </div>
  );
}

const STATUS_TONE: Record<string, string> = {
  draft: 'bg-white/5 text-muted',
  under_review: 'bg-warn-50 text-warn-600',
  verified: 'bg-brand-50 text-brand-700',
  published: 'bg-leaf-50 text-leaf-700',
  archived: 'bg-white/5 text-muted line-through',
};
export function StatusPill({ status }: { status?: string }) {
  const s = status ?? 'draft';
  return <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium', STATUS_TONE[s])}>{STATUS_LABELS[s] ?? s}</span>;
}

/** Where a resource came from. "Official" only for official sources; sample content is always flagged. */
export function SourceTag({ source }: { source?: { kind?: string; name?: string; isSample?: boolean; url?: string } }) {
  if (!source) return null;
  if (source.isSample || source.kind === 'sample')
    return <span className="inline-flex rounded-full bg-warn-50 px-2.5 py-0.5 text-xs font-medium text-warn-600">Sample content</span>;
  const label = source.kind === 'official' ? `Official · ${source.name}` : source.name;
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium', source.kind === 'official' ? 'bg-leaf-50 text-leaf-700' : 'bg-white/5 text-muted')}>
      {label}
    </span>
  );
}

export function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="mt-6 flex items-center justify-center gap-3">
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft className="size-4" /> Previous
      </Button>
      <span className="text-sm text-muted">
        Page {page} of {totalPages}
      </span>
      <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Next <ChevronRight className="size-4" />
      </Button>
    </nav>
  );
}

const fieldBase =
  'w-full rounded-xl border border-line bg-raised px-3.5 text-[15px] text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-brand-500 focus:ring-4 focus:ring-brand-100';

export function Select({ label, error, className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label?: string; error?: string }) {
  return (
    <label className={cn('block', className)}>
      {label && <span className="mb-1.5 block text-sm font-medium text-fg">{label}</span>}
      <select className={cn(fieldBase, 'h-11', error && 'border-danger-600')} {...rest}>
        {children}
      </select>
      {error && <span className="mt-1 block text-sm text-danger-600">{error}</span>}
    </label>
  );
}

export function TextArea({ label, error, hint, className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; error?: string; hint?: ReactNode }) {
  return (
    <label className={cn('block', className)}>
      {label && <span className="mb-1.5 block text-sm font-medium text-fg">{label}</span>}
      <textarea className={cn(fieldBase, 'min-h-28 py-3 leading-relaxed', error && 'border-danger-600')} {...rest} />
      {error ? <span className="mt-1 block text-sm text-danger-600">{error}</span> : hint ? <span className="mt-1 block text-sm text-muted">{hint}</span> : null}
    </label>
  );
}

export function Input({ label, error, hint, className, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string; hint?: ReactNode }) {
  return (
    <label className={cn('block', className)}>
      {label && <span className="mb-1.5 block text-sm font-medium text-fg">{label}</span>}
      <input className={cn(fieldBase, 'h-11', error && 'border-danger-600')} {...rest} />
      {error ? <span className="mt-1 block text-sm text-danger-600">{error}</span> : hint ? <span className="mt-1 block text-sm text-muted">{hint}</span> : null}
    </label>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn('flex max-h-[90dvh] w-full flex-col rounded-t-2xl border border-line bg-surface shadow-raised outline-none sm:rounded-2xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg">
            <X className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-4">{footer}</div>}
      </div>
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-fg">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

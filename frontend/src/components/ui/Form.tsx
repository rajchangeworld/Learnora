import { AlertCircle, CheckCircle2, Eye, EyeOff, Info } from 'lucide-react';
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

const inputBase =
  'h-12 w-full rounded-xl border bg-surface px-4 text-[15px] text-ink outline-none transition-colors ' +
  'placeholder:text-muted/80 focus:border-brand-600 focus:ring-4 focus:ring-brand-100 disabled:bg-canvas disabled:text-muted';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: ReactNode;
}

export function TextField({ label, error, hint, className, id, ...rest }: FieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
  return (
    <div className={className}>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-fg">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(inputBase, error ? 'border-danger-600' : 'border-line')}
        {...rest}
      />
      <FieldMessage id={inputId} error={error} hint={hint} />
    </div>
  );
}

export function PasswordField({ label, error, hint, className, id, ...rest }: FieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [visible, setVisible] = useState(false);
  return (
    <div className={className}>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-fg">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
          className={cn(inputBase, 'pr-12', error ? 'border-danger-600' : 'border-line')}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg"
        >
          {visible ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
        </button>
      </div>
      <FieldMessage id={inputId} error={error} hint={hint} />
    </div>
  );
}

function FieldMessage({ id, error, hint }: { id: string; error?: string; hint?: ReactNode }) {
  if (error)
    return (
      <p id={`${id}-error`} className="mt-1.5 flex items-start gap-1.5 text-sm text-danger-600">
        <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {error}
      </p>
    );
  if (hint)
    return (
      <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">
        {hint}
      </p>
    );
  return null;
}

type AlertTone = 'error' | 'success' | 'info';

export function Alert({ tone = 'info', children, className }: { tone?: AlertTone; children: ReactNode; className?: string }) {
  const styles: Record<AlertTone, string> = {
    error: 'border-danger-600/20 bg-danger-50 text-danger-600',
    success: 'border-leaf-500/25 bg-leaf-50 text-leaf-700',
    info: 'border-gold-400/40 bg-gold-50 text-ink',
  };
  const Icon = tone === 'error' ? AlertCircle : tone === 'success' ? CheckCircle2 : Info;
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-xl border p-3.5 text-sm leading-relaxed', styles[tone], className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Big, tappable radio option — used in register and onboarding. */
export function ChoiceCard({
  name,
  value,
  checked,
  onChange,
  title,
  description,
  icon,
  size = 'md',
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: (value: string) => void;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  size?: 'md' | 'lg';
}) {
  return (
    <label
      className={cn(
        'relative flex cursor-pointer items-start gap-3 rounded-xl border bg-surface transition-[border-color,box-shadow,background-color]',
        size === 'lg' ? 'p-4 sm:p-5' : 'p-3.5',
        checked ? 'border-brand-600 bg-brand-50 ring-4 ring-brand-100' : 'border-line hover:border-brand-200',
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={() => onChange(value)} className="peer sr-only" />
      {icon && <span className="shrink-0">{icon}</span>}
      <span className="min-w-0">
        <span className="block font-semibold text-fg">{title}</span>
        {description && <span className="mt-0.5 block text-sm text-muted">{description}</span>}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'ml-auto mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2',
          checked ? 'border-brand-600 bg-brand-600' : 'border-line',
        )}
      >
        {checked && <span className="size-2 rounded-full bg-canvas" />}
      </span>
      <span className="pointer-events-none absolute inset-0 rounded-xl peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-600" />
    </label>
  );
}

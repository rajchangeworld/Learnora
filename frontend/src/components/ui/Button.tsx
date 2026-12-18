import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { cn } from '../../lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'inverse';
type Size = 'sm' | 'md' | 'lg';

const base =
  'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors duration-150 ' +
  'disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap';

const variants: Record<Variant, string> = {
  primary: 'bg-fg text-canvas hover:bg-fg/90 active:bg-fg/80 shadow-card',
  secondary: 'bg-surface text-fg border border-line hover:border-brand-200 hover:bg-brand-50',
  ghost: 'text-ink hover:bg-white/5',
  inverse: 'bg-fg text-canvas hover:bg-fg/90',
};

const sizes: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-sm',
  md: 'h-11 px-5 text-[15px]',
  lg: 'h-12 px-6 text-base',
};

interface StyleProps {
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
}

export function buttonClasses({ variant = 'primary', size = 'md', className }: Omit<StyleProps, 'children'>) {
  return cn(base, variants[variant], sizes[size], className);
}

export function Button({ variant, size, className, ...rest }: StyleProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={buttonClasses({ variant, size, className })} {...rest} />;
}

export function ButtonLink({ variant, size, className, ...rest }: StyleProps & LinkProps) {
  return <Link className={buttonClasses({ variant, size, className })} {...rest} />;
}

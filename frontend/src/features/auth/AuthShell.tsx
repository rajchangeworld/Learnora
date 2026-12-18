import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../../components/ui/Logo';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

/**
 * Sign-in, sign-up, password, consent and onboarding screens.
 * Large screens: illustration panel on the left, form on the right (uses the full width).
 * Phones: just the form.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  wide = false,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useDocumentMeta(title);
  return (
    <div className="grid min-h-dvh bg-canvas lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden overflow-hidden border-r border-line bg-surface lg:flex lg:flex-col lg:justify-between lg:p-10 2xl:p-14">
        <Link to="/" aria-label="Learnora home" className="w-fit rounded-lg">
          <Logo />
        </Link>
        <img src="/images/auth-path.svg" alt="An open book with a path of milestones rising to a graduation cap" width={560} height={600} className="mx-auto my-6 w-full max-w-[520px]" />
        <div>
          <p className="text-2xl font-semibold text-fg 2xl:text-3xl">Your learning journey starts here.</p>
          <p className="mt-2 max-w-md text-muted">Notes, tests, papers and board updates for your board, class and language.</p>
        </div>
      </aside>

      <div className="flex flex-col items-center px-4 pb-12 pt-6 sm:px-6 sm:pt-10 lg:justify-center lg:py-12">
        <Link to="/" aria-label="Learnora home" className="rounded-lg lg:hidden">
          <Logo />
        </Link>
        <main
          id="main"
          className={`mt-6 w-full ${wide ? 'max-w-xl' : 'max-w-md'} overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface shadow-raised sm:mt-8 lg:mt-0`}
        >
          <div className="h-px bg-[linear-gradient(90deg,transparent,var(--color-brand-500),transparent)]" />
          <div className="p-5 sm:p-8">
            <h1 className="text-2xl font-semibold sm:text-[1.75rem]">{title}</h1>
            {subtitle && <p className="mt-2 text-[15px] leading-relaxed text-muted">{subtitle}</p>}
            <div className="mt-7">{children}</div>
          </div>
        </main>
        {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
      </div>
    </div>
  );
}

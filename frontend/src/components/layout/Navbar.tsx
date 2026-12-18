import { Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../features/auth/AuthContext';
import { cn } from '../../lib/cn';
import { ButtonLink } from '../ui/Button';
import { Container } from '../ui/Container';
import { Logo } from '../ui/Logo';

export const NAV_LINKS = [
  { to: '/boards', label: 'Boards' },
  { to: '/papers', label: 'Question papers' },
  { to: '/news', label: 'Board news' },
  { to: '/about', label: 'About' },
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();
  const { status } = useAuth();
  const authed = status === 'authenticated';

  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b transition-colors duration-200',
        scrolled || open ? 'border-line bg-surface/90 backdrop-blur-md' : 'border-transparent bg-canvas',
      )}
    >
      <Container className="flex h-16 items-center justify-between">
        <Link to="/" aria-label="Learnora home" className="rounded-lg">
          <Logo />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                cn(
                  'rounded-lg px-3 py-2 text-[15px] font-medium transition-colors',
                  isActive ? 'text-fg' : 'text-muted hover:text-fg',
                )
              }
            >
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {authed ? (
            <ButtonLink to="/dashboard" size="sm">
              My dashboard
            </ButtonLink>
          ) : (
            <>
              <ButtonLink to="/login" variant="ghost" size="sm">
                Log in
              </ButtonLink>
              <ButtonLink to="/register" size="sm">
                Get started
              </ButtonLink>
            </>
          )}
        </div>

        <button
          type="button"
          className="grid size-10 place-items-center rounded-lg text-fg hover:bg-white/5 md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </Container>

      {open && (
        <nav id="mobile-menu" aria-label="Mobile" className="border-t border-line bg-surface md:hidden">
          <Container className="flex flex-col gap-1 py-4">
            {NAV_LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  cn('rounded-lg px-3 py-3 text-base font-medium', isActive ? 'bg-brand-50 text-brand-700' : 'text-ink hover:bg-white/5')
                }
              >
                {l.label}
              </NavLink>
            ))}
            {authed ? (
              <ButtonLink to="/dashboard" className="mt-3">
                My dashboard
              </ButtonLink>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <ButtonLink to="/login" variant="secondary">
                  Log in
                </ButtonLink>
                <ButtonLink to="/register">Get started</ButtonLink>
              </div>
            )}
          </Container>
        </nav>
      )}
    </header>
  );
}

import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Container } from '../../components/ui/Container';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAuth } from './AuthContext';

function SessionLoading() {
  return (
    <Container className="space-y-4 py-16" aria-busy="true" aria-label="Checking your session">
      <Skeleton className="h-9 w-1/3" />
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="h-40 w-full" />
    </Container>
  );
}

/** Signed-in users only; others go to /login and come back afterwards. */
export function RequireAuth({ children }: { children?: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <SessionLoading />;
  if (status === 'guest') {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return children ?? <Outlet />;
}

/** Sends students who haven't picked board/class yet to onboarding. */
export function RequireOnboarded({ children }: { children?: ReactNode }) {
  const { user } = useAuth();
  // Staff accounts don't need a board/class to use the admin side.
  if (user && !user.onboardingCompleted && user.role === 'student') return <Navigate to="/onboarding" replace />;
  return children ?? <Outlet />;
}

/** Login/register pages: signed-in users skip straight to the app. */
export function GuestOnly({ children }: { children?: ReactNode }) {
  const { status, user } = useAuth();
  if (status === 'loading') return <SessionLoading />;
  if (status === 'authenticated') return <Navigate to={homeFor(user)} replace />;
  return children ?? <Outlet />;
}

/** Only allow same-site relative paths as post-login redirects (no open redirects). */
export function safeNext(next: string | null, fallback: string): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  return next;
}

/** Where a signed-in user should land. */
export function homeFor(user: { role: string; onboardingCompleted: boolean } | null): string {
  if (!user) return '/login';
  if (user.role !== 'student' && !user.onboardingCompleted) return '/admin';
  return user.onboardingCompleted ? '/dashboard' : '/onboarding';
}

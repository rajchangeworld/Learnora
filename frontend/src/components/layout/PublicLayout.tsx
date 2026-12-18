import { Suspense, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Skeleton } from '../ui/Skeleton';
import { Container } from '../ui/Container';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

function PageFallback() {
  return (
    <Container className="space-y-4 py-16" aria-busy="true" aria-label="Loading page">
      <Skeleton className="h-10 w-1/2" />
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-48 w-full" />
    </Container>
  );
}

export function PublicLayout({ contained = false }: { contained?: boolean }) {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow-raised"
      >
        Skip to content
      </a>
      <Navbar />
      <main id="main" className="flex-1">
        <Suspense fallback={<PageFallback />}>
          {contained ? (
            <Container className="py-10">
              <Outlet />
            </Container>
          ) : (
            <Outlet />
          )}
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

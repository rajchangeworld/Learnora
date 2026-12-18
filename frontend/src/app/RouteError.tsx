import { AlertTriangle } from 'lucide-react';
import { isRouteErrorResponse, useRouteError } from 'react-router-dom';

/** Shown instead of a raw stack trace if a page crashes. */
export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  if (import.meta.env.DEV) console.error(error);
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4">
      <div className="max-w-md rounded-[var(--radius-panel)] border border-line bg-surface p-8 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-danger-50 text-danger-600">
          <AlertTriangle className="size-6" />
        </span>
        <h1 className="mt-5 text-xl font-semibold">{notFound ? 'Page not found' : 'Something went wrong on this page'}</h1>
        <p className="mt-2 text-sm text-muted">Please reload. If it keeps happening, go back to the dashboard and try again.</p>
        <div className="mt-6 flex justify-center gap-2">
          <button onClick={() => window.location.reload()} className="h-10 rounded-xl bg-fg px-4 text-sm font-medium text-canvas">
            Reload
          </button>
          <a href="/" className="grid h-10 place-items-center rounded-xl border border-line px-4 text-sm font-medium">
            Home
          </a>
        </div>
      </div>
    </div>
  );
}

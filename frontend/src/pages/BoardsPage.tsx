import { MapPin, Search, SearchX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Container } from '../components/ui/Container';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../components/ui/States';
import { BoardCard, BoardCardSkeleton } from '../features/boards/BoardCard';
import { useBoards, useJurisdictions } from '../features/boards/boardsApi';
import { cn } from '../lib/cn';
import type { BoardCategory } from '../lib/types';
import { useDocumentMeta } from '../lib/useDocumentMeta';

const TABS: { value: '' | BoardCategory; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'central', label: 'National' },
  { value: 'state', label: 'State boards' },
  { value: 'other', label: 'Other' },
];

const PAGE_SIZE = 12;

export default function BoardsPage() {
  useDocumentMeta('Explore boards', 'Browse CBSE, CISCE, State Boards and other school education boards in India on Learnora.');
  const [params, setParams] = useSearchParams();
  const category = (params.get('category') ?? '') as '' | BoardCategory;
  const state = params.get('state') ?? '';
  const q = params.get('q') ?? '';
  const page = Number(params.get('page') ?? '1') || 1;

  const [draft, setDraft] = useState(q);
  useEffect(() => {
    setDraft(q);
  }, [q]);

  // debounce typing into the URL
  useEffect(() => {
    if (draft === q) return;
    const t = setTimeout(() => update({ q: draft || undefined, page: undefined }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  function update(next: Record<string, string | undefined>) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    setParams(p, { replace: true });
  }

  const boards = useBoards({ category: category || undefined, jurisdiction: state || undefined, q: q || undefined, page, limit: PAGE_SIZE });
  const jurisdictions = useJurisdictions();
  const regions = jurisdictions.data?.filter((j) => j.type !== 'national') ?? [];
  const selectedState = regions.find((r) => r.code === state);

  return (
    <>
      <section className="border-b border-line bg-surface">
        <Container className="py-12 sm:py-16">
          <p className="text-sm font-semibold text-brand-600">Explore</p>
          <h1 className="mt-2 text-4xl font-semibold sm:text-5xl">Education boards</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">
            Find your board to see the classes, subjects and resources available. Boards marked “coming soon” are set up
            and waiting for verified content.
          </p>

          <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div role="tablist" aria-label="Board type" className="flex gap-1 overflow-x-auto rounded-xl bg-canvas p-1">
              {TABS.map((t) => (
                <button
                  key={t.label}
                  role="tab"
                  aria-selected={category === t.value}
                  onClick={() => update({ category: t.value || undefined, page: undefined })}
                  className={cn(
                    'whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors',
                    category === t.value ? 'bg-surface text-fg shadow-card' : 'text-muted hover:text-fg',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <label className="relative block w-full lg:max-w-sm">
              <span className="sr-only">Search boards</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                type="search"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Search by name or abbreviation"
                maxLength={80}
                className="h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-4 text-[15px] outline-none transition-colors placeholder:text-muted focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
              />
            </label>
          </div>

          {selectedState && (
            <div className="mt-4 flex items-center gap-2 text-sm">
              <span className="text-muted">Showing boards in</span>
              <span className="font-medium text-fg">{selectedState.name}</span>
              <button className="text-brand-600 hover:underline" onClick={() => update({ state: undefined, page: undefined })}>
                Clear
              </button>
            </div>
          )}
        </Container>
      </section>

      <Container className="py-12">
        {boards.loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {Array.from({ length: 6 }, (_, i) => (
              <BoardCardSkeleton key={i} />
            ))}
          </div>
        ) : boards.error ? (
          <ErrorState message={boards.error.message} onRetry={boards.reload} />
        ) : !boards.data?.length ? (
          <EmptyState
            icon={SearchX}
            title={selectedState ? `No boards listed for ${selectedState.name} yet` : 'No boards match'}
            description={
              selectedState
                ? 'State boards are added once their details are checked against the official website.'
                : 'Try a different search or category.'
            }
            action={
              <Button variant="secondary" size="sm" onClick={() => setParams({}, { replace: true })}>
                Show all boards
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {boards.data.map((b) => (
                <BoardCard key={b._id} board={b} />
              ))}
            </div>
            {boards.meta && boards.meta.totalPages > 1 && (
              <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-3">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>
                  Previous
                </Button>
                <span className="text-sm text-muted">
                  Page {boards.meta.page} of {boards.meta.totalPages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= boards.meta.totalPages}
                  onClick={() => update({ page: String(page + 1) })}
                >
                  Next
                </Button>
              </nav>
            )}
          </>
        )}

        {/* State directory */}
        <section className="mt-20" aria-labelledby="states-heading">
          <h2 id="states-heading" className="text-2xl font-semibold">
            Browse by state or union territory
          </h2>
          <p className="mt-2 text-muted">National boards such as CBSE and CISCE are available everywhere. Pick a state to see its own board.</p>
          {jurisdictions.loading ? (
            <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 12 }, (_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : jurisdictions.error ? (
            <div className="mt-6">
              <ErrorState message={jurisdictions.error.message} onRetry={jurisdictions.reload} />
            </div>
          ) : (
            <ul className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {regions.map((r) => (
                <li key={r._id}>
                  <Card
                    className={cn(
                      'transition-colors hover:border-brand-200',
                      state === r.code && 'border-brand-500 bg-brand-50',
                    )}
                  >
                    <button
                      onClick={() => {
                        update({ state: r.code, category: undefined, q: undefined, page: undefined });
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <MapPin className="size-4 shrink-0 text-muted" aria-hidden="true" />
                        <span className="truncate text-sm font-medium text-fg">{r.name}</span>
                      </span>
                      <span className="shrink-0 text-xs text-muted">
                        {r.boardCount ? `${r.boardCount} board${r.boardCount > 1 ? 's' : ''}` : 'Soon'}
                      </span>
                    </button>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      </Container>
    </>
  );
}

import { ChevronRight, ExternalLink, Info, Languages, MapPin, ShieldCheck } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';
import { Container } from '../components/ui/Container';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/States';
import { AvailabilityBadge } from '../features/boards/BoardCard';
import { useBoard, useBoardClasses } from '../features/boards/boardsApi';
import type { BoardClass, SchoolStage } from '../lib/types';
import { useDocumentMeta } from '../lib/useDocumentMeta';
import NotFoundPage from './NotFoundPage';

const STAGE_INFO: Record<SchoolStage, { title: string; text: string }> = {
  foundation: { title: 'Foundation', text: 'Classes 1–5' },
  middle: { title: 'Middle school', text: 'Classes 6–8' },
  secondary: { title: 'Secondary', text: 'Classes 9–10' },
  senior_secondary: { title: 'Senior secondary', text: 'Classes 11–12' },
};

function groupByStage(classes: BoardClass[]) {
  const groups = new Map<SchoolStage, BoardClass[]>();
  for (const c of classes) groups.set(c.stage, [...(groups.get(c.stage) ?? []), c]);
  return [...groups.entries()];
}

export default function BoardDetailPage() {
  const { slug } = useParams();
  const board = useBoard(slug);
  const classes = useBoardClasses(board.data?._id);
  useDocumentMeta(board.data ? `${board.data.abbreviation} — ${board.data.name}` : 'Board', board.data?.description);

  if (board.error?.status === 404) return <NotFoundPage />;

  return (
    <>
      <section className="border-b border-line bg-surface">
        <Container className="py-10 sm:py-14">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-muted">
            <Link to="/" className="hover:text-fg">
              Home
            </Link>
            <ChevronRight className="size-3.5" aria-hidden="true" />
            <Link to="/boards" className="hover:text-fg">
              Boards
            </Link>
            <ChevronRight className="size-3.5" aria-hidden="true" />
            <span aria-current="page" className="text-fg">
              {board.data?.abbreviation ?? '…'}
            </span>
          </nav>

          {board.loading ? (
            <div className="mt-6 space-y-3">
              <Skeleton className="h-12 w-2/3" />
              <Skeleton className="h-5 w-1/2" />
            </div>
          ) : board.error ? (
            <div className="mt-6">
              <ErrorState message={board.error.message} onRetry={board.reload} />
            </div>
          ) : (
            board.data && (
              <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="grid h-12 min-w-12 place-items-center rounded-xl border border-line bg-raised px-3 font-semibold text-fg">
                      {board.data.abbreviation}
                    </span>
                    <AvailabilityBadge availability={board.data.availability} />
                    {board.data.verification?.status === 'verified' && (
                      <Badge tone="leaf">
                        <ShieldCheck className="size-3" aria-hidden="true" /> Details verified
                      </Badge>
                    )}
                  </div>
                  <h1 className="mt-4 text-3xl font-semibold sm:text-4xl">{board.data.name}</h1>
                  {board.data.description && <p className="mt-3 max-w-2xl text-lg text-muted">{board.data.description}</p>}
                  <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="size-4" aria-hidden="true" />
                      {board.data.jurisdiction.type === 'national' ? 'All India' : board.data.jurisdiction.name}
                    </span>
                    {board.data.mediums.length > 0 && (
                      <span className="inline-flex items-center gap-1.5">
                        <Languages className="size-4" aria-hidden="true" />
                        {board.data.mediums.map((m) => m.name).join(', ')} medium
                      </span>
                    )}
                  </div>
                </div>
                {board.data.officialWebsite && (
                  <a
                    href={board.data.officialWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-brand-600 hover:underline lg:self-auto"
                  >
                    Official website <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            )
          )}
        </Container>
      </section>

      <Container className="py-12">
        {board.data?.availability === 'coming_soon' && (
          <div className="mb-10 flex gap-3 rounded-[var(--radius-card)] border border-warn-600/20 bg-warn-50 p-4 text-sm">
            <Info className="mt-0.5 size-4 shrink-0 text-warn-600" aria-hidden="true" />
            <p className="text-ink">
              <strong className="font-semibold">Content for {board.data.abbreviation} is on its way.</strong> The board is
              set up on Learnora, but notes, papers and tests appear here only after they’ve been reviewed and verified.
            </p>
          </div>
        )}

        <h2 className="text-2xl font-semibold">Classes</h2>
        {classes.loading || board.loading ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-20" />
            ))}
          </div>
        ) : classes.error ? (
          <div className="mt-6">
            <ErrorState message={classes.error.message} onRetry={classes.reload} />
          </div>
        ) : !classes.data?.length ? (
          <p className="mt-4 text-muted">Classes for this board haven’t been listed yet.</p>
        ) : (
          <div className="mt-6 space-y-8">
            {groupByStage(classes.data).map(([stage, items]) => (
              <section key={stage} aria-label={STAGE_INFO[stage].title}>
                <h3 className="text-sm font-semibold text-muted">
                  {STAGE_INFO[stage].title} <span className="font-normal">· {STAGE_INFO[stage].text}</span>
                </h3>
                <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                  {items.map((c) => (
                    <li key={c.level}>
                      <Card className="flex h-full flex-col p-4">
                        <span className="text-xs text-muted">Class</span>
                        <span className="text-2xl font-semibold text-fg">{c.level}</span>
                        {c.streams.length > 0 && (
                          <span className="mt-1 text-xs capitalize text-muted">{c.streams.join(' · ')}</span>
                        )}
                      </Card>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Container>
    </>
  );
}

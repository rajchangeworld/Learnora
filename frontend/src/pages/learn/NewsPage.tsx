import { ExternalLink, Newspaper, ShieldCheck } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { PageHeader, Pagination, Select } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useBoards } from '../../features/boards/boardsApi';
import { api } from '../../lib/api';
import { formatDate, NEWS_CATEGORY_LABELS } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface Item {
  _id: string;
  title: string;
  summary: string;
  category: string;
  publishedAt: string;
  officialUrl: string;
  attachmentUrl?: string;
  board?: { abbreviation: string; name?: string };
  verification?: { status: string; checkedAt?: string };
}

export function NewsListPage() {
  useDocumentMeta('Board news', 'Official board notifications — date sheets, results, admit cards and circulars — each linked to its source.');
  const [params, setParams] = useSearchParams();
  const boards = useBoards({ limit: 100 });
  const f = Object.fromEntries(params) as Record<string, string>;
  const page = Number(f.page ?? 1);
  const res = useApi<Item[]>((s) => api.get('/announcements', { board: f.board, category: f.category, page, limit: 15 }, s), [f.board, f.category, page]);

  return (
    <>
      <PageHeader title="Board news" description="Short summaries of official notices. Always check the original notice on the board’s website — we link to it on every item." />
      <div className="mb-6 grid max-w-xl gap-3 sm:grid-cols-2">
        <Select label="Board" value={f.board ?? ''} onChange={(e) => setParams(e.target.value ? { ...f, board: e.target.value, page: '1' } : { ...f, board: '', page: '1' })}>
          <option value="">All boards</option>
          {boards.data?.map((b) => (
            <option key={b._id} value={b._id}>
              {b.abbreviation}
            </option>
          ))}
        </Select>
        <Select label="Category" value={f.category ?? ''} onChange={(e) => setParams({ ...f, category: e.target.value, page: '1' })}>
          <option value="">All categories</option>
          {Object.entries(NEWS_CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>
      {res.loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : res.error ? (
        <ErrorState message={res.error.message} onRetry={res.reload} />
      ) : !res.data?.length ? (
        <EmptyState icon={Newspaper} title="No notices yet" description="We post board notices only after checking them against the official website." />
      ) : (
        <>
          <div className="space-y-3">
            {res.data.map((n) => (
              <Card key={n._id} interactive className="relative p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  {n.board && <span className="font-semibold text-fg">{n.board.abbreviation}</span>}
                  <span className="rounded-full bg-white/5 px-2 py-0.5">{NEWS_CATEGORY_LABELS[n.category]}</span>
                  <span>{formatDate(n.publishedAt)}</span>
                </div>
                <h2 className="mt-2 text-lg font-semibold">
                  <Link to={`/news/${n._id}`} className="after:absolute after:inset-0">
                    {n.title}
                  </Link>
                </h2>
                <p className="mt-1 line-clamp-2 text-sm text-muted">{n.summary}</p>
              </Card>
            ))}
          </div>
          <Pagination page={page} totalPages={res.meta?.totalPages ?? 1} onChange={(p) => setParams({ ...f, page: String(p) })} />
        </>
      )}
    </>
  );
}

export function NewsDetailPage() {
  const { id } = useParams();
  const res = useApi<Item>((s) => api.get(`/announcements/${id}`, undefined, s), [id]);
  useDocumentMeta(res.data?.title ?? 'Board news', res.data?.summary);
  if (res.loading) return <Skeleton className="h-64" />;
  if (res.error) return <ErrorState message={res.error.message} onRetry={res.reload} />;
  const n = res.data!;
  return (
    <article className="w-full">
      <PageHeader crumbs={[{ to: '/news', label: 'Board news' }, { label: NEWS_CATEGORY_LABELS[n.category] ?? 'Notice' }]} title={n.title} />
      <div className="-mt-5 mb-6 flex flex-wrap items-center gap-3 text-sm text-muted">
        {n.board && <span className="font-medium text-fg">{n.board.name ?? n.board.abbreviation}</span>}
        <span>Published {formatDate(n.publishedAt)}</span>
        {n.verification?.status === 'verified' && (
          <span className="inline-flex items-center gap-1 text-leaf-700">
            <ShieldCheck className="size-4" /> Checked against the official site {n.verification.checkedAt && `on ${formatDate(n.verification.checkedAt)}`}
          </span>
        )}
      </div>
      <Card className="p-6">
        <p className="whitespace-pre-line leading-relaxed text-ink">{n.summary}</p>
      </Card>
      <div className="mt-6 flex flex-wrap gap-3">
        <a href={n.officialUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-fg px-4 py-2.5 text-sm font-medium text-canvas hover:bg-fg/90">
          Read the official notice <ExternalLink className="size-4" />
        </a>
        {n.attachmentUrl && (
          <a href={n.attachmentUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:bg-white/5">
            Official PDF <ExternalLink className="size-4" />
          </a>
        )}
      </div>
      <p className="mt-6 text-xs text-muted">This is a summary written by Learnora. The official notice is the final word.</p>
    </article>
  );
}

import { PlayCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Input, PageHeader, Pagination } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../../features/auth/AuthContext';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface VideoRow {
  _id: string;
  youtubeId: string;
  title: string;
  durationMinutes?: number;
  chapter?: { title: string };
  subject?: { name: string };
  source?: { name?: string };
}

export function VideoCard({ v }: { v: VideoRow }) {
  return (
    <Link to={`/videos/${v._id}`} className="group overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface transition-colors hover:border-white/20">
      <div className="relative">
        <img src={`https://i.ytimg.com/vi/${v.youtubeId}/mqdefault.jpg`} alt="" loading="lazy" className="aspect-video w-full object-cover" />
        {v.durationMinutes ? <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-[11px] text-fg">{v.durationMinutes} min</span> : null}
      </div>
      <div className="p-3.5">
        <p className="line-clamp-2 text-sm font-medium text-fg">{v.title}</p>
        <p className="mt-1 truncate text-xs text-muted">{[v.subject?.name, v.chapter?.title].filter(Boolean).join(' · ') || v.source?.name}</p>
      </div>
    </Link>
  );
}

export default function VideosPage() {
  useDocumentMeta('Video lessons');
  const { status } = useAuth();
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') ?? 1);
  const [q, setQ] = useState(params.get('q') ?? '');
  const mine = status === 'authenticated' && params.get('all') !== '1';
  const res = useApi<VideoRow[]>((s) => api.get('/videos', { page, limit: 24, q: params.get('q') ?? undefined, mine: mine || undefined }, s), [page, params.get('q'), mine]);

  return (
    <>
      <PageHeader
        title="Video lessons"
        description={mine ? 'Videos for your subjects and chapters.' : 'Lessons from official and authorised sources.'}
        actions={
          status === 'authenticated' ? (
            <button onClick={() => setParams(mine ? { all: '1' } : {})} className="text-sm font-medium text-brand-600 hover:underline">
              {mine ? 'Show all videos' : 'Show only my subjects'}
            </button>
          ) : undefined
        }
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const next = new URLSearchParams(params);
          if (q.trim()) next.set('q', q.trim());
          else next.delete('q');
          next.delete('page');
          setParams(next);
        }}
        className="mb-6 max-w-sm"
      >
        <Input type="search" placeholder="Search videos" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search videos" />
      </form>
      {res.loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="aspect-video" />
          ))}
        </div>
      ) : res.error ? (
        <ErrorState message={res.error.message} onRetry={res.reload} />
      ) : !res.data?.length ? (
        <EmptyState icon={PlayCircle} title="No videos yet" description="Video lessons will appear here as they’re added and reviewed." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {res.data.map((v) => (
              <VideoCard key={v._id} v={v} />
            ))}
          </div>
          <Pagination page={page} totalPages={res.meta?.totalPages ?? 1} onChange={(p) => setParams({ ...Object.fromEntries(params), page: String(p) })} />
        </>
      )}
    </>
  );
}

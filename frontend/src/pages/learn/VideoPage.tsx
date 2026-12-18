import { ClipboardCheck, FileText, Lock } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/States';
import { BookmarkButton } from '../../features/learning/BookmarkButton';
import { api } from '../../lib/api';
import { MATERIAL_LABELS } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface Video {
  _id: string;
  youtubeId?: string;
  playlistId?: string;
  title: string;
  description?: string;
  locked: boolean;
  chapter?: { _id: string; title: string };
  subject?: { _id: string; name: string };
  source?: { name?: string; url?: string };
  related: { notes: { _id: string; kind: string; title: string }[]; tests: { _id: string; title: string }[]; videos: { _id: string; youtubeId: string; title: string }[] };
}

export default function VideoPage() {
  const { id } = useParams();
  const res = useApi<Video>((s) => api.get(`/videos/${id}`, undefined, s), [id]);
  useDocumentMeta(res.data?.title ?? 'Video');
  if (res.loading) return <Skeleton className="aspect-video" />;
  if (res.error) return <ErrorState message={res.error.message} onRetry={res.reload} />;
  const v = res.data!;
  const src = v.youtubeId
    ? `https://www.youtube-nocookie.com/embed/${v.youtubeId}?rel=0${v.playlistId ? `&list=${encodeURIComponent(v.playlistId)}` : ''}`
    : undefined;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
      <div className="min-w-0">
        <PageHeader
          crumbs={[{ to: '/videos', label: 'Videos' }, ...(v.chapter ? [{ to: `/chapters/${v.chapter._id}`, label: v.chapter.title }] : []), { label: v.title }]}
          title={v.title}
          actions={<BookmarkButton targetType="video" targetId={v._id} />}
        />
        {v.locked || !src ? (
          <Card className="flex aspect-video flex-col items-center justify-center text-center">
            <Lock className="size-8 text-brand-600" />
            <p className="mt-3 font-semibold text-fg">Part of the premium plan</p>
          </Card>
        ) : (
          <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-black">
            <iframe
              src={src}
              title={v.title}
              className="aspect-video w-full"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        )}
        {v.source?.name && (
          <p className="mt-3 text-xs text-muted">
            Source: {v.source.url ? <a href={v.source.url} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">{v.source.name}</a> : v.source.name}
          </p>
        )}
        {v.description && <p className="mt-5 whitespace-pre-line leading-relaxed text-ink">{v.description}</p>}
      </div>
      <aside className="space-y-4">
        {v.related.notes.length > 0 && (
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-semibold">Notes for this chapter</h2>
            <ul className="space-y-1.5">
              {v.related.notes.map((n) => (
                <li key={n._id}>
                  <Link to={`/materials/${n._id}`} className="flex gap-2 text-sm text-ink hover:text-fg">
                    <FileText className="mt-0.5 size-4 shrink-0 text-muted" /> {n.title} <span className="text-muted">· {MATERIAL_LABELS[n.kind]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {v.related.tests.length > 0 && (
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-semibold">Test yourself</h2>
            <ul className="space-y-1.5">
              {v.related.tests.map((t) => (
                <li key={t._id}>
                  <Link to={`/tests/${t._id}`} className="flex gap-2 text-sm text-ink hover:text-fg">
                    <ClipboardCheck className="mt-0.5 size-4 shrink-0 text-muted" /> {t.title}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {v.related.videos.length > 0 && (
          <div>
            <h2 className="mb-3 text-sm font-semibold">Up next</h2>
            <div className="space-y-3">
              {v.related.videos.map((r) => (
                <Link key={r._id} to={`/videos/${r._id}`} className="flex gap-3">
                  <img src={`https://i.ytimg.com/vi/${r.youtubeId}/default.jpg`} alt="" loading="lazy" className="h-16 w-28 shrink-0 rounded-lg border border-line object-cover" />
                  <span className="line-clamp-3 text-sm text-ink hover:text-fg">{r.title}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

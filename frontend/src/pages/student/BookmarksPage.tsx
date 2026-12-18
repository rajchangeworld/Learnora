import { Bookmark, FileQuestion, FileText, Layers, PlayCircle, ScrollText, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { PageHeader, Tabs } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface Bm {
  _id: string;
  targetType: 'chapter' | 'material' | 'video' | 'paper' | 'question';
  targetId: string;
  title: string;
  createdAt: string;
}
const META = {
  chapter: { icon: Layers, label: 'Chapters', href: (id: string) => `/chapters/${id}` },
  material: { icon: FileText, label: 'Notes', href: (id: string) => `/materials/${id}` },
  video: { icon: PlayCircle, label: 'Videos', href: (id: string) => `/videos/${id}` },
  paper: { icon: ScrollText, label: 'Papers', href: (id: string) => `/papers/${id}` },
  question: { icon: FileQuestion, label: 'Questions', href: () => '' },
};

export default function BookmarksPage() {
  useDocumentMeta('Bookmarks');
  const [type, setType] = useState<'' | Bm['targetType']>('');
  const res = useApi<Bm[]>((s) => api.get('/student/bookmarks', { type: type || undefined }, s), [type]);
  async function remove(b: Bm) {
    await api.delete('/student/bookmarks', { targetType: b.targetType, targetId: b.targetId });
    res.reload();
  }
  return (
    <>
      <PageHeader title="Bookmarks" description="Everything you’ve saved for later." />
      <Tabs value={type} onChange={setType} tabs={[{ value: '' as const, label: 'All' }, ...Object.entries(META).map(([k, v]) => ({ value: k as Bm['targetType'], label: v.label }))]} />
      <div className="mt-6">
        {res.loading ? (
          <Skeleton className="h-40" />
        ) : res.error ? (
          <ErrorState message={res.error.message} onRetry={res.reload} />
        ) : !res.data?.length ? (
          <EmptyState icon={Bookmark} title="Nothing saved yet" description="Use the Save button on chapters, notes, videos and papers." />
        ) : (
          <Card className="divide-y divide-line">
            {res.data.map((b) => {
              const m = META[b.targetType];
              const Icon = m.icon;
              const href = m.href(b.targetId);
              return (
                <div key={b._id} className="flex items-center gap-3 px-5 py-3.5">
                  <Icon className="size-5 shrink-0 text-muted" />
                  <div className="min-w-0 flex-1">
                    {href ? (
                      <Link to={href} className="line-clamp-1 font-medium text-fg hover:underline">
                        {b.title}
                      </Link>
                    ) : (
                      <p className="line-clamp-2 text-sm text-fg">{b.title}</p>
                    )}
                    <p className="text-xs text-muted">Saved {formatDate(b.createdAt)}</p>
                  </div>
                  <button onClick={() => remove(b)} aria-label={`Remove ${b.title}`} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-danger-600">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              );
            })}
          </Card>
        )}
      </div>
    </>
  );
}

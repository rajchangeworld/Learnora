import { FileQuestion, FileText, Layers, Newspaper, PlayCircle, ScrollText, Search, type LucideIcon } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

type Row = { _id: string; title?: string; name?: string; stem?: string; chapter?: string };
interface Results {
  subjects: Row[];
  chapters: Row[];
  notes: Row[];
  videos: Row[];
  papers: Row[];
  questions: Row[];
  news: Row[];
}

const GROUPS: { key: keyof Results; label: string; icon: LucideIcon; href: (r: Row) => string }[] = [
  { key: 'subjects', label: 'Subjects', icon: Layers, href: (r) => `/subjects/${r._id}` },
  { key: 'chapters', label: 'Chapters', icon: Layers, href: (r) => `/chapters/${r._id}` },
  { key: 'notes', label: 'Notes & PDFs', icon: FileText, href: (r) => `/materials/${r._id}` },
  { key: 'videos', label: 'Videos', icon: PlayCircle, href: (r) => `/videos/${r._id}` },
  { key: 'papers', label: 'Question papers', icon: ScrollText, href: (r) => `/papers/${r._id}` },
  { key: 'questions', label: 'Important questions', icon: FileQuestion, href: (r) => `/chapters/${r.chapter}` },
  { key: 'news', label: 'Board news', icon: Newspaper, href: (r) => `/news/${r._id}` },
];

export default function SearchPage() {
  const [params] = useSearchParams();
  const q = params.get('q') ?? '';
  useDocumentMeta(q ? `Search: ${q}` : 'Search');
  const res = useApi<Results>((s) => (q.length >= 2 ? api.get('/search', { q }, s) : new Promise(() => undefined)), [q]);
  const scoped = (res.meta as unknown as { scoped?: boolean })?.scoped;
  const total = res.data ? Object.values(res.data).reduce((s, a) => s + a.length, 0) : 0;

  return (
    <>
      <PageHeader title={q ? `Results for “${q}”` : 'Search'} description={scoped ? 'Showing results for your board, class and medium.' : undefined} />
      {q.length < 2 ? (
        <EmptyState icon={Search} title="Type at least 2 characters to search" />
      ) : res.loading ? (
        <Skeleton className="h-64" />
      ) : res.error ? (
        <ErrorState message={res.error.message} onRetry={res.reload} />
      ) : !total ? (
        <EmptyState icon={Search} title="No results" description="Try a shorter or different word." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {GROUPS.filter((g) => res.data![g.key].length).map(({ key, label, icon: Icon, href }) => (
            <Card key={key} className="p-4">
              <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted">
                <Icon className="size-4" /> {label}
              </h2>
              <ul>
                {res.data![key].map((r) => (
                  <li key={r._id}>
                    <Link to={href(r)} className="block rounded-lg px-2 py-2 text-sm text-fg hover:bg-white/5">
                      <span className="line-clamp-2">{r.title ?? r.name ?? r.stem}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

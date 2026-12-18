import { Download, FileText, Lock, PlayCircle, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ButtonLink } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Markdown } from '../../components/ui/Markdown';
import { PageHeader, SourceTag } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/States';
import { BookmarkButton } from '../../features/learning/BookmarkButton';
import { api, fileUrl } from '../../lib/api';
import { formatBytes, formatDate, MATERIAL_LABELS } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface Material {
  _id: string;
  kind: string;
  title: string;
  body?: string;
  file?: { url: string; name?: string; size?: number };
  locked: boolean;
  updatedAt: string;
  topic?: { title: string };
  source?: { kind?: string; name?: string; url?: string; isSample?: boolean };
  chapter: { _id: string; title: string } | null;
  subject: { _id: string; name: string; classLevel: number; board: { abbreviation: string } } | null;
  related: { videos: { _id: string; title: string }[]; tests: { _id: string; title: string; durationMinutes: number }[] };
}

/** Highlights matches of `term` inside a container (in-page search). */
function useHighlight(ref: React.RefObject<HTMLDivElement | null>, term: string, deps: unknown[]) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.querySelectorAll('mark[data-hl]').forEach((m) => m.replaceWith(document.createTextNode(m.textContent ?? '')));
    root.normalize();
    if (term.trim().length < 2) return setCount(0);
    const rx = new RegExp(term.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    let n = 0;
    for (const node of nodes) {
      const text = node.data;
      if (!rx.test(text)) continue;
      rx.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0;
      for (const m of text.matchAll(rx)) {
        frag.append(text.slice(last, m.index));
        const mark = document.createElement('mark');
        mark.dataset.hl = '';
        mark.className = 'rounded bg-brand-200 text-fg';
        mark.textContent = m[0];
        frag.append(mark);
        last = (m.index ?? 0) + m[0].length;
        n++;
      }
      frag.append(text.slice(last));
      node.replaceWith(frag);
    }
    setCount(n);
    root.querySelector('mark[data-hl]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, ...deps]);
  return count;
}

export default function MaterialPage() {
  const { id } = useParams();
  const res = useApi<Material>((s) => api.get(`/materials/${id}`, undefined, s), [id]);
  const [term, setTerm] = useState('');
  const bodyRef = useRef<HTMLDivElement>(null);
  const matches = useHighlight(bodyRef, term, [res.data?._id]);
  useDocumentMeta(res.data?.title ?? 'Notes');

  if (res.loading) return <Skeleton className="h-96" />;
  if (res.error) return <ErrorState message={res.error.message} onRetry={res.reload} />;
  const m = res.data!;
  const pdf = fileUrl(m.file?.url);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_260px]">
      <article className="min-w-0">
        <PageHeader
          crumbs={[
            ...(m.subject ? [{ to: `/subjects/${m.subject._id}`, label: m.subject.name }] : []),
            ...(m.chapter ? [{ to: `/chapters/${m.chapter._id}`, label: m.chapter.title }] : []),
            { label: MATERIAL_LABELS[m.kind] ?? m.kind },
          ]}
          title={m.title}
          actions={<BookmarkButton targetType="material" targetId={m._id} />}
        />
        <div className="-mt-5 mb-6 flex flex-wrap items-center gap-2 text-xs text-muted">
          <SourceTag source={m.source} />
          {m.topic && <span>Topic: {m.topic.title}</span>}
          <span>Last updated {formatDate(m.updatedAt)}</span>
          {m.source?.url && (
            <a href={m.source.url} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">
              Source ↗
            </a>
          )}
        </div>

        {m.locked ? (
          <Card className="flex flex-col items-center p-10 text-center">
            <Lock className="size-8 text-brand-600" />
            <h2 className="mt-4 text-lg font-semibold">Part of the premium plan</h2>
            <p className="mt-1 max-w-sm text-sm text-muted">This resource is available to premium members.</p>
          </Card>
        ) : (
          <>
            {m.body && (
              <>
                <div className="sticky top-16 z-10 mb-5 flex items-center gap-2">
                  <label className="relative w-full max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                    <input
                      type="search"
                      value={term}
                      onChange={(e) => setTerm(e.target.value)}
                      placeholder="Find in these notes"
                      aria-label="Find in these notes"
                      className="h-9 w-full rounded-lg border border-line bg-raised pl-9 pr-3 text-sm outline-none focus:border-brand-500"
                    />
                  </label>
                  {term.trim().length >= 2 && <span className="text-xs text-muted">{matches} match{matches === 1 ? '' : 'es'}</span>}
                </div>
                <Card className="p-6 sm:p-8">
                  <div ref={bodyRef}>
                    <Markdown source={m.body} />
                  </div>
                </Card>
              </>
            )}
            {pdf && (
              <div className="mt-6">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-muted">
                    <FileText className="mr-1.5 inline size-4" />
                    {m.file?.name ?? 'Document'} {m.file?.size ? `· ${formatBytes(m.file.size)}` : ''}
                  </p>
                  <a href={pdf} download className="inline-flex items-center gap-2 rounded-xl border border-line px-3.5 py-2 text-sm font-medium hover:bg-white/5">
                    <Download className="size-4" /> Download
                  </a>
                </div>
                <iframe src={pdf} title={`PDF: ${m.title}`} className="h-[75vh] w-full rounded-[var(--radius-card)] border border-line bg-white" />
              </div>
            )}
          </>
        )}
      </article>

      <aside className="space-y-4">
        {m.related.videos.length > 0 && (
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-semibold">Related videos</h2>
            <ul className="space-y-1.5">
              {m.related.videos.map((v) => (
                <li key={v._id}>
                  <Link to={`/videos/${v._id}`} className="flex gap-2 text-sm text-ink hover:text-fg">
                    <PlayCircle className="mt-0.5 size-4 shrink-0 text-muted" /> {v.title}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {m.related.tests.length > 0 && (
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-semibold">Practise this chapter</h2>
            <div className="space-y-2">
              {m.related.tests.map((t) => (
                <ButtonLink key={t._id} to={`/tests/${t._id}`} variant="secondary" size="sm" className="w-full justify-start">
                  {t.title}
                </ButtonLink>
              ))}
            </div>
          </Card>
        )}
      </aside>
    </div>
  );
}

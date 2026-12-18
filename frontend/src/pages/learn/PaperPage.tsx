import { BadgeCheck, Download, ExternalLink, Lock } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/States';
import { BookmarkButton } from '../../features/learning/BookmarkButton';
import { api, fileUrl } from '../../lib/api';
import { EXAM_TYPE_LABELS, formatDate } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

type F = { url?: string; name?: string } | undefined;
interface Paper {
  _id: string;
  title: string;
  board: { name: string; abbreviation: string };
  jurisdiction?: { name: string };
  subject?: { name: string };
  medium?: { name: string };
  classLevel: number;
  year: number;
  examType: string;
  isOfficial: boolean;
  lastVerifiedAt?: string;
  externalUrl?: string;
  file?: F;
  solutionFile?: F;
  markingSchemeFile?: F;
  answerKeyFile?: F;
  source: { name: string; kind: string; url?: string };
  locked: boolean;
  updatedAt: string;
}

export default function PaperPage() {
  const { id } = useParams();
  const res = useApi<Paper>((s) => api.get(`/papers/${id}`, undefined, s), [id]);
  useDocumentMeta(res.data?.title ?? 'Question paper');
  if (res.loading) return <Skeleton className="h-96" />;
  if (res.error) return <ErrorState message={res.error.message} onRetry={res.reload} />;
  const p = res.data!;
  const main = fileUrl(p.file?.url);
  const extras = [
    { label: 'Answer key', f: p.answerKeyFile },
    { label: 'Solutions', f: p.solutionFile },
    { label: 'Marking scheme', f: p.markingSchemeFile },
  ].filter((x) => x.f?.url);

  return (
    <>
      <PageHeader crumbs={[{ to: '/papers', label: 'Question papers' }, { label: String(p.year) }]} title={p.title} actions={<BookmarkButton targetType="paper" targetId={p._id} />} />
      <Card className="mb-6 grid gap-4 p-5 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs text-muted">Board · Class</p>
          <p className="font-medium text-fg">
            {p.board.abbreviation} · Class {p.classLevel}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted">Subject · Year</p>
          <p className="font-medium text-fg">
            {p.subject?.name ?? '—'} · {p.year}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted">Type · Language</p>
          <p className="font-medium text-fg">
            {EXAM_TYPE_LABELS[p.examType]} · {p.medium?.name ?? '—'}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted">Source</p>
          <p className="font-medium text-fg">
            {p.source.url ? (
              <a href={p.source.url} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">
                {p.source.name} ↗
              </a>
            ) : (
              p.source.name
            )}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted">Status</p>
          <p className="font-medium text-fg">
            {p.isOfficial ? (
              <span className="inline-flex items-center gap-1 text-leaf-700">
                <BadgeCheck className="size-4" /> Official paper
              </span>
            ) : (
              'Not an official board document'
            )}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted">Last verified</p>
          <p className="font-medium text-fg">{formatDate(p.lastVerifiedAt ?? p.updatedAt)}</p>
        </div>
      </Card>

      {p.locked ? (
        <Card className="flex flex-col items-center p-10 text-center">
          <Lock className="size-8 text-brand-600" />
          <p className="mt-3 font-semibold text-fg">Part of the premium plan</p>
        </Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            {main && (
              <a href={main} download className="inline-flex items-center gap-2 rounded-xl bg-fg px-4 py-2.5 text-sm font-medium text-canvas hover:bg-fg/90">
                <Download className="size-4" /> Download paper
              </a>
            )}
            {p.externalUrl && (
              <a href={p.externalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:bg-white/5">
                <ExternalLink className="size-4" /> View on official site
              </a>
            )}
            {extras.map((x) => (
              <a key={x.label} href={fileUrl(x.f!.url)} download className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:bg-white/5">
                <Download className="size-4" /> {x.label}
              </a>
            ))}
          </div>
          {main && <iframe src={main} title={`Preview: ${p.title}`} className="h-[78vh] w-full rounded-[var(--radius-card)] border border-line bg-white" />}
        </>
      )}
    </>
  );
}

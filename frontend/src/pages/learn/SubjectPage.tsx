import { CheckCircle2, Circle, CircleDot, FileText, ListChecks, PlayCircle } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface ChapterRow {
  _id: string;
  title: string;
  order: number;
  unit?: string;
  summary?: string;
  contentStats?: Record<string, number>;
  progress: string;
}
interface Data {
  subject: { _id: string; name: string; classLevel: number; board: { abbreviation: string; slug: string } };
  syllabus: { title: string; sourceUrl?: string; session?: { label: string }; medium?: { name: string }; updatedAt: string } | null;
  units: { _id: string; title: string }[];
  chapters: ChapterRow[];
}

const STATUS_ICON = {
  completed: <CheckCircle2 className="size-5 text-leaf-500" aria-label="Completed" />,
  in_progress: <CircleDot className="size-5 text-brand-500" aria-label="In progress" />,
  not_started: <Circle className="size-5 text-line" aria-label="Not started" />,
};

function ChapterItem({ c, index }: { c: ChapterRow; index: number }) {
  const st = c.contentStats ?? {};
  const notes = Object.entries(st).filter(([k]) => !['videos', 'questions', 'tests'].includes(k)).reduce((s, [, v]) => s + v, 0);
  return (
    <li>
      <Link to={`/chapters/${c._id}`} className="flex items-start gap-4 rounded-xl px-4 py-3.5 transition-colors hover:bg-white/5">
        <span className="mt-0.5">{STATUS_ICON[c.progress as keyof typeof STATUS_ICON] ?? STATUS_ICON.not_started}</span>
        <div className="min-w-0 flex-1">
          <p className="font-medium text-fg">
            <span className="mr-2 text-muted">{index}.</span>
            {c.title}
          </p>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            {notes > 0 && (
              <span className="inline-flex items-center gap-1">
                <FileText className="size-3.5" /> {notes} notes
              </span>
            )}
            {st.videos ? (
              <span className="inline-flex items-center gap-1">
                <PlayCircle className="size-3.5" /> {st.videos} videos
              </span>
            ) : null}
            {st.tests ? (
              <span className="inline-flex items-center gap-1">
                <ListChecks className="size-3.5" /> {st.tests} tests
              </span>
            ) : null}
            {!notes && !st.videos && !st.tests && <span className="text-warn-600">Content coming soon</span>}
          </div>
        </div>
      </Link>
    </li>
  );
}

export default function SubjectPage() {
  const { id } = useParams();
  const res = useApi<Data>((s) => api.get(`/subjects/${id}/chapters`, undefined, s), [id]);
  useDocumentMeta(res.data?.subject.name ?? 'Subject');

  if (res.loading) return <Skeleton className="h-96" />;
  if (res.error) return <ErrorState message={res.error.message} onRetry={res.reload} />;
  const d = res.data!;
  const grouped = d.units.length
    ? [...d.units.map((u) => ({ unit: u, chapters: d.chapters.filter((c) => c.unit === u._id) })), { unit: null, chapters: d.chapters.filter((c) => !c.unit) }]
    : [{ unit: null, chapters: d.chapters }];
  let n = 0;

  return (
    <>
      <PageHeader
        crumbs={[{ to: '/learn', label: 'My subjects' }, { label: d.subject.name }]}
        title={d.subject.name}
        description={
          d.syllabus
            ? `${d.subject.board.abbreviation} · Class ${d.subject.classLevel} · ${d.syllabus.medium?.name ?? ''} · ${d.syllabus.session?.label ?? ''} · Syllabus updated ${formatDate(d.syllabus.updatedAt)}`
            : undefined
        }
        actions={
          d.syllabus?.sourceUrl ? (
            <a href={d.syllabus.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-brand-600 hover:underline">
              Official syllabus ↗
            </a>
          ) : undefined
        }
      />
      {!d.syllabus || !d.chapters.length ? (
        <EmptyState icon={FileText} title="Chapters coming soon" description="The verified syllabus for this subject hasn’t been published yet." />
      ) : (
        <div className="space-y-6">
          {grouped
            .filter((g) => g.chapters.length)
            .map((g) => (
              <Card key={g.unit?._id ?? 'none'} className="p-2">
                {g.unit && <h2 className="px-4 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-muted">{g.unit.title}</h2>}
                <ul>
                  {g.chapters.map((c) => (
                    <ChapterItem key={c._id} c={c} index={++n} />
                  ))}
                </ul>
              </Card>
            ))}
        </div>
      )}
    </>
  );
}

import { BadgeCheck, FileText } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { PageHeader, Pagination, Select } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../../features/auth/AuthContext';
import { useBoards } from '../../features/boards/boardsApi';
import { api } from '../../lib/api';
import { EXAM_TYPE_LABELS, formatDate } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface Paper {
  _id: string;
  title: string;
  board: { abbreviation: string };
  subject?: { name: string };
  medium?: { name: string };
  classLevel: number;
  year: number;
  examType: string;
  isOfficial: boolean;
  lastVerifiedAt?: string;
  source?: { name?: string; kind?: string };
  solutionFile?: { url?: string };
  markingSchemeFile?: { url?: string };
  answerKeyFile?: { url?: string };
}

export default function PapersPage() {
  useDocumentMeta('Previous year papers', 'Previous year question papers, sample papers and marking schemes, with sources.');
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const boards = useBoards({ limit: 100 });

  // Default filters to the student's own board and class.
  useEffect(() => {
    if (user?.preferences.board && !params.has('board') && !params.has('any')) {
      setParams({ board: user.preferences.board._id, classLevel: String(user.preferences.classLevel ?? '') }, { replace: true });
    }
  }, [user, params, setParams]);

  const f = Object.fromEntries(params) as Record<string, string>;
  const page = Number(f.page ?? 1);
  const res = useApi<Paper[]>(
    (s) => api.get('/papers', { board: f.board, classLevel: f.classLevel, year: f.year, examType: f.examType, page, limit: 20 }, s),
    [f.board, f.classLevel, f.year, f.examType, page],
  );
  const years = (res.meta as unknown as { years?: number[] })?.years ?? [];
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    next.delete('page');
    next.set('any', '1');
    setParams(next);
  };

  return (
    <>
      <PageHeader title="Question papers" description="Previous year papers, sample papers and marking schemes. Each paper shows its source — “Official” appears only for papers from the board itself." />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select label="Board" value={f.board ?? ''} onChange={(e) => set('board', e.target.value)}>
          <option value="">All boards</option>
          {boards.data?.map((b) => (
            <option key={b._id} value={b._id}>
              {b.abbreviation}
            </option>
          ))}
        </Select>
        <Select label="Class" value={f.classLevel ?? ''} onChange={(e) => set('classLevel', e.target.value)}>
          <option value="">All classes</option>
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              Class {i + 1}
            </option>
          ))}
        </Select>
        <Select label="Year" value={f.year ?? ''} onChange={(e) => set('year', e.target.value)}>
          <option value="">All years</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </Select>
        <Select label="Type" value={f.examType ?? ''} onChange={(e) => set('examType', e.target.value)}>
          <option value="">All types</option>
          {Object.entries(EXAM_TYPE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>

      {res.loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : res.error ? (
        <ErrorState message={res.error.message} onRetry={res.reload} />
      ) : !res.data?.length ? (
        <EmptyState icon={FileText} title="No papers match" description="Papers are added only from verified, legally shareable sources. Try other filters." />
      ) : (
        <>
          <div className="space-y-3">
            {res.data.map((p) => (
              <Card key={p._id} interactive className="relative flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="grid size-12 shrink-0 place-items-center rounded-xl border border-line bg-raised text-sm font-semibold text-fg">{p.year}</div>
                <div className="min-w-0 flex-1">
                  <Link to={`/papers/${p._id}`} className="font-medium text-fg after:absolute after:inset-0">
                    {p.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-muted">
                    {p.board.abbreviation} · Class {p.classLevel}
                    {p.subject && ` · ${p.subject.name}`} · {EXAM_TYPE_LABELS[p.examType]}
                    {p.medium && ` · ${p.medium.name}`} · Source: {p.source?.name}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {p.isOfficial && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-leaf-50 px-2.5 py-0.5 text-xs font-medium text-leaf-700">
                      <BadgeCheck className="size-3.5" /> Official
                    </span>
                  )}
                  {(p.solutionFile?.url || p.answerKeyFile?.url) && <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-xs text-muted">Solutions</span>}
                  {p.markingSchemeFile?.url && <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-xs text-muted">Marking scheme</span>}
                  {p.lastVerifiedAt && <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-xs text-muted">Verified {formatDate(p.lastVerifiedAt)}</span>}
                </div>
              </Card>
            ))}
          </div>
          <Pagination page={page} totalPages={res.meta?.totalPages ?? 1} onChange={(p) => setParams({ ...f, page: String(p) })} />
        </>
      )}
    </>
  );
}

import { Clock, Info } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { ButtonLink } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Ring } from '../../components/ui/Charts';
import { Markdown } from '../../components/ui/Markdown';
import { PageHeader, ProgressBar, Stat, Tabs } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/States';
import { QuestionView, ResultBadge, type QuestionData } from '../../features/learning/QuestionView';
import { api } from '../../lib/api';
import { formatDate, formatDuration } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface Group {
  key: string;
  label: string;
  total: number;
  obtained: number;
  correct: number;
  attempted: number;
  count: number;
}
interface Result {
  _id: string;
  test: { _id: string; title: string };
  status: string;
  submittedAt: string;
  pendingManualReview: boolean;
  result: {
    totalMarks: number;
    obtainedMarks: number;
    percentage: number;
    correct: number;
    incorrect: number;
    partial: number;
    unattempted: number;
    pending: number;
    timeTakenSec: number;
    byTopic: Group[];
    byChapter: Group[];
    bySubject: Group[];
  };
  questions: (QuestionData & { number: number; correctAnswer: unknown; explanation?: string; response: unknown; status: string; marksAwarded: number; maxMarks: number; feedback?: string })[];
}

function Breakdown({ title, groups }: { title: string; groups: Group[] }) {
  if (!groups.length) return null;
  return (
    <Card className="p-5">
      <h2 className="mb-4 text-sm font-semibold">{title}</h2>
      <ul className="space-y-3">
        {groups.map((g) => {
          const pct = g.total ? Math.max(0, (g.obtained / g.total) * 100) : 0;
          return (
            <li key={g.key}>
              <div className="mb-1 flex justify-between gap-3 text-sm">
                <span className="truncate text-ink">{g.label || 'Untitled'}</span>
                <span className="shrink-0 tabular-nums text-muted">
                  {g.obtained}/{g.total}
                </span>
              </div>
              <ProgressBar value={pct} tone={pct < 50 ? 'brand' : 'leaf'} />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export default function ResultPage() {
  const { attemptId } = useParams();
  const res = useApi<Result>((s) => api.get(`/tests/attempts/${attemptId}/result`, undefined, s), [attemptId]);
  const [filter, setFilter] = useState<'all' | 'incorrect' | 'unattempted'>('all');
  useDocumentMeta('Result');
  if (res.loading) return <Skeleton className="h-96" />;
  if (res.error) return <ErrorState message={res.error.message} onRetry={res.reload} />;
  const r = res.data!;
  const s = r.result;
  const weak = s.byTopic.filter((g) => g.total && g.obtained / g.total < 0.5);
  const qs = r.questions.filter((q) => (filter === 'all' ? true : filter === 'incorrect' ? ['incorrect', 'partial'].includes(q.status) : q.status === 'unattempted'));

  return (
    <>
      <PageHeader
        crumbs={[{ to: '/tests', label: 'Tests' }, { label: 'Result' }]}
        title={r.test.title}
        description={`Submitted ${formatDate(r.submittedAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}${r.status === 'auto_submitted' ? ' · submitted automatically when time ran out' : ''}`}
        actions={
          <ButtonLink to={`/tests/${r.test._id}`} variant="secondary" size="sm">
            Try again
          </ButtonLink>
        }
      />
      {r.pendingManualReview && (
        <div className="mb-6 flex gap-3 rounded-xl border border-brand-500/30 bg-brand-50 p-4 text-sm text-ink">
          <Info className="mt-0.5 size-4 shrink-0 text-brand-600" /> {s.pending} written answer{s.pending === 1 ? '' : 's'} will be checked by a teacher. Your score will update then.
        </div>
      )}
      <div className="mb-6 grid gap-4 lg:grid-cols-[auto_1fr]">
        <Card className="flex items-center gap-5 p-5">
          <Ring value={s.percentage} size={96} />
          <div>
            <p className="text-3xl font-semibold tabular-nums text-fg">
              {s.obtainedMarks}
              <span className="text-lg text-muted">/{s.totalMarks}</span>
            </p>
            <p className="mt-1 flex items-center gap-1 text-sm text-muted">
              <Clock className="size-4" /> {formatDuration(s.timeTakenSec)}
            </p>
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Correct" value={s.correct + (s.partial ? ` (+${s.partial} partly)` : '')} />
          <Stat label="Incorrect" value={s.incorrect} />
          <Stat label="Not attempted" value={s.unattempted} />
          <Stat label="Percentage" value={`${s.percentage}%`} />
        </div>
      </div>

      {weak.length > 0 && (
        <Card className="mb-6 p-5">
          <h2 className="text-sm font-semibold">Areas to improve</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {weak.map((w) => (
              <span key={w.key} className="rounded-full bg-brand-50 px-3 py-1 text-sm text-brand-700">
                {w.label}
              </span>
            ))}
          </div>
        </Card>
      )}

      <div className="mb-10 grid gap-4 lg:grid-cols-3">
        <Breakdown title="By subject" groups={s.bySubject} />
        <Breakdown title="By chapter" groups={s.byChapter} />
        <Breakdown title="By topic" groups={s.byTopic} />
      </div>

      <h2 className="mb-4 text-lg font-semibold">Review answers</h2>
      <Tabs
        value={filter}
        onChange={setFilter}
        tabs={[
          { value: 'all', label: 'All', count: r.questions.length },
          { value: 'incorrect', label: 'Incorrect', count: s.incorrect + s.partial },
          { value: 'unattempted', label: 'Not attempted', count: s.unattempted },
        ]}
      />
      <div className="mt-5 space-y-4">
        {qs.map((q) => (
          <Card key={q._id} className="p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-fg">Question {q.number}</p>
              <ResultBadge status={q.status} marks={q.marksAwarded} max={q.maxMarks} />
            </div>
            <QuestionView question={q} value={q.response} correctAnswer={q.correctAnswer ?? null} />
            {q.feedback && (
              <p className="mt-4 rounded-xl border border-line bg-raised p-3 text-sm">
                <span className="font-medium text-fg">Teacher’s feedback: </span>
                {q.feedback}
              </p>
            )}
            {q.explanation && (
              <div className="mt-4 rounded-xl border border-line bg-raised p-4 text-sm">
                <p className="mb-1 font-medium text-fg">Explanation</p>
                <Markdown source={q.explanation} />
              </div>
            )}
          </Card>
        ))}
      </div>
    </>
  );
}

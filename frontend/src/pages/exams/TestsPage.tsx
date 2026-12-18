import { ClipboardCheck, Clock, Flame, PlayCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ButtonLink } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { PageHeader, Select, Tabs } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../../features/auth/AuthContext';
import { api } from '../../lib/api';
import { formatDate, TEST_CATEGORY_LABELS } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface TestRow {
  _id: string;
  title: string;
  description?: string;
  category: string;
  durationMinutes: number;
  questionCount: number;
  subject?: { name: string };
  chapter?: { title: string };
  myAttempts: number;
  inProgress: boolean;
  bestPercentage: number | null;
}
interface AttemptRow {
  _id: string;
  test: { _id: string; title: string; category: string };
  status: string;
  submittedAt: string;
  result?: { percentage: number; obtainedMarks: number; totalMarks: number };
  pendingManualReview: boolean;
}
interface Daily {
  quiz: { _id: string; title: string; durationMinutes: number; questionCount: number } | null;
  attempt: { status: string; result?: { percentage: number } } | null;
  streak: number;
}

export function DailyQuizCard() {
  const res = useApi<Daily>((s) => api.get('/student/daily-quiz', undefined, s), []);
  if (res.loading || res.error || !res.data) return null;
  const d = res.data;
  const done = d.attempt && d.attempt.status !== 'in_progress';
  return (
    <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
        <Flame className="size-6" />
      </span>
      <div className="flex-1">
        <p className="font-semibold text-fg">Daily quiz {d.streak > 0 && <span className="ml-1 text-sm font-normal text-brand-600">· {d.streak}-day streak</span>}</p>
        <p className="text-sm text-muted">
          {d.quiz ? (done ? `Done for today — you scored ${d.attempt?.result?.percentage ?? 0}%.` : `${d.quiz.questionCount} questions · ${d.quiz.durationMinutes} min`) : 'No quiz for your class today. Check back tomorrow.'}
        </p>
      </div>
      {d.quiz && !done && (
        <ButtonLink to={`/tests/${d.quiz._id}`} size="sm">
          <PlayCircle className="size-4" /> {d.attempt ? 'Continue' : 'Start'}
        </ButtonLink>
      )}
    </Card>
  );
}

export default function TestsPage() {
  useDocumentMeta('Tests');
  const { user } = useAuth();
  const [tab, setTab] = useState<'available' | 'history'>('available');
  const [category, setCategory] = useState('');
  const tests = useApi<TestRow[]>(
    (s) => api.get('/tests', { board: user?.preferences.board?._id, classLevel: user?.preferences.classLevel, category: category || undefined }, s),
    [category, user?.preferences.board?._id],
  );
  const history = useApi<AttemptRow[]>((s) => (tab === 'history' ? api.get('/tests/attempts', undefined, s) : new Promise(() => undefined)), [tab]);

  return (
    <>
      <PageHeader title="Tests" description="Chapter tests, full-syllabus tests and mock board exams for your class." />
      <div className="mb-6">
        <DailyQuizCard />
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'available', label: 'Available tests' },
          { value: 'history', label: 'My attempts' },
        ]}
      />
      <div className="mt-6">
        {tab === 'available' ? (
          <>
            <Select className="mb-5 max-w-xs" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Test type">
              <option value="">All test types</option>
              {Object.entries(TEST_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            {tests.loading ? (
              <Skeleton className="h-40" />
            ) : tests.error ? (
              <ErrorState message={tests.error.message} onRetry={tests.reload} />
            ) : !tests.data?.length ? (
              <EmptyState icon={ClipboardCheck} title="No tests yet" description="Tests for your class will appear here once they’re reviewed and published." />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {tests.data.map((t) => (
                  <Card key={t._id} interactive className="relative flex flex-col p-5">
                    <p className="text-xs font-medium text-brand-600">{TEST_CATEGORY_LABELS[t.category]}</p>
                    <Link to={`/tests/${t._id}`} className="mt-1 font-semibold text-fg after:absolute after:inset-0">
                      {t.title}
                    </Link>
                    <p className="mt-1 text-sm text-muted">{[t.subject?.name, t.chapter?.title].filter(Boolean).join(' · ')}</p>
                    <div className="mt-auto flex items-center gap-4 pt-4 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3.5" /> {t.durationMinutes} min
                      </span>
                      <span>{t.questionCount} questions</span>
                      {t.inProgress ? (
                        <span className="ml-auto text-brand-600">In progress</span>
                      ) : t.bestPercentage !== null ? (
                        <span className="ml-auto text-leaf-700">Best {t.bestPercentage}%</span>
                      ) : null}
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </>
        ) : history.loading ? (
          <Skeleton className="h-40" />
        ) : history.error ? (
          <ErrorState message={history.error.message} onRetry={history.reload} />
        ) : !history.data?.length ? (
          <EmptyState icon={ClipboardCheck} title="No attempts yet" description="Your test results will appear here." />
        ) : (
          <Card className="divide-y divide-line">
            {history.data.map((a) => (
              <Link key={a._id} to={`/results/${a._id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-white/5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-fg">{a.test?.title}</p>
                  <p className="text-xs text-muted">
                    {formatDate(a.submittedAt)} {a.status === 'auto_submitted' && '· submitted when time ran out'}
                  </p>
                </div>
                {a.pendingManualReview && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-700">Being checked</span>}
                <span className="text-right">
                  <span className="block text-lg font-semibold tabular-nums text-fg">{a.result?.percentage ?? 0}%</span>
                  <span className="text-xs text-muted">
                    {a.result?.obtainedMarks}/{a.result?.totalMarks}
                  </span>
                </span>
              </Link>
            ))}
          </Card>
        )}
      </div>
    </>
  );
}

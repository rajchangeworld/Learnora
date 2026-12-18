import { AlertTriangle, Clock, FileQuestion, PenLine, Trophy } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Alert } from '../../components/ui/Form';
import { Markdown } from '../../components/ui/Markdown';
import { PageHeader } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/States';
import { useAuth } from '../../features/auth/AuthContext';
import { api, ApiRequestError } from '../../lib/api';
import { formatDate, TEST_CATEGORY_LABELS } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface Info {
  _id: string;
  title: string;
  description?: string;
  instructions?: string;
  category: string;
  durationMinutes: number;
  questionCount: number;
  totalMarks: number;
  hasNegativeMarking: boolean;
  hasSubjective: boolean;
  maxAttempts: number;
  attempts: { _id: string; status: string; startedAt: string; submittedAt?: string; result?: { percentage: number; obtainedMarks: number; totalMarks: number }; pendingManualReview: boolean }[];
}

export default function TestInfoPage() {
  const { id } = useParams();
  const { status } = useAuth();
  const navigate = useNavigate();
  const res = useApi<Info>((s) => api.get(`/tests/${id}`, undefined, s), [id]);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  useDocumentMeta(res.data?.title ?? 'Test');

  if (res.loading) return <Skeleton className="h-80" />;
  if (res.error) return <ErrorState message={res.error.message} onRetry={res.reload} />;
  const t = res.data!;
  const open = t.attempts.find((a) => a.status === 'in_progress');
  const used = t.attempts.length;
  const exhausted = t.maxAttempts > 0 && used >= t.maxAttempts && !open;

  async function start() {
    setError('');
    setStarting(true);
    try {
      const { data } = await api.post<{ attempt: { _id: string } }>(`/tests/${t._id}/start`);
      navigate(`/exam/${data.attempt._id}`);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'Could not start the test.');
      setStarting(false);
    }
  }

  return (
    <div className="w-full">
      <PageHeader crumbs={[{ to: '/tests', label: 'Tests' }, { label: TEST_CATEGORY_LABELS[t.category] ?? 'Test' }]} title={t.title} description={t.description} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { icon: Clock, label: 'Duration', value: `${t.durationMinutes} min` },
          { icon: FileQuestion, label: 'Questions', value: t.questionCount },
          { icon: Trophy, label: 'Total marks', value: t.totalMarks },
          { icon: PenLine, label: 'Attempts', value: t.maxAttempts ? `${used} / ${t.maxAttempts}` : used ? `${used} so far` : 'Unlimited' },
        ].map(({ icon: Icon, label, value }) => (
          <Card key={label} className="p-4">
            <Icon className="size-4 text-muted" />
            <p className="mt-2 text-xs text-muted">{label}</p>
            <p className="font-semibold text-fg">{value}</p>
          </Card>
        ))}
      </div>

      <Card className="mb-6 p-5">
        <h2 className="mb-3 text-sm font-semibold">Before you start</h2>
        <ul className="space-y-2 text-sm text-ink">
          <li>• The timer starts as soon as you begin and keeps running if you close the page.</li>
          <li>• Your answers save automatically. You can go back, change answers and mark questions for review.</li>
          <li>• When time runs out, the test is submitted with the answers you’ve saved.</li>
          {t.hasNegativeMarking && (
            <li className="flex gap-2 text-warn-600">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" /> Some questions have negative marking for wrong answers.
            </li>
          )}
          {t.hasSubjective && <li>• Written answers are checked by a teacher; your final score updates after that.</li>}
        </ul>
        {t.instructions && (
          <div className="mt-4 border-t border-line pt-4">
            <Markdown source={t.instructions} />
          </div>
        )}
      </Card>

      {error && (
        <Alert tone="error" className="mb-4">
          {error}
        </Alert>
      )}
      {status !== 'authenticated' ? (
        <ButtonLink to={`/login?next=/tests/${t._id}`} size="lg">
          Sign in to take this test
        </ButtonLink>
      ) : exhausted ? (
        <Alert>You’ve used all attempts for this test.</Alert>
      ) : (
        <Button size="lg" onClick={start} disabled={starting}>
          {starting ? 'Starting…' : open ? 'Resume test' : used ? 'Take again' : 'Start test'}
        </Button>
      )}

      {t.attempts.filter((a) => a.status !== 'in_progress').length > 0 && (
        <div className="mt-10">
          <h2 className="mb-3 text-sm font-semibold text-muted">Your previous attempts</h2>
          <Card className="divide-y divide-line">
            {t.attempts
              .filter((a) => a.status !== 'in_progress')
              .map((a) => (
                <Link key={a._id} to={`/results/${a._id}`} className="flex items-center justify-between px-5 py-3 hover:bg-white/5">
                  <span className="text-sm text-ink">{formatDate(a.submittedAt)}</span>
                  <span className="text-sm font-semibold text-fg">
                    {a.result?.percentage ?? 0}% {a.pendingManualReview && <span className="ml-1 text-xs font-normal text-brand-600">(being checked)</span>}
                  </span>
                </Link>
              ))}
          </Card>
        </div>
      )}
    </div>
  );
}

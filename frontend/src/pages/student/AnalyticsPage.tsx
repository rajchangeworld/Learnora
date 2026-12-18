import { BarChart3 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { LineChart } from '../../components/ui/Charts';
import { PageHeader, ProgressBar, Stat } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface Topic {
  key: string;
  label: string;
  pct: number;
  obtained: number;
  total: number;
}
interface Analytics {
  testsTaken: number;
  averagePercentage: number | null;
  bestPercentage: number | null;
  accuracy: number | null;
  progression: { attemptId: string; title: string; date: string; percentage: number }[];
  weak: Topic[];
  strong: Topic[];
  subjects: (Topic & { count: number })[];
}

function TopicList({ title, items, empty, tone }: { title: string; items: Topic[]; empty: string; tone: 'leaf' | 'brand' }) {
  return (
    <Card className="p-5">
      <h2 className="mb-4 text-sm font-semibold">{title}</h2>
      {items.length ? (
        <ul className="space-y-3">
          {items.slice(0, 8).map((t) => (
            <li key={t.key}>
              <div className="mb-1 flex justify-between text-sm">
                <span className="truncate text-ink">{t.label}</span>
                <span className="tabular-nums text-muted">{t.pct}%</span>
              </div>
              <ProgressBar value={t.pct} tone={tone} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">{empty}</p>
      )}
    </Card>
  );
}

export default function AnalyticsPage() {
  useDocumentMeta('Performance');
  const res = useApi<Analytics>((s) => api.get('/student/analytics', undefined, s), []);
  if (res.loading) return <Skeleton className="h-96" />;
  if (res.error) return <ErrorState message={res.error.message} onRetry={res.reload} />;
  const a = res.data!;
  if (!a.testsTaken)
    return (
      <>
        <PageHeader title="Performance" />
        <EmptyState icon={BarChart3} title="No results yet" description="Take a test and your scores, accuracy and weak topics will show up here." />
      </>
    );
  return (
    <>
      <PageHeader title="Performance" description="Based on every test you’ve submitted." />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Tests taken" value={a.testsTaken} />
        <Stat label="Average score" value={`${a.averagePercentage ?? 0}%`} />
        <Stat label="Best score" value={`${a.bestPercentage ?? 0}%`} />
        <Stat label="Accuracy" value={a.accuracy !== null ? `${a.accuracy}%` : '—'} hint="Correct out of objective questions you answered" />
      </div>
      <Card className="mb-6 p-5">
        <h2 className="mb-4 text-sm font-semibold">Marks progression</h2>
        <LineChart points={a.progression.map((p) => ({ label: `${p.title} · ${formatDate(p.date)}`, value: p.percentage }))} />
      </Card>
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <TopicList title="Topics to work on" items={a.weak} empty="No weak topics — nice work." tone="brand" />
        <TopicList title="Strong topics" items={a.strong} empty="Keep practising to build strong topics." tone="leaf" />
      </div>
      {a.subjects.length > 0 && <TopicList title="By subject" items={a.subjects} empty="" tone="leaf" />}
      <Card className="mt-6 divide-y divide-line">
        {[...a.progression].reverse().map((p) => (
          <Link key={p.attemptId} to={`/results/${p.attemptId}`} className="flex items-center justify-between px-5 py-3 text-sm hover:bg-white/5">
            <span className="truncate text-ink">{p.title}</span>
            <span className="flex shrink-0 items-center gap-4">
              <span className="text-xs text-muted">{formatDate(p.date)}</span>
              <span className="w-12 text-right font-semibold tabular-nums text-fg">{p.percentage}%</span>
            </span>
          </Link>
        ))}
      </Card>
    </>
  );
}

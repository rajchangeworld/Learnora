import { ArrowRight, BookOpen, CalendarCheck, ClipboardCheck, FileText, Info, Newspaper, PlayCircle, ScrollText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { BarChart, Ring } from '../../components/ui/Charts';
import { ProgressBar } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/States';
import { useAuth } from '../../features/auth/AuthContext';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatDate, NEWS_CATEGORY_LABELS, TEST_CATEGORY_LABELS } from '../../lib/format';
import type { SchoolStage } from '../../lib/types';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';
import { DailyQuizCard } from '../exams/TestsPage';
import { PendingConsentBanner } from './PendingConsentBanner';

interface Dashboard {
  syllabus: { total: number; completed: number; inProgress: number; remaining: number; percentage: number };
  subjects: { subject: { _id: string; name: string }; total: number; completed: number; percentage: number }[];
  subjectCount: number;
  hasPublishedContent: boolean;
  continueLearning: { _id: string; chapter: { _id: string; title: string }; lastViewedAt: string }[];
  bookmarks: { _id: string; targetType: string; targetId: string; title: string }[];
  recentResults: { _id: string; test: { title: string }; result?: { percentage: number }; submittedAt: string; pendingManualReview: boolean }[];
  upcomingTests: { _id: string; title: string; category: string; durationMinutes: number }[];
  news: { _id: string; title: string; category: string; publishedAt: string }[];
  videos: { _id: string; youtubeId: string; title: string }[];
  dailyTarget: { goalMinutes: number; plannedMinutes: number; doneMinutes: number; tasks: { _id: string; title: string; done: boolean }[] };
  activity: { label: string; chapters: number; tests: number }[];
}

const LINE: Record<SchoolStage, string> = {
  foundation: 'Let’s learn something new today!',
  middle: 'Ready to build strong concepts?',
  secondary: 'Your board exam preparation starts here.',
  senior_secondary: 'Focused preparation for your senior secondary exams.',
};

const STAGE_IMAGE: Record<SchoolStage, string> = {
  foundation: '/images/stage-foundation.svg',
  middle: '/images/stage-middle.svg',
  secondary: '/images/stage-secondary.svg',
  senior_secondary: '/images/stage-senior.svg',
};

const QUICK = [
  { to: '/learn', label: 'Continue studying', icon: BookOpen },
  { to: '/learn', label: 'View notes', icon: FileText },
  { to: '/tests', label: 'Take a test', icon: ClipboardCheck },
  { to: '/papers', label: 'Previous papers', icon: ScrollText },
  { to: '/videos', label: 'Explore videos', icon: PlayCircle },
  { to: '/planner', label: 'Plan today', icon: CalendarCheck },
];

const BOOKMARK_HREF: Record<string, (id: string) => string> = {
  chapter: (id) => `/chapters/${id}`,
  material: (id) => `/materials/${id}`,
  video: (id) => `/videos/${id}`,
  paper: (id) => `/papers/${id}`,
  question: () => '/bookmarks',
};

function Section({ title, to, children }: { title: string; to?: string; children: React.ReactNode }) {
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold">{title}</h2>
        {to && (
          <Link to={to} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">
            See all <ArrowRight className="size-3" />
          </Link>
        )}
      </div>
      {children}
    </Card>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-2 text-sm text-muted">{children}</p>;

export default function DashboardPage() {
  const { user } = useAuth();
  useDocumentMeta('Dashboard');
  const res = useApi<Dashboard>((s) => api.get('/student/dashboard', undefined, s), []);
  if (!user) return null;
  const p = user.preferences;
  const young = user.stage === 'foundation';

  return (
    <div className="space-y-6">
      <div className="relative flex items-center gap-6 overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface p-5 sm:p-7">
        <div className="min-w-0 flex-1">
          <h1 className={cn('font-semibold', young ? 'text-3xl sm:text-4xl' : 'text-2xl sm:text-3xl')}>Namaste, {user.name.split(' ')[0]}</h1>
          <p className={cn('mt-1 text-muted', young && 'text-lg')}>{LINE[user.stage ?? 'secondary']}</p>
          <p className="mt-3 flex flex-wrap gap-1.5 text-xs">
            {[p.board?.abbreviation, p.classLevel && `Class ${p.classLevel}`, p.stream, p.medium?.name, p.session].filter(Boolean).map((t) => (
              <span key={String(t)} className="rounded-full border border-line bg-raised px-2.5 py-1 capitalize text-ink">
                {t}
              </span>
            ))}
          </p>
        </div>
        <img src={STAGE_IMAGE[user.stage ?? 'secondary']} alt="" width={320} height={180} className="hidden w-56 shrink-0 rounded-xl sm:block lg:w-72" />
      </div>

      <PendingConsentBanner user={user} />

      <nav aria-label="Quick actions" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {QUICK.map(({ to, label, icon: Icon }) => (
          <Link key={label} to={to} className={cn('flex flex-col items-center gap-2 rounded-xl border border-line bg-surface px-2 text-center font-medium text-ink transition-colors hover:border-white/20 hover:text-fg', young ? 'py-5 text-sm' : 'py-4 text-xs')}>
            <Icon className={cn('text-brand-600', young ? 'size-7' : 'size-5')} />
            {label}
          </Link>
        ))}
      </nav>

      {res.loading ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      ) : res.error ? (
        <ErrorState message={res.error.message} onRetry={res.reload} />
      ) : (
        (() => {
          const d = res.data!;
          return (
            <>
              {!d.hasPublishedContent && (
                <div className="flex gap-3 rounded-xl border border-line bg-surface p-4 text-sm">
                  <Info className="mt-0.5 size-4 shrink-0 text-brand-600" />
                  <p className="text-ink">
                    Verified chapters for <strong>{p.board?.abbreviation} Class {p.classLevel}</strong> aren’t published yet. Your subjects, notes and tests will appear here as soon as they are.
                  </p>
                </div>
              )}

              <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
                <Card className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
                  <Ring value={d.syllabus.percentage} size={104} />
                  <div className="flex-1">
                    <h2 className="text-sm font-semibold">Syllabus progress</h2>
                    <dl className="mt-3 grid grid-cols-2 gap-2 text-center min-[420px]:grid-cols-4">
                      {[
                        ['Total', d.syllabus.total],
                        ['Done', d.syllabus.completed],
                        ['Started', d.syllabus.inProgress],
                        ['Left', d.syllabus.remaining],
                      ].map(([l, v]) => (
                        <div key={l} className="rounded-lg bg-raised py-2">
                          <dd className="text-lg font-semibold tabular-nums text-fg">{v}</dd>
                          <dt className="text-[11px] text-muted">{l} chapters</dt>
                        </div>
                      ))}
                    </dl>
                  </div>
                </Card>
                <DailyQuizCard />
              </div>

              <div className="grid gap-4 lg:grid-cols-3">
                <Section title="Continue learning" to="/learn">
                  {d.continueLearning.length ? (
                    <ul className="space-y-1">
                      {d.continueLearning.map((c) => (
                        <li key={c._id}>
                          <Link to={`/chapters/${c.chapter._id}`} className="flex items-center justify-between rounded-lg px-2 py-2 text-sm hover:bg-white/5">
                            <span className="truncate text-fg">{c.chapter.title}</span>
                            <span className="shrink-0 text-xs text-muted">{formatDate(c.lastViewedAt, { day: 'numeric', month: 'short' })}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty>Open a chapter to pick up where you left off.</Empty>
                  )}
                </Section>

                <Section title="Today’s study target" to="/planner">
                  <div className="mb-2 flex justify-between text-xs text-muted">
                    <span>{d.dailyTarget.doneMinutes} of {d.dailyTarget.goalMinutes} min</span>
                    <span>{d.dailyTarget.tasks.filter((t) => t.done).length}/{d.dailyTarget.tasks.length} tasks</span>
                  </div>
                  <ProgressBar value={d.dailyTarget.goalMinutes ? (d.dailyTarget.doneMinutes / d.dailyTarget.goalMinutes) * 100 : 0} />
                  <ul className="mt-3 space-y-1">
                    {d.dailyTarget.tasks.slice(0, 4).map((t) => (
                      <li key={t._id} className={cn('truncate text-sm', t.done ? 'text-muted line-through' : 'text-fg')}>
                        {t.title}
                      </li>
                    ))}
                    {!d.dailyTarget.tasks.length && <Empty>Nothing planned for today.</Empty>}
                  </ul>
                </Section>

                <Section title="Recent results" to="/analytics">
                  {d.recentResults.length ? (
                    <ul className="space-y-1">
                      {d.recentResults.map((r) => (
                        <li key={r._id}>
                          <Link to={`/results/${r._id}`} className="flex items-center justify-between rounded-lg px-2 py-2 text-sm hover:bg-white/5">
                            <span className="truncate text-fg">{r.test?.title}</span>
                            <span className="shrink-0 font-semibold tabular-nums text-fg">{r.result?.percentage ?? 0}%</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty>No tests taken yet.</Empty>
                  )}
                </Section>
              </div>

              <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
                <Card className="p-5">
                  <h2 className="mb-4 text-sm font-semibold">Your activity · last 8 weeks</h2>
                  <BarChart
                    data={d.activity}
                    series={[
                      { key: 'chapters', label: 'Chapters completed', color: 'var(--color-leaf-500)' },
                      { key: 'tests', label: 'Tests taken', color: 'var(--color-brand-500)' },
                    ]}
                  />
                </Card>
                <Section title="Subjects">
                  {d.subjects.length ? (
                    <ul className="space-y-3">
                      {d.subjects.map((s) => (
                        <li key={s.subject._id}>
                          <Link to={`/subjects/${s.subject._id}`} className="mb-1 flex justify-between text-sm">
                            <span className="truncate text-fg hover:underline">{s.subject.name}</span>
                            <span className="text-xs text-muted">{s.completed}/{s.total}</span>
                          </Link>
                          <ProgressBar value={s.percentage} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty>{d.subjectCount ? `${d.subjectCount} subjects — chapters coming soon.` : 'Subjects coming soon.'}</Empty>
                  )}
                </Section>
              </div>

              <div className="grid gap-4 lg:grid-cols-3">
                <Section title="Upcoming tests" to="/tests">
                  {d.upcomingTests.length ? (
                    <ul className="space-y-1">
                      {d.upcomingTests.map((t) => (
                        <li key={t._id}>
                          <Link to={`/tests/${t._id}`} className="block rounded-lg px-2 py-2 hover:bg-white/5">
                            <span className="block truncate text-sm text-fg">{t.title}</span>
                            <span className="text-xs text-muted">{TEST_CATEGORY_LABELS[t.category]} · {t.durationMinutes} min</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty>No new tests right now.</Empty>
                  )}
                </Section>
                <Section title="Latest board news" to="/news">
                  {d.news.length ? (
                    <ul className="space-y-1">
                      {d.news.map((n) => (
                        <li key={n._id}>
                          <Link to={`/news/${n._id}`} className="flex gap-2 rounded-lg px-2 py-2 hover:bg-white/5">
                            <Newspaper className="mt-0.5 size-4 shrink-0 text-muted" />
                            <span>
                              <span className="line-clamp-2 text-sm text-fg">{n.title}</span>
                              <span className="text-xs text-muted">{NEWS_CATEGORY_LABELS[n.category]} · {formatDate(n.publishedAt)}</span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty>No verified notices yet.</Empty>
                  )}
                </Section>
                <Section title="Saved for later" to="/bookmarks">
                  {d.bookmarks.length ? (
                    <ul className="space-y-1">
                      {d.bookmarks.map((b) => (
                        <li key={b._id}>
                          <Link to={BOOKMARK_HREF[b.targetType]!(b.targetId)} className="block truncate rounded-lg px-2 py-2 text-sm text-fg hover:bg-white/5">
                            {b.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty>Bookmarks you save will appear here.</Empty>
                  )}
                </Section>
              </div>

              {d.videos.length > 0 && (
                <Section title="Recommended videos" to="/videos">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {d.videos.map((v) => (
                      <Link key={v._id} to={`/videos/${v._id}`} className="group">
                        <img src={`https://i.ytimg.com/vi/${v.youtubeId}/mqdefault.jpg`} alt="" loading="lazy" className="aspect-video w-full rounded-lg border border-line object-cover" />
                        <p className="mt-2 line-clamp-2 text-sm text-ink group-hover:text-fg">{v.title}</p>
                      </Link>
                    ))}
                  </div>
                </Section>
              )}
            </>
          );
        })()
      )}
    </div>
  );
}

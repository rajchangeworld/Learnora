import { ArrowLeft, ArrowRight, CheckCircle2, ClipboardCheck, Clock, Eye, FileText, Lock, PlayCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Markdown } from '../../components/ui/Markdown';
import { PageHeader, SourceTag, Tabs } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../../features/auth/AuthContext';
import { BookmarkButton } from '../../features/learning/BookmarkButton';
import { QuestionView, type QuestionData } from '../../features/learning/QuestionView';
import { api } from '../../lib/api';
import { formatDate, MATERIAL_LABELS, TEST_CATEGORY_LABELS } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface ChapterData {
  chapter: { _id: string; title: string; summary?: string; unit?: { title: string }; updatedAt: string };
  syllabus: { subject: { _id: string; name: string; classLevel: number; board: { abbreviation: string } }; session?: { label: string }; medium?: { name: string } };
  topics: { _id: string; title: string }[];
  prev: { _id: string; title: string } | null;
  next: { _id: string; title: string } | null;
  materials: { _id: string; kind: string; title: string; access: string; file?: { url?: string }; updatedAt: string; source?: { kind?: string; name?: string; isSample?: boolean } }[];
  videos: { _id: string; youtubeId: string; title: string; durationMinutes?: number }[];
  tests: { _id: string; title: string; category: string; durationMinutes: number; questionCount: number }[];
  importantQuestionCount: number;
  progress: string | null;
}

type Tab = 'notes' | 'videos' | 'questions' | 'tests';

function ImportantQuestions({ chapterId }: { chapterId: string }) {
  const res = useApi<(QuestionData & { answer: unknown; explanation?: string })[]>((s) => api.get(`/chapters/${chapterId}/important-questions`, undefined, s), [chapterId]);
  const [shown, setShown] = useState<Record<string, boolean>>({});
  if (res.loading) return <Skeleton className="h-40" />;
  if (res.error) return <ErrorState message={res.error.message} onRetry={res.reload} />;
  if (!res.data?.length) return <EmptyState icon={FileText} title="No important questions yet" />;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Practice questions picked by our editors. They help you revise — they are not predictions of what will be asked in the exam.</p>
      {res.data.map((q, i) => (
        <Card key={q._id} className="p-5">
          <p className="mb-3 text-xs font-medium text-muted">Question {i + 1}</p>
          <QuestionView question={q} value={null} correctAnswer={shown[q._id] ? q.answer : undefined} />
          <div className="mt-4 flex items-center gap-3">
            <Button variant="secondary" size="sm" onClick={() => setShown((s) => ({ ...s, [q._id]: !s[q._id] }))}>
              <Eye className="size-4" /> {shown[q._id] ? 'Hide answer' : 'Show answer'}
            </Button>
            <BookmarkButton targetType="question" targetId={q._id} />
          </div>
          {shown[q._id] && q.explanation && (
            <div className="mt-4 rounded-xl border border-line bg-raised p-4 text-sm">
              <Markdown source={q.explanation} />
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

export default function ChapterPage() {
  const { id } = useParams();
  const { status } = useAuth();
  const res = useApi<ChapterData>((s) => api.get(`/chapters/${id}`, undefined, s), [id]);
  const [tab, setTab] = useState<Tab>('notes');
  const [progress, setProgress] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useDocumentMeta(res.data ? `${res.data.chapter.title} — ${res.data.syllabus.subject.name}` : 'Chapter', res.data?.chapter.summary);

  if (res.loading) return <Skeleton className="h-96" />;
  if (res.error) return <ErrorState message={res.error.message} onRetry={res.reload} />;
  const d = res.data!;
  const current = progress ?? d.progress;
  const s = d.syllabus.subject;

  async function markComplete(done: boolean) {
    setSaving(true);
    try {
      await api.put(`/student/progress/${d.chapter._id}`, { status: done ? 'completed' : 'in_progress' });
      setProgress(done ? 'completed' : 'in_progress');
    } finally {
      setSaving(false);
    }
  }

  const byKind = d.materials.reduce<Record<string, ChapterData['materials']>>((acc, m) => ((acc[m.kind] ??= []).push(m), acc), {});

  return (
    <>
      <PageHeader
        crumbs={[
          ...(status === 'authenticated' ? [{ to: '/learn', label: 'My subjects' }] : []),
          { to: `/subjects/${s._id}`, label: s.name },
          { label: d.chapter.title },
        ]}
        title={d.chapter.title}
        description={d.chapter.summary}
        actions={
          <>
            <BookmarkButton targetType="chapter" targetId={d.chapter._id} />
            {status === 'authenticated' &&
              (current === 'completed' ? (
                <Button variant="secondary" size="sm" onClick={() => markComplete(false)} disabled={saving}>
                  <CheckCircle2 className="size-4 text-leaf-500" /> Completed
                </Button>
              ) : (
                <Button size="sm" onClick={() => markComplete(true)} disabled={saving}>
                  <CheckCircle2 className="size-4" /> Mark as complete
                </Button>
              ))}
          </>
        }
      />
      <p className="-mt-5 mb-6 text-xs text-muted">
        {s.board.abbreviation} · Class {s.classLevel} · {d.syllabus.medium?.name} · {d.syllabus.session?.label}
        {d.chapter.unit && ` · ${d.chapter.unit.title}`} · Last updated {formatDate(d.chapter.updatedAt)}
      </p>

      {d.topics.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {d.topics.map((t) => (
            <span key={t._id} className="rounded-full border border-line bg-surface px-3 py-1 text-xs text-ink">
              {t.title}
            </span>
          ))}
        </div>
      )}

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'notes', label: 'Notes & resources', count: d.materials.length },
          { value: 'videos', label: 'Videos', count: d.videos.length },
          { value: 'questions', label: 'Important questions', count: d.importantQuestionCount },
          { value: 'tests', label: 'Tests', count: d.tests.length },
        ]}
      />

      <div className="mt-6">
        {tab === 'notes' &&
          (d.materials.length ? (
            <div className="space-y-6">
              {Object.entries(byKind).map(([kind, items]) => (
                <section key={kind}>
                  <h2 className="mb-2 text-sm font-semibold text-muted">{MATERIAL_LABELS[kind] ?? kind}</h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {items.map((m) => (
                      <Card key={m._id} interactive className="relative p-4">
                        <div className="flex items-start gap-3">
                          <FileText className="mt-0.5 size-5 shrink-0 text-brand-600" />
                          <div className="min-w-0">
                            <Link to={`/materials/${m._id}`} className="font-medium text-fg after:absolute after:inset-0">
                              {m.title}
                            </Link>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                              <SourceTag source={m.source} />
                              {m.file?.url && <span>PDF</span>}
                              {m.access === 'premium' && (
                                <span className="inline-flex items-center gap-1">
                                  <Lock className="size-3" /> Premium
                                </span>
                              )}
                              <span>Updated {formatDate(m.updatedAt)}</span>
                            </div>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <EmptyState icon={FileText} title="Notes coming soon" description="We publish notes only after they’ve been reviewed. Check back soon." />
          ))}

        {tab === 'videos' &&
          (d.videos.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {d.videos.map((v) => (
                <Link key={v._id} to={`/videos/${v._id}`} className="group overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
                  <img src={`https://i.ytimg.com/vi/${v.youtubeId}/mqdefault.jpg`} alt="" loading="lazy" className="aspect-video w-full object-cover opacity-90 group-hover:opacity-100" />
                  <div className="p-3">
                    <p className="line-clamp-2 text-sm font-medium text-fg">{v.title}</p>
                    {v.durationMinutes ? <p className="mt-1 text-xs text-muted">{v.durationMinutes} min</p> : null}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState icon={PlayCircle} title="No videos yet" />
          ))}

        {tab === 'questions' && <ImportantQuestions chapterId={d.chapter._id} />}

        {tab === 'tests' &&
          (d.tests.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {d.tests.map((t) => (
                <Card key={t._id} interactive className="relative p-4">
                  <Link to={`/tests/${t._id}`} className="font-medium text-fg after:absolute after:inset-0">
                    {t.title}
                  </Link>
                  <p className="mt-1 flex items-center gap-3 text-xs text-muted">
                    <span>{TEST_CATEGORY_LABELS[t.category]}</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" /> {t.durationMinutes} min
                    </span>
                    <span>{t.questionCount} questions</span>
                  </p>
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState icon={ClipboardCheck} title="No tests for this chapter yet" />
          ))}
      </div>

      <nav aria-label="Chapter navigation" className="mt-10 grid gap-3 border-t border-line pt-6 sm:grid-cols-2">
        {d.prev ? (
          <Link to={`/chapters/${d.prev._id}`} className="rounded-xl border border-line bg-surface p-4 hover:border-white/20">
            <span className="flex items-center gap-1 text-xs text-muted">
              <ArrowLeft className="size-3.5" /> Previous chapter
            </span>
            <span className="mt-1 block font-medium text-fg">{d.prev.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {d.next && (
          <Link to={`/chapters/${d.next._id}`} className="rounded-xl border border-line bg-surface p-4 text-right hover:border-white/20">
            <span className="flex items-center justify-end gap-1 text-xs text-muted">
              Next chapter <ArrowRight className="size-3.5" />
            </span>
            <span className="mt-1 block font-medium text-fg">{d.next.title}</span>
          </Link>
        )}
      </nav>
    </>
  );
}

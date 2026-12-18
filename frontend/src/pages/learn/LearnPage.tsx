import { BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { PageHeader, ProgressBar } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../../features/auth/AuthContext';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface SubjectRow {
  _id: string;
  name: string;
  code: string;
  isElective: boolean;
  description?: string;
  hasSyllabus: boolean;
  chapters: { total: number; completed: number };
}

export default function LearnPage() {
  useDocumentMeta('My subjects');
  const { user } = useAuth();
  const subjects = useApi<SubjectRow[]>((s) => api.get('/student/subjects', undefined, s), []);
  const p = user?.preferences;

  return (
    <>
      <PageHeader
        title="My subjects"
        description={`${p?.board?.abbreviation ?? ''} · Class ${p?.classLevel ?? ''}${p?.stream ? ` · ${p.stream}` : ''} · ${p?.medium?.name ?? ''} medium · ${p?.session ?? ''}`}
      />
      {subjects.loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      ) : subjects.error ? (
        <ErrorState message={subjects.error.message} onRetry={subjects.reload} />
      ) : !subjects.data?.length ? (
        <EmptyState icon={BookOpen} title="No subjects yet" description="Subjects for your board and class haven’t been added yet. We’ll show them here as soon as they are." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {subjects.data.map((s) => {
            const pct = s.chapters.total ? Math.round((s.chapters.completed / s.chapters.total) * 100) : 0;
            return (
              <Card key={s._id} interactive className="relative flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-lg font-semibold">
                    <Link to={`/subjects/${s._id}`} className="after:absolute after:inset-0">
                      {s.name}
                    </Link>
                  </h2>
                  {s.isElective && <span className="rounded-full bg-white/5 px-2 py-0.5 text-xs text-muted">Elective</span>}
                </div>
                {s.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{s.description}</p>}
                <div className="mt-auto pt-6">
                  {s.hasSyllabus && s.chapters.total ? (
                    <>
                      <div className="mb-2 flex justify-between text-xs text-muted">
                        <span>
                          {s.chapters.completed} of {s.chapters.total} chapters
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <ProgressBar value={pct} />
                    </>
                  ) : (
                    <p className="text-xs text-warn-600">Chapters coming soon</p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

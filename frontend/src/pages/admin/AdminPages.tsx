import { Download, FileUp } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { BarChart } from '../../components/ui/Charts';
import { Alert } from '../../components/ui/Form';
import { Input, PageHeader, Pagination, Select, Stat, TextArea } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { QuestionView, ResultBadge, type QuestionData } from '../../features/learning/QuestionView';
import type { Row } from '../../features/admin/resourceConfig';
import { useAuth } from '../../features/auth/AuthContext';
import { api, ApiRequestError } from '../../lib/api';
import { formatDate, STATUS_LABELS } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

// ── Overview ─────────────────────────────────────────────
export function AdminHomePage() {
  useDocumentMeta('Admin overview');
  const res = useApi<Row>((s) => api.get('/admin/reports/overview', undefined, s), []);
  if (res.loading) return <Skeleton className="h-96" />;
  if (res.error) return <ErrorState message={res.error.message} onRetry={res.reload} />;
  const d = res.data!;
  const students = d.users.byRole.student ?? 0;
  return (
    <>
      <PageHeader title="Overview" description="Platform health at a glance." />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Students" value={students} hint={`${d.users.newLast30Days} new in 30 days`} />
        <Stat label="Awaiting guardian" value={d.users.byStatus.pending_guardian_consent ?? 0} />
        <Stat label="Tests taken (30 days)" value={d.attempts.last30Days} />
        <Stat label="Open doubts" value={d.openDoubts} hint={<Link to="/doubts?all=1" className="text-brand-600">Answer →</Link>} />
        <Stat label="Answers to check" value={d.pendingEvaluations} hint={<Link to="/admin/evaluations" className="text-brand-600">Check →</Link>} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold">Tests taken per day (30 days)</h2>
          {d.attempts.byDay.length ? (
            <BarChart data={d.attempts.byDay.map((x: Row) => ({ label: x.day.slice(8), count: x.count }))} series={[{ key: 'count', label: 'Attempts', color: 'var(--color-brand-500)' }]} />
          ) : (
            <p className="text-sm text-muted">No attempts yet.</p>
          )}
        </Card>
        <Card className="overflow-x-auto p-5">
          <h2 className="mb-3 text-sm font-semibold">Content by status</h2>
          <table className="w-full text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-1 text-left font-medium">Type</th>
                {['draft', 'under_review', 'verified', 'published'].map((s) => (
                  <th key={s} className="py-1 text-right font-medium">
                    {STATUS_LABELS[s]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.content.map((c: Row) => (
                <tr key={c.type} className="border-t border-line">
                  <td className="py-2">
                    <Link to={`/admin/${c.type}`} className="hover:underline">
                      {c.label}
                    </Link>
                  </td>
                  {['draft', 'under_review', 'verified', 'published'].map((s) => (
                    <td key={s} className="py-2 text-right tabular-nums text-muted">
                      {c.byStatus[s] ?? 0}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </>
  );
}

// ── Review queue ─────────────────────────────────────────
export function VerificationQueuePage() {
  useDocumentMeta('Review queue');
  const [status, setStatus] = useState<'under_review' | 'verified'>('under_review');
  const res = useApi<Row[]>((s) => api.get('/admin/verification-queue', { status }, s), [status]);
  return (
    <>
      <PageHeader title="Review queue" description="Content waiting for a reviewer (to verify) or a publisher (to publish). Oldest first." />
      <Select className="mb-4 w-64" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Queue">
        <option value="under_review">Waiting for verification</option>
        <option value="verified">Verified, waiting to publish</option>
      </Select>
      {res.loading ? (
        <Skeleton className="h-60" />
      ) : res.error ? (
        <ErrorState message={res.error.message} onRetry={res.reload} />
      ) : !res.data?.length ? (
        <EmptyState icon={FileUp} title="Queue is empty" />
      ) : (
        <Card className="divide-y divide-line">
          {res.data.map((i) => (
            <Link key={`${i.type}-${i.id}`} to={`/admin/${i.type}/${i.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-white/5">
              <span className="w-32 shrink-0 text-xs text-muted">{i.label}</span>
              <span className="min-w-0 flex-1 truncate text-sm text-fg">{i.title || '(untitled)'}</span>
              <span className="text-xs text-muted">
                v{i.version} · {formatDate(i.updatedAt)}
              </span>
            </Link>
          ))}
        </Card>
      )}
    </>
  );
}

// ── Users ────────────────────────────────────────────────
const ROLES = ['student', 'teacher', 'content_editor', 'reviewer', 'admin', 'super_admin'];
export function UsersPage() {
  useDocumentMeta('Users');
  const { user: me } = useAuth();
  const [f, setF] = useState({ q: '', role: '', status: '', page: 1 });
  const [search, setSearch] = useState('');
  const res = useApi<Row[]>((s) => api.get('/admin/users', { q: f.q || undefined, role: f.role || undefined, status: f.status || undefined, page: f.page, limit: 25 }, s), [f]);
  const [msg, setMsg] = useState('');

  async function update(id: string, patch: Row) {
    setMsg('');
    try {
      await api.patch(`/admin/users/${id}`, patch);
      res.reload();
    } catch (e) {
      setMsg(e instanceof ApiRequestError ? e.message : 'Could not update.');
    }
  }

  return (
    <>
      <PageHeader title="Users & roles" description="Change roles, disable accounts and manage plans. Only super admins can change admin accounts." />
      <div className="mb-4 flex flex-wrap gap-3">
        <form
          className="w-full max-w-xs"
          onSubmit={(e) => {
            e.preventDefault();
            setF({ ...f, q: search, page: 1 });
          }}
        >
          <Input type="search" placeholder="Name or email" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search users" />
        </form>
        <Select className="w-44" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value, page: 1 })} aria-label="Role">
          <option value="">All roles</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r.replace('_', ' ')}
            </option>
          ))}
        </Select>
        <Select className="w-52" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value, page: 1 })} aria-label="Status">
          <option value="">All statuses</option>
          {['active', 'pending_guardian_consent', 'disabled', 'deletion_requested'].map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </Select>
      </div>
      {msg && (
        <Alert tone="error" className="mb-4">
          {msg}
        </Alert>
      )}
      {res.loading ? (
        <Skeleton className="h-80" />
      ) : res.error ? (
        <ErrorState message={res.error.message} onRetry={res.reload} />
      ) : (
        <>
          <Card className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Class</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Plan</th>
                  <th className="px-4 py-3 font-medium">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {res.data?.map((u) => (
                  <tr key={u._id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-fg">{u.name}</p>
                      <p className="text-xs text-muted">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-muted">{u.preferences?.board?.abbreviation ? `${u.preferences.board.abbreviation} ${u.preferences.classLevel ?? ''}` : '—'}</td>
                    <td className="px-4 py-3">
                      <select value={u.role} disabled={u._id === me?.id} onChange={(e) => update(u._id, { role: e.target.value })} className="h-9 rounded-lg border border-line bg-raised px-2 text-sm" aria-label={`Role for ${u.name}`}>
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r.replace('_', ' ')}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      {['active', 'disabled'].includes(u.status) ? (
                        <select value={u.status} disabled={u._id === me?.id} onChange={(e) => update(u._id, { status: e.target.value })} className="h-9 rounded-lg border border-line bg-raised px-2 text-sm" aria-label={`Status for ${u.name}`}>
                          <option value="active">active</option>
                          <option value="disabled">disabled</option>
                        </select>
                      ) : (
                        <span className="text-xs text-warn-600">{(u.status ?? 'unknown').replace(/_/g, ' ')}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <select value={u.plan ?? 'free'} onChange={(e) => update(u._id, { plan: e.target.value })} className="h-9 rounded-lg border border-line bg-raised px-2 text-sm" aria-label={`Plan for ${u.name}`}>
                        <option value="free">free</option>
                        <option value="premium">premium</option>
                      </select>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted">{formatDate(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Pagination page={f.page} totalPages={res.meta?.totalPages ?? 1} onChange={(p) => setF({ ...f, page: p })} />
        </>
      )}
    </>
  );
}

// ── CSV import ───────────────────────────────────────────
export function ImportPage() {
  useDocumentMeta('Bulk import');
  const [resource, setResource] = useState<'subjects' | 'chapters' | 'questions'>('questions');
  const [csv, setCsv] = useState('');
  const [report, setReport] = useState<Row | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const templates = useApi<Record<string, string>>((s) => api.get('/admin/import/templates', undefined, s), []);

  async function run(dryRun: boolean) {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post<Row>(`/admin/import/${resource}`, { csv, dryRun });
      setReport(data);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'Import failed.');
    } finally {
      setBusy(false);
    }
  }
  const template = templates.data?.[resource];

  return (
    <>
      <PageHeader title="Bulk import (CSV)" description="Add many subjects, chapters or questions at once. Every row is checked with the same rules as the forms, and everything is imported as a draft." />
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-end gap-3">
          <Select label="What are you importing?" value={resource} onChange={(e) => (setResource(e.target.value as typeof resource), setReport(null))} className="w-60">
            <option value="questions">Questions</option>
            <option value="chapters">Chapters (with topics)</option>
            <option value="subjects">Subjects</option>
          </Select>
          {template && (
            <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(template)}`} download={`learnora-${resource}-template.csv`} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm hover:bg-white/5">
              <Download className="size-4" /> Template
            </a>
          )}
          <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-4 text-sm hover:bg-white/5">
            <FileUp className="size-4" /> Choose CSV file
            <input type="file" accept=".csv,text/csv" className="sr-only" onChange={async (e) => setCsv((await e.target.files?.[0]?.text()) ?? '')} />
          </label>
        </div>
        {template && <pre className="overflow-x-auto rounded-lg bg-raised p-3 text-xs text-muted">{template}</pre>}
        <TextArea label="CSV" rows={10} value={csv} onChange={(e) => setCsv(e.target.value)} className="font-mono" />
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => run(true)} disabled={busy || !csv.trim()}>
            Check (dry run)
          </Button>
          <Button onClick={() => run(false)} disabled={busy || !csv.trim() || !report?.dryRun || report.valid !== report.total}>
            Import {report?.dryRun && report.valid === report.total ? `${report.total} rows` : ''}
          </Button>
        </div>
      </Card>
      {report && (
        <Card className="mt-6 p-5">
          <p className="mb-3 text-sm">
            {report.dryRun ? 'Dry run' : 'Imported'}: <strong>{report.valid}</strong> of {report.total} rows valid{!report.dryRun && ` · ${report.created} created as drafts`}.
          </p>
          <ul className="max-h-80 space-y-1 overflow-y-auto text-sm">
            {report.rows
              .filter((r: Row) => !r.ok)
              .map((r: Row) => (
                <li key={r.row} className="rounded-lg bg-danger-50 px-3 py-2 text-danger-600">
                  Row {r.row}: {r.errors.join('; ')}
                </li>
              ))}
          </ul>
        </Card>
      )}
    </>
  );
}

// ── Manual evaluation ────────────────────────────────────
export function EvaluationsPage() {
  useDocumentMeta('Answer checking');
  const res = useApi<Row[]>((s) => api.get('/admin/evaluations', undefined, s), []);
  return (
    <>
      <PageHeader title="Answer checking" description="Written answers waiting for marks. Oldest first." />
      {res.loading ? (
        <Skeleton className="h-60" />
      ) : res.error ? (
        <ErrorState message={res.error.message} onRetry={res.reload} />
      ) : !res.data?.length ? (
        <EmptyState icon={FileUp} title="Nothing to check" />
      ) : (
        <Card className="divide-y divide-line">
          {res.data.map((a) => (
            <Link key={a._id} to={`/admin/evaluations/${a._id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-white/5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-fg">{a.test?.title}</span>
                <span className="text-xs text-muted">{a.user?.name}</span>
              </span>
              <span className="text-xs text-muted">
                {a.result?.pending} to mark · {formatDate(a.submittedAt)}
              </span>
            </Link>
          ))}
        </Card>
      )}
    </>
  );
}

export function EvaluateAttemptPage() {
  const { id } = useParams();
  const res = useApi<Row>((s) => api.get(`/tests/attempts/${id}/result`, undefined, s), [id]);
  const [marks, setMarks] = useState<Record<string, { marks: string; feedback: string }>>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  useDocumentMeta('Check answers');
  if (res.loading) return <Skeleton className="h-96" />;
  if (res.error) return <ErrorState message={res.error.message} />;
  const d = res.data!;
  const written = d.questions.filter((q: Row) => q.type === 'short' || q.type === 'long');

  async function save() {
    setMsg(null);
    const evaluations = Object.entries(marks)
      .filter(([, v]) => v.marks !== '')
      .map(([question, v]) => ({ question, marks: Number(v.marks), feedback: v.feedback || undefined }));
    if (!evaluations.length) return;
    try {
      const { data } = await api.post<Row>(`/admin/attempts/${id}/evaluate`, { evaluations });
      setMsg({ tone: 'success', text: data.pendingManualReview ? 'Saved. Some answers still need marks.' : `All marked. Final score ${data.result.obtainedMarks}/${data.result.totalMarks}.` });
      res.reload();
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof ApiRequestError ? e.message : 'Could not save.' });
    }
  }

  return (
    <>
      <PageHeader crumbs={[{ to: '/admin/evaluations', label: 'Answer checking' }, { label: d.student?.name ?? 'Attempt' }]} title={d.test?.title} description={`${d.student?.name ?? ''} · submitted ${formatDate(d.submittedAt)}`} />
      <div className="space-y-4">
        {written.map((q: Row) => (
          <Card key={q._id} className="p-5">
            <div className="mb-3 flex justify-between">
              <p className="text-sm font-semibold">Question {q.number}</p>
              <ResultBadge status={q.status} marks={q.marksAwarded} max={q.maxMarks} />
            </div>
            <QuestionView question={q as QuestionData} value={q.response} correctAnswer={q.correctAnswer ?? ''} />
            <div className="mt-4 grid gap-3 sm:grid-cols-[140px_1fr]">
              <Input label={`Marks (0–${q.maxMarks})`} type="number" min={0} max={q.maxMarks} step="0.5" value={marks[q._id]?.marks ?? ''} onChange={(e) => setMarks({ ...marks, [q._id]: { feedback: marks[q._id]?.feedback ?? '', marks: e.target.value } })} />
              <Input label="Feedback for the student" value={marks[q._id]?.feedback ?? ''} onChange={(e) => setMarks({ ...marks, [q._id]: { marks: marks[q._id]?.marks ?? '', feedback: e.target.value } })} />
            </div>
          </Card>
        ))}
      </div>
      {msg && (
        <Alert tone={msg.tone} className="mt-4">
          {msg.text}
        </Alert>
      )}
      <Button className="mt-4" onClick={save}>
        Save marks
      </Button>
    </>
  );
}

// ── Settings & activity ──────────────────────────────────
export function PlatformSettingsPage() {
  useDocumentMeta('Platform settings');
  const res = useApi<Row>((s) => api.get('/admin/settings', undefined, s), []);
  const [form, setForm] = useState<Row | null>(null);
  const [msg, setMsg] = useState('');
  if (res.loading) return <Skeleton className="h-60" />;
  if (res.error) return <ErrorState message={res.error.message} />;
  const f = form ?? res.data!;
  return (
    <div className="w-full">
      <PageHeader title="Platform settings" />
      <Card className="space-y-5 p-5">
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={Boolean(f.premiumEnabled)} onChange={(e) => setForm({ ...f, premiumEnabled: e.target.checked })} className="mt-1 size-4 accent-[var(--color-brand-500)]" />
          <span>
            <span className="font-medium text-fg">Enable premium content</span>
            <span className="block text-muted">When off, everything marked premium is open to all students. Keep essential learning material free.</span>
          </span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={f.allowRegistrations !== false} onChange={(e) => setForm({ ...f, allowRegistrations: e.target.checked })} className="mt-1 size-4 accent-[var(--color-brand-500)]" />
          <span>
            <span className="font-medium text-fg">Allow new sign-ups</span>
          </span>
        </label>
        <Input label="Site notice (optional)" value={f.siteNotice ?? ''} onChange={(e) => setForm({ ...f, siteNotice: e.target.value })} maxLength={300} />
        {msg && <Alert tone="success">{msg}</Alert>}
        <Button
          onClick={async () => {
            await api.put('/admin/settings', { premiumEnabled: Boolean(f.premiumEnabled), allowRegistrations: f.allowRegistrations !== false, siteNotice: f.siteNotice ?? '' });
            setMsg('Saved.');
          }}
        >
          Save
        </Button>
      </Card>
    </div>
  );
}

export function ActivityPage() {
  useDocumentMeta('Activity log');
  const [page, setPage] = useState(1);
  const res = useApi<Row[]>((s) => api.get('/admin/activity', { page, limit: 50 }, s), [page]);
  return (
    <>
      <PageHeader title="Activity log" description="Every change made in the admin panel." />
      {res.loading ? (
        <Skeleton className="h-80" />
      ) : res.error ? (
        <ErrorState message={res.error.message} onRetry={res.reload} />
      ) : (
        <>
          <Card className="divide-y divide-line text-sm">
            {res.data?.map((a) => (
              <div key={a._id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5">
                <span className="w-36 shrink-0 text-xs text-muted">{formatDate(a.createdAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
                <span className="font-medium text-fg">{a.actor?.name ?? 'Unknown'}</span>
                <span className="text-muted">{a.action}</span>
                <span className="text-muted">{a.entityType}</span>
              </div>
            ))}
          </Card>
          <Pagination page={page} totalPages={res.meta?.totalPages ?? 1} onChange={setPage} />
        </>
      )}
    </>
  );
}

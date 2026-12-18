import { MessageCircleQuestion, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Alert } from '../../components/ui/Form';
import { Input, Modal, PageHeader, Select, Tabs, TextArea } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../../features/auth/AuthContext';
import { api, ApiRequestError } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatDate } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface DoubtRow {
  _id: string;
  title: string;
  status: 'open' | 'answered' | 'closed';
  subject?: { name: string };
  chapter?: { title: string };
  user?: { name: string };
  replyCount: number;
  createdAt: string;
  updatedAt: string;
}
interface Doubt extends Omit<DoubtRow, 'replyCount'> {
  body: string;
  user: { _id: string; name: string } | { name: string };
  replies: { _id: string; authorName?: string; authorRole?: string; body: string; createdAt: string }[];
}

const STATUS_CLS = { open: 'bg-warn-50 text-warn-600', answered: 'bg-leaf-50 text-leaf-700', closed: 'bg-white/5 text-muted' };

export function DoubtsPage() {
  useDocumentMeta('Doubts');
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const staff = user?.permissions.includes('doubts:answer');
  const all = staff && params.get('all') === '1';
  const [status, setStatus] = useState<'' | 'open' | 'answered' | 'closed'>(all ? 'open' : '');
  const res = useApi<DoubtRow[]>((s) => api.get('/doubts', { status: status || undefined, all: all || undefined }, s), [status, all]);
  const subjects = useApi<{ _id: string; name: string }[]>((s) => (user?.onboardingCompleted ? api.get('/student/subject-options', undefined, s) : Promise.resolve({ data: [] })), []);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', body: '', subject: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    setBusy(true);
    try {
      const { data } = await api.post<{ _id: string }>('/doubts', form);
      navigate(`/doubts/${data._id}`);
    } catch (err) {
      setErrors(err instanceof ApiRequestError ? { ...err.fieldErrors, form: Object.keys(err.fieldErrors).length ? '' : err.message } : { form: 'Could not send.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title={all ? 'Student doubts' : 'My doubts'}
        description={all ? 'Questions from students waiting for an answer.' : 'Ask a question about anything you’re studying. A teacher will reply here.'}
        actions={
          <>
            {staff && (
              <Button variant="secondary" size="sm" onClick={() => setParams(all ? {} : { all: '1' })}>
                {all ? 'My doubts' : 'All student doubts'}
              </Button>
            )}
            {!all && (
              <Button size="sm" onClick={() => setOpen(true)}>
                <Plus className="size-4" /> Ask a doubt
              </Button>
            )}
          </>
        }
      />
      <Tabs
        value={status}
        onChange={setStatus}
        tabs={[
          { value: '' as const, label: 'All' },
          { value: 'open' as const, label: 'Open' },
          { value: 'answered' as const, label: 'Answered' },
          { value: 'closed' as const, label: 'Closed' },
        ]}
      />
      <div className="mt-6">
        {res.loading ? (
          <Skeleton className="h-40" />
        ) : res.error ? (
          <ErrorState message={res.error.message} onRetry={res.reload} />
        ) : !res.data?.length ? (
          <EmptyState icon={MessageCircleQuestion} title="No doubts here" description={all ? 'All caught up.' : 'Stuck on something? Ask and a teacher will help.'} />
        ) : (
          <Card className="divide-y divide-line">
            {res.data.map((d) => (
              <Link key={d._id} to={`/doubts/${d._id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-white/5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-fg">{d.title}</p>
                  <p className="text-xs text-muted">{[d.user?.name, d.subject?.name, d.chapter?.title, formatDate(d.createdAt)].filter(Boolean).join(' · ')}</p>
                </div>
                <span className="text-xs text-muted">{d.replyCount} repl{d.replyCount === 1 ? 'y' : 'ies'}</span>
                <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium capitalize', STATUS_CLS[d.status])}>{d.status}</span>
              </Link>
            ))}
          </Card>
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Ask a doubt"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={busy}>
              {busy ? 'Sending…' : 'Send'}
            </Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-4">
          <Input label="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} error={errors.title} maxLength={200} />
          <Select label="Subject (optional)" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}>
            <option value="">Choose a subject</option>
            {subjects.data?.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </Select>
          <TextArea label="Your question" rows={6} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} error={errors.body} maxLength={5000} hint="Tell us what you tried and where you got stuck." />
          {errors.form && <Alert tone="error">{errors.form}</Alert>}
        </form>
      </Modal>
    </>
  );
}

export function DoubtPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const res = useApi<Doubt>((s) => api.get(`/doubts/${id}`, undefined, s), [id]);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useDocumentMeta(res.data?.title ?? 'Doubt');
  if (res.loading) return <Skeleton className="h-64" />;
  if (res.error) return <ErrorState message={res.error.message} onRetry={res.reload} />;
  const d = res.data!;
  const mine = '_id' in d.user && d.user._id === user?.id;

  async function send(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post(`/doubts/${d._id}/replies`, { body: reply });
      setReply('');
      res.reload();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not send.');
    } finally {
      setBusy(false);
    }
  }
  async function setStatus(status: 'open' | 'closed') {
    await api.patch(`/doubts/${d._id}/status`, { status });
    res.reload();
  }

  return (
    <div className="w-full">
      <PageHeader
        crumbs={[{ to: '/doubts', label: 'Doubts' }, { label: d.title }]}
        title={d.title}
        actions={
          d.status === 'closed' ? (
            <Button variant="secondary" size="sm" onClick={() => setStatus('open')}>
              Reopen
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => setStatus('closed')}>
              {mine ? 'Mark as solved' : 'Close'}
            </Button>
          )
        }
      />
      <Card className="p-5">
        <p className="mb-2 text-xs text-muted">{[d.user.name, d.subject?.name, d.chapter?.title, formatDate(d.createdAt)].filter(Boolean).join(' · ')}</p>
        <p className="whitespace-pre-line leading-relaxed text-ink">{d.body}</p>
      </Card>
      <ol className="mt-4 space-y-3">
        {d.replies.map((r) => (
          <li key={r._id}>
            <Card className={cn('p-5', r.authorRole !== 'student' && 'border-leaf-500/30')}>
              <p className="mb-2 text-xs text-muted">
                <span className="font-medium text-fg">{r.authorName ?? 'User'}</span>
                {r.authorRole && r.authorRole !== 'student' && <span className="ml-2 rounded-full bg-leaf-50 px-2 py-0.5 text-leaf-700">Teacher</span>} · {formatDate(r.createdAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
              </p>
              <p className="whitespace-pre-line leading-relaxed text-ink">{r.body}</p>
            </Card>
          </li>
        ))}
      </ol>
      {d.status !== 'closed' && (
        <form onSubmit={send} className="mt-6 space-y-3">
          <TextArea label={mine ? 'Add a follow-up' : 'Your answer'} rows={4} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={5000} />
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" disabled={busy || reply.trim().length < 2}>
            {busy ? 'Sending…' : 'Send reply'}
          </Button>
        </form>
      )}
    </div>
  );
}

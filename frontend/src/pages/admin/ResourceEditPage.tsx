import { History, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Alert } from '../../components/ui/Form';
import { Modal, PageHeader, StatusPill } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/States';
import { FieldInput, toFormState, toPayload } from '../../features/admin/fields';
import { RESOURCE_BY_NAME, type Row } from '../../features/admin/resourceConfig';
import { useAuth } from '../../features/auth/AuthContext';
import { api, ApiRequestError } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatDate, STATUS_LABELS } from '../../lib/format';
import { useDocumentMeta } from '../../lib/useDocumentMeta';
import NotFoundPage from '../NotFoundPage';

const NEXT: Record<string, { to: string; label: string; perm: string; primary?: boolean }[]> = {
  draft: [{ to: 'under_review', label: 'Send for review', perm: 'content:update', primary: true }],
  under_review: [
    { to: 'verified', label: 'Mark verified', perm: 'content:verify', primary: true },
    { to: 'draft', label: 'Back to draft', perm: 'content:update' },
  ],
  verified: [
    { to: 'published', label: 'Publish', perm: 'content:publish', primary: true },
    { to: 'under_review', label: 'Send back to review', perm: 'content:update' },
  ],
  published: [
    { to: 'archived', label: 'Archive (unpublish)', perm: 'content:publish' },
    { to: 'under_review', label: 'Unpublish for review', perm: 'content:update' },
  ],
  archived: [{ to: 'draft', label: 'Restore as draft', perm: 'content:update' }],
};

export default function ResourceEditPage() {
  const { resource = '', id = 'new' } = useParams();
  const def = RESOURCE_BY_NAME.get(resource);
  const navigate = useNavigate();
  const { user } = useAuth();
  const isNew = id === 'new';
  const [doc, setDoc] = useState<Row | null>(null);
  const [form, setForm] = useState<Row>({});
  const [loading, setLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [versions, setVersions] = useState<Row[] | null>(null);
  useDocumentMeta(def ? `${isNew ? 'New' : 'Edit'} ${def.singular}` : 'Admin');

  useEffect(() => {
    if (!def) return;
    if (isNew) {
      setForm(toFormState(def.fields, def.defaults ?? {}));
      setDoc(null);
      return;
    }
    setLoading(true);
    api
      .get<Row>(`/admin/${resource}/${id}`)
      .then((r) => {
        setDoc(r.data);
        setForm(toFormState(def.fields, r.data));
      })
      .catch((e) => setLoadError(e instanceof ApiRequestError ? e.message : 'Could not load.'))
      .finally(() => setLoading(false));
  }, [def, resource, id, isNew]);

  if (!def) return <NotFoundPage />;
  if (loading) return <Skeleton className="h-96" />;
  if (loadError) return <ErrorState message={loadError} />;
  const can = (p: string) => user?.permissions.includes(p);
  const status = doc?.workflow?.status as string | undefined;

  const handleError = (e: unknown) => {
    if (e instanceof ApiRequestError) {
      setErrors(e.fieldErrors);
      setMessage({ tone: 'error', text: Object.keys(e.fieldErrors).length ? 'Please fix the highlighted fields.' : e.message });
    } else setMessage({ tone: 'error', text: 'Something went wrong.' });
  };

  async function save(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      const payload = toPayload(def!.fields, form);
      if (isNew) {
        const { data } = await api.post<Row>(`/admin/${resource}`, payload);
        navigate(`/admin/${resource}/${data._id}`, { replace: true });
        setMessage({ tone: 'success', text: 'Created as a draft.' });
      } else {
        const { data } = await api.patch<Row>(`/admin/${resource}/${id}`, payload);
        setDoc(data);
        setMessage({ tone: 'success', text: data.workflow?.status === 'under_review' && status !== 'under_review' ? 'Saved. Because it was edited, it went back to review.' : 'Saved.' });
      }
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  }

  async function transition(to: string) {
    setBusy(true);
    setMessage(null);
    try {
      const { data } = await api.post<Row>(`/admin/${resource}/${id}/transition`, { to });
      setDoc((d) => ({ ...d, workflow: data.workflow }));
      setMessage({ tone: 'success', text: `Status: ${STATUS_LABELS[to]}.` });
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete this ${def!.singular}? This can’t be undone.`)) return;
    try {
      await api.delete(`/admin/${resource}/${id}`);
      navigate(`/admin/${resource}`, { replace: true });
    } catch (err) {
      handleError(err);
    }
  }

  return (
    <>
      <PageHeader
        crumbs={[{ to: `/admin/${resource}`, label: def.label }, { label: isNew ? 'New' : 'Edit' }]}
        title={isNew ? `New ${def.singular}` : (doc?.title ?? doc?.name ?? String(doc?.stem ?? '').slice(0, 80)) || `Edit ${def.singular}`}
        actions={
          !isNew && (
            <div className="flex items-center gap-2">
              {def.workflow && <StatusPill status={status} />}
              {def.workflow && (
                <Button variant="ghost" size="sm" onClick={() => api.get<Row[]>(`/admin/${resource}/${id}/versions`).then((r) => setVersions(r.data))}>
                  <History className="size-4" /> History
                </Button>
              )}
              {(!def.workflow || ['draft', 'archived'].includes(status ?? '')) && (
                <Button variant="ghost" size="sm" onClick={remove} className="text-danger-600">
                  <Trash2 className="size-4" />
                </Button>
              )}
            </div>
          )
        }
      />

      {def.workflow && !isNew && (
        <Card className="mb-6 flex flex-wrap items-center gap-3 p-4">
          <p className="mr-auto text-sm text-muted">
            Version {doc?.workflow?.version ?? 1}
            {doc?.workflow?.publishedAt && ` · published ${formatDate(doc.workflow.publishedAt)}`}
            {doc?.workflow?.verifiedAt && ` · verified ${formatDate(doc.workflow.verifiedAt)}`}
          </p>
          {(NEXT[status ?? 'draft'] ?? [])
            .filter((n) => can(n.perm))
            .map((n) => (
              <Button key={n.to} size="sm" variant={n.primary ? 'primary' : 'secondary'} onClick={() => transition(n.to)} disabled={busy}>
                {n.label}
              </Button>
            ))}
        </Card>
      )}

      {message && (
        <Alert tone={message.tone} className="mb-5">
          {message.text}
        </Alert>
      )}

      <form onSubmit={save} noValidate>
        <Card className="grid gap-5 p-4 sm:grid-cols-2 sm:p-6">
          {def.fields.map((f) => (
            <div key={f.name} className={cn((f.wide || f.type === 'question') && 'sm:col-span-2')}>
              <FieldInput field={f} form={form} setForm={setForm} errors={errors} />
            </div>
          ))}
        </Card>
        <div className="sticky bottom-0 mt-4 flex justify-end gap-2 border-t border-line bg-canvas/90 py-3 backdrop-blur">
          <Button type="button" variant="ghost" onClick={() => navigate(`/admin/${resource}`)}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !can(def.write)}>
            {busy ? 'Saving…' : isNew ? 'Create draft' : 'Save changes'}
          </Button>
        </div>
      </form>

      <Modal open={versions !== null} onClose={() => setVersions(null)} title="Version history">
        <ol className="space-y-2 text-sm">
          {versions?.map((v) => (
            <li key={v._id} className="flex justify-between gap-3 rounded-lg bg-raised px-3 py-2">
              <span>
                v{v.version} · {String(v.action).replace('status:', '→ ')}
              </span>
              <span className="text-muted">
                {v.changedBy?.name ?? 'Unknown'} · {formatDate(v.createdAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
              </span>
            </li>
          ))}
        </ol>
      </Modal>
    </>
  );
}

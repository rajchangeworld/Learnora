import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ButtonLink } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, PageHeader, Pagination, Select, StatusPill } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/States';
import { RESOURCE_BY_NAME, type Row } from '../../features/admin/resourceConfig';
import { useAuth } from '../../features/auth/AuthContext';
import { api } from '../../lib/api';
import { formatDate, STATUS_LABELS } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';
import NotFoundPage from '../NotFoundPage';

export default function ResourceListPage() {
  const { resource = '' } = useParams();
  const def = RESOURCE_BY_NAME.get(resource);
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const f = Object.fromEntries(params) as Record<string, string>;
  const [q, setQ] = useState(f.q ?? '');
  const page = Number(f.page ?? 1);
  const res = useApi<Row[]>((s) => (def ? api.get(`/admin/${resource}`, { ...f, page, limit: 25 }, s) : new Promise(() => undefined)), [resource, params.toString()]);
  useDocumentMeta(def ? `${def.label} · Admin` : 'Admin');
  if (!def) return <NotFoundPage />;
  const canWrite = user?.permissions.includes(def.write);
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    next.delete('page');
    setParams(next);
  };

  return (
    <>
      <PageHeader
        title={def.label}
        actions={
          canWrite && (
            <ButtonLink to={`/admin/${resource}/new`} size="sm">
              <Plus className="size-4" /> New {def.singular}
            </ButtonLink>
          )
        }
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            set('q', q.trim());
          }}
          className="w-full max-w-xs"
        >
          <Input type="search" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        </form>
        {def.workflow && (
          <Select value={f.status ?? ''} onChange={(e) => set('status', e.target.value)} aria-label="Status" className="w-44">
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        )}
        {def.filters?.map((fl) => (
          <Select key={fl.name} value={f[fl.name] ?? ''} onChange={(e) => set(fl.name, e.target.value)} aria-label={fl.label} className="w-48">
            <option value="">All: {fl.label}</option>
            {fl.options.map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        ))}
      </div>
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
                  {def.columns.map((c) => (
                    <th key={c.key} className="px-4 py-3 font-medium">
                      {c.label}
                    </th>
                  ))}
                  {def.workflow && <th className="px-4 py-3 font-medium">Status</th>}
                  <th className="px-4 py-3 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {res.data?.map((r) => (
                  <tr key={r._id} className="hover:bg-white/5">
                    {def.columns.map((c, i) => (
                      <td key={c.key} className="max-w-xs truncate px-4 py-3">
                        {i === 0 ? (
                          <Link to={`/admin/${resource}/${r._id}`} className="font-medium text-fg hover:underline">
                            {(c.render ? c.render(r) : String(r[c.key] ?? '')) || '(untitled)'}
                          </Link>
                        ) : c.render ? (
                          c.render(r)
                        ) : (
                          String(r[c.key] ?? '')
                        )}
                      </td>
                    ))}
                    {def.workflow && (
                      <td className="px-4 py-3">
                        <StatusPill status={r.workflow?.status} />
                      </td>
                    )}
                    <td className="whitespace-nowrap px-4 py-3 text-muted">{formatDate(r.updatedAt)}</td>
                  </tr>
                ))}
                {!res.data?.length && (
                  <tr>
                    <td colSpan={def.columns.length + 2} className="px-4 py-10 text-center text-muted">
                      Nothing here yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Card>
          <p className="mt-3 text-xs text-muted">{res.meta?.total ?? 0} total</p>
          <Pagination page={page} totalPages={res.meta?.totalPages ?? 1} onChange={(p) => set('page', String(p))} />
        </>
      )}
    </>
  );
}

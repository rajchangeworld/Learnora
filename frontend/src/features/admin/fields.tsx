import { ArrowDown, ArrowUp, FileUp, Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Markdown } from '../../components/ui/Markdown';
import { Input, Select, TextArea } from '../../components/ui/Kit';
import { api, ApiRequestError, fileUrl, uploadFile } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatBytes, QUESTION_TYPE_LABELS, STATUS_LABELS } from '../../lib/format';
import { RESOURCE_BY_NAME, type FieldDef, type Row } from './resourceConfig';

const idOf = (v: unknown): string => (v && typeof v === 'object' ? String((v as Row)._id ?? '') : String(v ?? ''));

/** Searchable reference picker backed by the admin list API. */
export function RefSelect({ resource, value, onChange, label, error }: { resource: string; value: unknown; onChange: (id: string) => void; label: (r: Row) => string; error?: string }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Row[]>([]);
  const [current, setCurrent] = useState<Row | null>(value && typeof value === 'object' ? (value as Row) : null);
  const box = useRef<HTMLDivElement>(null);
  const id = idOf(value);

  useEffect(() => {
    if (!id) return setCurrent(null);
    if (current && current._id === id) return;
    api.get<Row>(`/admin/${resource}/${id}`).then((r) => setCurrent(r.data)).catch(() => setCurrent({ _id: id }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, resource]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      api.get<Row[]>(`/admin/${resource}`, { q: q || undefined, limit: 20 }).then((r) => setOptions(r.data)).catch(() => setOptions([]));
    }, 200);
    return () => clearTimeout(t);
  }, [q, open, resource]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  return (
    <div ref={box} className="relative">
      <div className={cn('flex h-11 items-center gap-2 rounded-xl border bg-raised px-3', error ? 'border-danger-600' : 'border-line', open && 'border-brand-500')}>
        <Search className="size-4 shrink-0 text-muted" />
        <input
          value={open ? q : current ? label(current) || current._id : ''}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => {
            setOpen(true);
            setQ('');
          }}
          placeholder={`Search ${RESOURCE_BY_NAME.get(resource)?.label.toLowerCase() ?? resource}…`}
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted/70"
        />
        {id && (
          <button type="button" onClick={() => onChange('')} aria-label="Clear" className="text-muted hover:text-fg">
            <X className="size-4" />
          </button>
        )}
      </div>
      {open && (
        <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-line bg-surface py-1 shadow-raised">
          {options.map((o) => (
            <li key={o._id}>
              <button
                type="button"
                onClick={() => {
                  onChange(o._id);
                  setCurrent(o);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-white/5"
              >
                <span className="truncate">{label(o) || o._id}</span>
                {o.workflow?.status && <span className="shrink-0 text-xs text-muted">{STATUS_LABELS[o.workflow.status]}</span>}
              </button>
            </li>
          ))}
          {!options.length && <li className="px-3 py-2 text-sm text-muted">No matches</li>}
        </ul>
      )}
      {error && <p className="mt-1 text-sm text-danger-600">{error}</p>}
    </div>
  );
}

function RefMulti({ resource, value, onChange, label }: { resource: string; value: unknown[]; onChange: (v: string[]) => void; label: (r: Row) => string }) {
  const [all, setAll] = useState<Row[]>([]);
  useEffect(() => {
    api.get<Row[]>(`/admin/${resource}`, { limit: 100 }).then((r) => setAll(r.data)).catch(() => undefined);
  }, [resource]);
  const ids = (value ?? []).map(idOf);
  return (
    <div className="flex flex-wrap gap-2">
      {all.map((o) => {
        const on = ids.includes(o._id);
        return (
          <button
            key={o._id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? ids.filter((x) => x !== o._id) : [...ids, o._id])}
            className={cn('rounded-full border px-3 py-1 text-sm', on ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line text-muted hover:text-fg')}
          >
            {label(o)}
          </button>
        );
      })}
    </div>
  );
}

function Chips({ options, value, onChange }: { options: [string, string][]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([v, l]) => {
        const on = value.includes(v);
        return (
          <button key={v} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== v) : [...value, v])} className={cn('rounded-full border px-3 py-1 text-sm', on ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line text-muted hover:text-fg')}>
            {l}
          </button>
        );
      })}
    </div>
  );
}

export function FileField({ value, onChange }: { value?: Row; onChange: (v: Row | undefined) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div className="rounded-xl border border-dashed border-line p-4">
      {value?.url ? (
        <div className="flex items-center justify-between gap-3 text-sm">
          <a href={fileUrl(value.url)} target="_blank" rel="noopener noreferrer" className="truncate text-brand-600 hover:underline">
            {value.name ?? value.url} {value.size ? `· ${formatBytes(value.size)}` : ''}
          </a>
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(undefined)}>
            <Trash2 className="size-4" /> Remove
          </Button>
        </div>
      ) : (
        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted hover:text-fg">
          <FileUp className="size-4" /> {busy ? 'Uploading…' : 'Upload PDF, PNG, JPEG or WebP (max 20 MB)'}
          <input
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={busy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setBusy(true);
              setError('');
              try {
                onChange(await uploadFile(f));
              } catch (err) {
                setError(err instanceof ApiRequestError ? err.message : 'Upload failed');
              } finally {
                setBusy(false);
                e.target.value = '';
              }
            }}
          />
        </label>
      )}
      {error && <p className="mt-2 text-sm text-danger-600">{error}</p>}
    </div>
  );
}

function SourceField({ value, onChange, errors }: { value?: Row; onChange: (v: Row) => void; errors: Record<string, string> }) {
  const v = value ?? { kind: 'original', name: '', license: 'unknown', isSample: false };
  const set = (k: string, x: unknown) => onChange({ ...v, [k]: x });
  return (
    <div className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-2">
      <Select label="Source type" value={v.kind} onChange={(e) => set('kind', e.target.value)}>
        <option value="official">Official (the board itself)</option>
        <option value="licensed">Licensed</option>
        <option value="original">Original (written for Learnora)</option>
        <option value="public_resource">Public resource</option>
        <option value="sample">Sample / demo</option>
      </Select>
      <Select label="Licence" value={v.license} onChange={(e) => set('license', e.target.value)} error={errors['source.license']}>
        <option value="unknown">Unknown — can’t publish yet</option>
        <option value="official_public">Official, publicly shared</option>
        <option value="original">Our own</option>
        <option value="licensed">Licensed to us</option>
        <option value="cc_by">CC BY</option>
        <option value="cc_by_sa">CC BY-SA</option>
      </Select>
      <Input label="Source name" value={v.name ?? ''} onChange={(e) => set('name', e.target.value)} error={errors['source.name']} />
      <Input label="Source URL" value={v.url ?? ''} onChange={(e) => set('url', e.target.value)} error={errors['source.url']} />
      <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
        <input type="checkbox" checked={Boolean(v.isSample)} onChange={(e) => set('isSample', e.target.checked)} className="size-4 accent-[var(--color-brand-500)]" />
        This is sample content (always labelled “Sample content” to students)
      </label>
    </div>
  );
}

function VerificationField({ value, onChange }: { value?: Row; onChange: (v: Row) => void }) {
  const v = value ?? { status: 'pending' };
  return (
    <div className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-[200px_1fr]">
      <Select label="Status" value={v.status} onChange={(e) => onChange({ ...v, status: e.target.value })}>
        <option value="pending">Not checked yet</option>
        <option value="verified">Checked — matches official source</option>
        <option value="needs_update">Needs update</option>
      </Select>
      <Input label="Note" value={v.note ?? ''} onChange={(e) => onChange({ ...v, note: e.target.value })} />
      {v.checkedAt && <p className="text-xs text-muted sm:col-span-2">Last checked {new Date(v.checkedAt).toLocaleString('en-IN')}</p>}
    </div>
  );
}

const nextId = (opts: Row[], numeric = false) => {
  if (numeric) return String(opts.length + 1);
  const used = new Set(opts.map((o) => o.id));
  for (let i = 0; i < 26; i++) {
    const c = String.fromCharCode(97 + i);
    if (!used.has(c)) return c;
  }
  return `o${opts.length + 1}`;
};

function OptionList({ title, opts, setOpts, numeric }: { title: string; opts: Row[]; setOpts: (o: Row[]) => void; numeric?: boolean }) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-fg">{title}</p>
      <div className="space-y-2">
        {opts.map((o, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-line text-xs text-muted">{o.id}</span>
            <input value={o.text} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-raised px-3 text-sm outline-none focus:border-brand-500" aria-label={`Option ${o.id}`} />
            <button type="button" onClick={() => setOpts(opts.filter((_, j) => j !== i))} aria-label={`Remove option ${o.id}`} className="text-muted hover:text-danger-600">
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
      </div>
      <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => setOpts([...opts, { id: nextId(opts, numeric), text: '' }])}>
        <Plus className="size-4" /> Add
      </Button>
    </div>
  );
}

/** Edits type, stem, options and the answer together, since they depend on each other. */
function QuestionEditor({ form, setForm, errors }: { form: Row; setForm: (f: Row) => void; errors: Record<string, string> }) {
  const set = (patch: Row) => setForm({ ...form, ...patch });
  const type = form.type as string;
  const opts: Row[] = form.options ?? [];
  const right: Row[] = form.matchOptions ?? [];
  const answer = form.answer;

  return (
    <div className="space-y-4 rounded-xl border border-line p-4">
      <Select
        label="Question type"
        value={type}
        onChange={(e) => {
          const t = e.target.value;
          const defaults: Record<string, unknown> = { single: undefined, multiple: [], true_false: true, fill_blank: [], numerical: { value: 0, tolerance: 0 }, match: {}, short: '', long: '' };
          set({ type: t, answer: defaults[t], options: ['single', 'multiple', 'match'].includes(t) ? (opts.length ? opts : [{ id: 'a', text: '' }, { id: 'b', text: '' }]) : [], matchOptions: t === 'match' ? (right.length ? right : [{ id: '1', text: '' }, { id: '2', text: '' }]) : [] });
        }}
      >
        {Object.entries(QUESTION_TYPE_LABELS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
      <TextArea label="Question (Markdown)" rows={4} value={form.stem ?? ''} onChange={(e) => set({ stem: e.target.value })} error={errors.stem} />

      {(type === 'single' || type === 'multiple') && (
        <>
          <OptionList title="Options" opts={opts} setOpts={(o) => set({ options: o })} />
          <div>
            <p className="mb-2 text-sm font-medium text-fg">Correct answer{type === 'multiple' ? 's' : ''}</p>
            <div className="flex flex-wrap gap-2">
              {opts.map((o) => {
                const on = type === 'single' ? answer === o.id : Array.isArray(answer) && answer.includes(o.id);
                return (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set({ answer: type === 'single' ? o.id : on ? (answer as string[]).filter((x) => x !== o.id) : [...((answer as string[]) ?? []), o.id] })}
                    className={cn('rounded-lg border px-3 py-1.5 text-sm', on ? 'border-leaf-500 bg-leaf-50 text-leaf-700' : 'border-line text-muted')}
                  >
                    {o.id}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
      {type === 'true_false' && (
        <Select label="Correct answer" value={String(answer)} onChange={(e) => set({ answer: e.target.value === 'true' })}>
          <option value="true">True</option>
          <option value="false">False</option>
        </Select>
      )}
      {type === 'fill_blank' && (
        <Input
          label="Accepted answers"
          hint="Separate alternatives with |  (matching ignores case and extra spaces)"
          value={Array.isArray(answer) ? answer.join(' | ') : ''}
          onChange={(e) => set({ answer: e.target.value.split('|').map((s) => s.trim()).filter(Boolean) })}
        />
      )}
      {type === 'numerical' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Correct value" type="number" step="any" value={(answer as Row)?.value ?? ''} onChange={(e) => set({ answer: { ...(answer as Row), value: e.target.value === '' ? undefined : Number(e.target.value) } })} />
          <Input label="Tolerance (±)" type="number" step="any" min={0} value={(answer as Row)?.tolerance ?? 0} onChange={(e) => set({ answer: { ...(answer as Row), tolerance: Number(e.target.value) || 0 } })} />
        </div>
      )}
      {type === 'match' && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <OptionList title="Left column" opts={opts} setOpts={(o) => set({ options: o })} />
            <OptionList title="Right column" opts={right} setOpts={(o) => set({ matchOptions: o })} numeric />
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-fg">Correct matches</p>
            {opts.map((l) => (
              <div key={l.id} className="mb-2 flex items-center gap-3 text-sm">
                <span className="w-40 truncate">
                  {l.id}. {l.text}
                </span>
                <select value={(answer as Row)?.[l.id] ?? ''} onChange={(e) => set({ answer: { ...(answer as Row), [l.id]: e.target.value } })} className="h-9 flex-1 rounded-lg border border-line bg-raised px-2">
                  <option value="">—</option>
                  {right.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.id}. {r.text}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </>
      )}
      {(type === 'short' || type === 'long') && (
        <TextArea label="Model answer (shown after submission; teachers mark manually)" rows={4} value={typeof answer === 'string' ? answer : ''} onChange={(e) => set({ answer: e.target.value })} />
      )}
      {(errors.answer || errors.options) && <p className="text-sm text-danger-600">{errors.answer ?? errors.options}</p>}
    </div>
  );
}

function TestQuestions({ value, onChange, chapter }: { value: Row[]; onChange: (v: Row[]) => void; chapter?: string }) {
  const [labels, setLabels] = useState<Record<string, Row>>({});
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Row[]>([]);
  const ids = value.map((v) => idOf(v.question));

  useEffect(() => {
    const missing = ids.filter((id) => id && !labels[id]);
    if (!missing.length) return;
    Promise.all(missing.slice(0, 60).map((id) => api.get<Row>(`/admin/questions/${id}`).then((r) => r.data).catch(() => ({ _id: id, stem: '(missing)' })))).then((rows) =>
      setLabels((prev) => ({ ...prev, ...Object.fromEntries(rows.map((r) => [r._id, r])) })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join(',')]);

  useEffect(() => {
    const t = setTimeout(() => {
      api.get<Row[]>('/admin/questions', { q: q || undefined, chapter: chapter || undefined, limit: 15 }).then((r) => setResults(r.data)).catch(() => undefined);
    }, 250);
    return () => clearTimeout(t);
  }, [q, chapter]);

  const move = (i: number, d: number) => {
    const next = [...value];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x!);
    onChange(next);
  };

  const total = value.reduce((s, v) => s + Number(v.marks ?? labels[idOf(v.question)]?.marks ?? 0), 0);
  return (
    <div className="grid gap-4 rounded-xl border border-line p-4 lg:grid-cols-2">
      <div>
        <p className="mb-2 text-sm font-medium text-fg">
          In this test ({value.length}) · {total} marks
        </p>
        <ol className="space-y-2">
          {value.map((v, i) => {
            const row = labels[idOf(v.question)];
            return (
              <li key={idOf(v.question)} className="flex items-start gap-2 rounded-lg border border-line bg-raised p-2 text-sm">
                <span className="mt-1 w-5 shrink-0 text-xs text-muted">{i + 1}.</span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2">{row?.stem ?? '…'}</p>
                  <p className="text-xs text-muted">
                    {QUESTION_TYPE_LABELS[row?.type] ?? ''} · {STATUS_LABELS[row?.workflow?.status] ?? ''} · default {row?.marks ?? '?'} marks
                  </p>
                </div>
                <input type="number" min={0} placeholder="marks" value={v.marks ?? ''} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, marks: e.target.value === '' ? undefined : Number(e.target.value) } : x)))} className="h-8 w-16 rounded border border-line bg-surface px-1 text-xs" aria-label="Marks override" />
                <div className="flex flex-col">
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up" className="text-muted disabled:opacity-30">
                    <ArrowUp className="size-3.5" />
                  </button>
                  <button type="button" disabled={i === value.length - 1} onClick={() => move(i, 1)} aria-label="Move down" className="text-muted disabled:opacity-30">
                    <ArrowDown className="size-3.5" />
                  </button>
                </div>
                <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove" className="text-muted hover:text-danger-600">
                  <X className="size-4" />
                </button>
              </li>
            );
          })}
          {!value.length && <li className="text-sm text-muted">No questions yet — add from the right.</li>}
        </ol>
      </div>
      <div>
        <Input placeholder={chapter ? 'Search questions in this chapter' : 'Search the question bank'} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search questions" />
        <ul className="mt-2 max-h-80 space-y-1 overflow-y-auto">
          {results
            .filter((r) => !ids.includes(r._id))
            .map((r) => (
              <li key={r._id}>
                <button
                  type="button"
                  onClick={() => {
                    setLabels((p) => ({ ...p, [r._id]: r }));
                    onChange([...value, { question: r._id }]);
                  }}
                  className="flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-white/5"
                >
                  <Plus className="mt-0.5 size-4 shrink-0 text-brand-600" />
                  <span className="min-w-0">
                    <span className="line-clamp-2">{r.stem}</span>
                    <span className="text-xs text-muted">
                      {QUESTION_TYPE_LABELS[r.type]} · {r.marks} marks · {STATUS_LABELS[r.workflow?.status]}
                    </span>
                  </span>
                </button>
              </li>
            ))}
        </ul>
      </div>
    </div>
  );
}

function MarkdownField({ value, onChange, hint, error }: { value: string; onChange: (v: string) => void; hint?: string; error?: string }) {
  const [preview, setPreview] = useState(false);
  return (
    <div>
      <div className="mb-2 flex gap-1">
        {(['Write', 'Preview'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setPreview(t === 'Preview')} className={cn('rounded-lg px-3 py-1 text-xs font-medium', preview === (t === 'Preview') ? 'bg-raised text-fg' : 'text-muted hover:text-fg')}>
            {t}
          </button>
        ))}
      </div>
      {preview ? (
        <div className="min-h-40 rounded-xl border border-line bg-surface p-5">{value ? <Markdown source={value} /> : <p className="text-sm text-muted">Nothing to preview.</p>}</div>
      ) : (
        <TextArea rows={14} value={value} onChange={(e) => onChange(e.target.value)} hint={hint} error={error} className="font-mono" />
      )}
    </div>
  );
}

/** Renders one field from the config. */
export function FieldInput({ field, form, setForm, errors }: { field: FieldDef; form: Row; setForm: (f: Row) => void; errors: Record<string, string> }) {
  const v = form[field.name];
  const set = (x: unknown) => setForm({ ...form, [field.name]: x });
  const err = errors[field.name];
  const label = (
    <span className="mb-1.5 block text-sm font-medium text-fg">
      {field.label}
      {field.required && <span className="text-danger-600"> *</span>}
    </span>
  );

  switch (field.type) {
    case 'text':
    case 'url':
      return <Input label={field.label + (field.required ? ' *' : '')} value={v ?? ''} onChange={(e) => set(e.target.value)} hint={field.hint} error={err} type={field.type === 'url' ? 'url' : 'text'} />;
    case 'number':
      return <Input label={field.label + (field.required ? ' *' : '')} type="number" step="any" value={v ?? ''} onChange={(e) => set(e.target.value === '' ? undefined : Number(e.target.value))} hint={field.hint} error={err} />;
    case 'date':
      return <Input label={field.label} type="date" value={v ? String(v).slice(0, 10) : ''} onChange={(e) => set(e.target.value || undefined)} error={err} />;
    case 'textarea':
      return <TextArea label={field.label + (field.required ? ' *' : '')} rows={4} value={v ?? ''} onChange={(e) => set(e.target.value)} hint={field.hint} error={err} />;
    case 'markdown':
      return (
        <div>
          {label}
          <MarkdownField value={v ?? ''} onChange={set} hint={field.hint} error={err} />
        </div>
      );
    case 'boolean':
      return (
        <label className="flex items-center gap-2 pt-7 text-sm text-ink">
          <input type="checkbox" checked={Boolean(v)} onChange={(e) => set(e.target.checked)} className="size-4 accent-[var(--color-brand-500)]" /> {field.label}
        </label>
      );
    case 'select':
      return (
        <Select label={field.label + (field.required ? ' *' : '')} value={v ?? ''} onChange={(e) => set(e.target.value || undefined)} error={err}>
          <option value="">—</option>
          {field.options.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
      );
    case 'multiselect':
      return (
        <div>
          {label}
          <Chips options={field.options} value={(v as string[]) ?? []} onChange={set} />
        </div>
      );
    case 'classes':
      return (
        <div>
          {label}
          <Chips options={Array.from({ length: 12 }, (_, i) => [String(i + 1), String(i + 1)])} value={((v as number[]) ?? []).map(String)} onChange={(x) => set(x.map(Number).sort((a, b) => a - b))} />
        </div>
      );
    case 'ref':
      return (
        <div>
          {label}
          <RefSelect resource={field.resource} value={v} onChange={(id) => set(id || undefined)} label={field.display} error={err} />
        </div>
      );
    case 'refMulti':
      return (
        <div>
          {label}
          <RefMulti resource={field.resource} value={(v as unknown[]) ?? []} onChange={set} label={field.display} />
        </div>
      );
    case 'file':
      return (
        <div>
          {label}
          <FileField value={v as Row} onChange={set} />
        </div>
      );
    case 'source':
      return (
        <div>
          {label}
          <SourceField value={v as Row} onChange={set} errors={errors} />
        </div>
      );
    case 'verification':
      return (
        <div>
          {label}
          <VerificationField value={v as Row} onChange={set} />
        </div>
      );
    case 'question':
      return <QuestionEditor form={form} setForm={setForm} errors={errors} />;
    case 'testQuestions':
      return (
        <div>
          {label}
          <TestQuestions value={(v as Row[]) ?? []} onChange={set} chapter={idOf(form.chapter) || undefined} />
          {err && <p className="mt-1 text-sm text-danger-600">{err}</p>}
        </div>
      );
  }
}

/** Turns a loaded document into form state (populated refs → ids). */
export function toFormState(fields: FieldDef[], doc: Row): Row {
  const out: Row = {};
  for (const f of fields) {
    if (f.type === 'question') {
      for (const k of ['type', 'stem', 'options', 'matchOptions', 'answer']) out[k] = doc[k];
      continue;
    }
    const v = doc[f.name];
    if (f.type === 'ref') out[f.name] = v ? idOf(v) : undefined;
    else if (f.type === 'refMulti') out[f.name] = Array.isArray(v) ? v.map(idOf) : [];
    else if (f.type === 'testQuestions') out[f.name] = Array.isArray(v) ? v.map((q: Row) => ({ question: idOf(q.question), marks: q.marks, negativeMarks: q.negativeMarks })) : [];
    else if (f.type === 'source') out[f.name] = v ? { kind: v.kind, name: v.name, url: v.url ?? '', license: v.license, isSample: v.isSample } : undefined;
    else if (f.type === 'verification') out[f.name] = v ? { status: v.status, note: v.note ?? '', checkedAt: v.checkedAt } : undefined;
    else if (f.type === 'file') out[f.name] = v?.url ? { url: v.url, name: v.name, size: v.size, mime: v.mime } : undefined;
    else out[f.name] = v;
  }
  return out;
}

/** Builds the API payload: only configured fields, empty strings dropped. */
export function toPayload(fields: FieldDef[], form: Row): Row {
  const out: Row = {};
  for (const f of fields) {
    if (f.type === 'question') {
      for (const k of ['type', 'stem', 'options', 'matchOptions', 'answer']) out[k] = form[k];
      continue;
    }
    let v = form[f.name];
    if (f.type === 'select' && f.name === 'classLevel' && v !== undefined && v !== '') v = Number(v);
    if (f.type === 'verification' && v) v = { status: v.status, note: v.note || undefined };
    if (f.type === 'testQuestions' && Array.isArray(v)) v = v.map((q: Row) => ({ question: q.question, ...(q.marks !== undefined ? { marks: q.marks } : {}), ...(q.negativeMarks !== undefined ? { negativeMarks: q.negativeMarks } : {}) }));
    if (v === '' || v === undefined || v === null) {
      if (['ref', 'file', 'url', 'text', 'textarea', 'date', 'select'].includes(f.type)) out[f.name] = f.type === 'file' ? undefined : '';
      continue;
    }
    out[f.name] = v;
  }
  return out;
}

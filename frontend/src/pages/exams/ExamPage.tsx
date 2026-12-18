import { AlertTriangle, Bookmark, ChevronLeft, ChevronRight, Clock, Cloud, CloudOff, Grid3x3, Loader2, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/States';
import { QuestionView, type QuestionData } from '../../features/learning/QuestionView';
import { api, ApiRequestError } from '../../lib/api';
import { cn } from '../../lib/cn';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface ExamQuestion extends QuestionData {
  number: number;
  marks: number;
  negativeMarks: number;
}
interface Payload {
  attempt: { _id: string; status: string; startedAt: string; deadlineAt: string; responses: { question: string; value: unknown; markedForReview: boolean; savedAt: string }[] };
  test: { _id: string; title: string; instructions?: string; durationMinutes: number };
  questions: ExamQuestion[];
  serverNow: string;
}
interface Resp {
  value: unknown;
  markedForReview: boolean;
  at: number;
}

const AUTOSAVE_MS = 5000;
const answered = (v: unknown) =>
  !(v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v as object).length));

function storageKey(id: string) {
  return `lr_attempt_${id}`;
}
function readBackup(id: string): Record<string, Resp> {
  try {
    return JSON.parse(localStorage.getItem(storageKey(id)) ?? '{}');
  } catch {
    return {};
  }
}
function writeBackup(id: string, data: Record<string, Resp>) {
  try {
    localStorage.setItem(storageKey(id), JSON.stringify(data));
  } catch {
    /* storage full or unavailable — server autosave still runs */
  }
}

function formatClock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`;
}

export default function ExamPage() {
  const { attemptId = '' } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<ApiRequestError | null>(null);
  const [responses, setResponses] = useState<Record<string, Resp>>({});
  const [visited, setVisited] = useState<Set<string>>(new Set());
  const [index, setIndex] = useState(0);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [confirm, setConfirm] = useState(false);
  const [palette, setPalette] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const dirty = useRef<Set<string>>(new Set());
  const submittedRef = useRef(false);
  useDocumentMeta(data?.test.title ?? 'Exam');

  // Load (or resume) the attempt.
  useEffect(() => {
    api
      .get<Payload>(`/attempts/${attemptId}`)
      .then(({ data: d }) => {
        if (d.attempt.status !== 'in_progress') {
          navigate(`/results/${attemptId}`, { replace: true });
          return;
        }
        setOffset(new Date(d.serverNow).getTime() - Date.now());
        const server: Record<string, Resp> = {};
        for (const r of d.attempt.responses) server[r.question] = { value: r.value, markedForReview: r.markedForReview, at: new Date(r.savedAt).getTime() };
        // Answers saved on this device but not yet on the server win if newer.
        const local = readBackup(attemptId);
        for (const [q, r] of Object.entries(local)) {
          if (!server[q] || r.at > server[q]!.at) {
            server[q] = r;
            dirty.current.add(q);
          }
        }
        setResponses(server);
        setVisited(new Set([d.questions[0]?._id ?? '']));
        setData(d);
      })
      .catch((e) => setError(e instanceof ApiRequestError ? e : new ApiRequestError(0, 'ERR', 'Could not load the test.')));
  }, [attemptId, navigate]);

  // Clock tick.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const remaining = data ? new Date(data.attempt.deadlineAt).getTime() - (now + offset) : 0;

  const flush = useCallback(async () => {
    if (!dirty.current.size || submittedRef.current) return;
    const ids = [...dirty.current];
    dirty.current.clear();
    setSaveState('saving');
    try {
      await api.patch(`/attempts/${attemptId}/responses`, {
        responses: ids.map((q) => ({ question: q, value: responses[q]?.value ?? null, markedForReview: responses[q]?.markedForReview ?? false })),
      });
      setSaveState('saved');
    } catch (e) {
      ids.forEach((q) => dirty.current.add(q));
      if (e instanceof ApiRequestError && e.status === 409) {
        submittedRef.current = true;
        navigate(`/results/${attemptId}`, { replace: true });
        return;
      }
      setSaveState('offline');
    }
  }, [attemptId, responses, navigate]);

  // Periodic autosave.
  useEffect(() => {
    const t = setInterval(flush, AUTOSAVE_MS);
    return () => clearInterval(t);
  }, [flush]);

  // Warn before leaving mid-exam.
  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => {
      if (!submittedRef.current) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', onBefore);
    return () => window.removeEventListener('beforeunload', onBefore);
  }, []);

  const submit = useCallback(async () => {
    if (!data || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    try {
      await api.post(`/tests/${data.test._id}/submit`, {
        attemptId,
        responses: Object.entries(responses).map(([q, r]) => ({ question: q, value: r.value ?? null, markedForReview: r.markedForReview })),
      });
      try {
        localStorage.removeItem(storageKey(attemptId));
      } catch {
        /* ignore */
      }
      navigate(`/results/${attemptId}`, { replace: true });
    } catch (e) {
      submittedRef.current = false;
      setSubmitting(false);
      setSaveState('offline');
      alert(e instanceof ApiRequestError ? e.message : 'Could not submit. Check your connection and try again — your answers are saved on this device.');
    }
  }, [data, attemptId, responses, navigate]);

  // Auto-submit when time runs out.
  useEffect(() => {
    if (data && remaining <= 0 && !submittedRef.current) void submit();
  }, [remaining, data, submit]);

  const q = data?.questions[index];
  const update = (patch: Partial<Resp>) => {
    if (!q) return;
    setResponses((prev) => {
      const next = { ...prev, [q._id]: { value: prev[q._id]?.value ?? null, markedForReview: prev[q._id]?.markedForReview ?? false, ...patch, at: Date.now() } };
      writeBackup(attemptId, next);
      return next;
    });
    dirty.current.add(q._id);
  };

  const go = (i: number) => {
    if (!data) return;
    const n = Math.max(0, Math.min(data.questions.length - 1, i));
    setIndex(n);
    setVisited((v) => new Set(v).add(data.questions[n]!._id));
    setPalette(false);
    void flush();
    window.scrollTo({ top: 0 });
  };

  const counts = useMemo(() => {
    const qs = data?.questions ?? [];
    let ans = 0;
    let marked = 0;
    for (const x of qs) {
      if (answered(responses[x._id]?.value)) ans++;
      if (responses[x._id]?.markedForReview) marked++;
    }
    return { answered: ans, marked, unanswered: qs.length - ans, notVisited: qs.filter((x) => !visited.has(x._id)).length };
  }, [data, responses, visited]);

  if (error) return <div className="mx-auto max-w-xl p-8"><ErrorState message={error.message} /></div>;
  if (!data || !q) return <div className="mx-auto max-w-4xl space-y-4 p-8"><Skeleton className="h-12" /><Skeleton className="h-80" /></div>;

  const low = remaining < 60_000;
  const r = responses[q._id];

  const Palette = (
    <div>
      <div className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-5">
        {data.questions.map((x, i) => {
          const rr = responses[x._id];
          const isAns = answered(rr?.value);
          const cls = rr?.markedForReview
            ? 'border-brand-500 bg-brand-50 text-brand-700'
            : isAns
              ? 'border-leaf-500 bg-leaf-50 text-leaf-700'
              : visited.has(x._id)
                ? 'border-danger-600/60 text-danger-600'
                : 'border-line text-muted';
          return (
            <button
              key={x._id}
              onClick={() => go(i)}
              aria-label={`Question ${i + 1}${isAns ? ', answered' : ''}${rr?.markedForReview ? ', marked for review' : ''}`}
              aria-current={i === index}
              className={cn('relative grid h-10 place-items-center rounded-lg border text-sm font-medium', cls, i === index && 'ring-2 ring-fg ring-offset-2 ring-offset-surface')}
            >
              {i + 1}
              {rr?.markedForReview && isAns && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-leaf-500" />}
            </button>
          );
        })}
      </div>
      <ul className="mt-5 space-y-1.5 text-xs text-muted">
        <li className="flex items-center gap-2"><span className="size-3 rounded border border-leaf-500 bg-leaf-50" /> Answered ({counts.answered})</li>
        <li className="flex items-center gap-2"><span className="size-3 rounded border border-brand-500 bg-brand-50" /> Marked for review ({counts.marked})</li>
        <li className="flex items-center gap-2"><span className="size-3 rounded border border-danger-600/60" /> Visited, not answered</li>
        <li className="flex items-center gap-2"><span className="size-3 rounded border border-line" /> Not visited ({counts.notVisited})</li>
      </ul>
    </div>
  );

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur">
        <div className="flex h-14 w-full items-center gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
          <p className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{data.test.title}</p>
          <span className="hidden items-center gap-1.5 text-xs text-muted sm:flex" aria-live="polite">
            {saveState === 'saving' ? <Loader2 className="size-3.5 animate-spin" /> : saveState === 'saved' ? <Cloud className="size-3.5" /> : <CloudOff className="size-3.5 text-warn-600" />}
            {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : 'Offline — saved on this device'}
          </span>
          <span
            role="timer"
            aria-label={`Time remaining ${formatClock(remaining)}`}
            className={cn('inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-sm tabular-nums', low ? 'border-danger-600 bg-danger-50 text-danger-600' : 'border-line text-fg')}
          >
            <Clock className="size-4" /> {formatClock(remaining)}
          </span>
          <Button size="sm" onClick={() => setConfirm(true)} disabled={submitting}>
            Submit
          </Button>
        </div>
      </header>

      <div className="grid w-full gap-6 px-3 py-5 sm:px-6 sm:py-6 lg:grid-cols-[1fr_300px] lg:px-8 xl:grid-cols-[1fr_340px]">
        <section aria-label={`Question ${index + 1} of ${data.questions.length}`} className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-fg">
              Question {index + 1} <span className="font-normal text-muted">of {data.questions.length}</span>
            </p>
            <p className="text-xs text-muted">
              +{q.marks} mark{q.marks === 1 ? '' : 's'}
              {q.negativeMarks ? ` · −${q.negativeMarks} if wrong` : ''}
            </p>
          </div>
          <div className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-7">
            <QuestionView question={q} value={r?.value ?? null} onChange={(v) => update({ value: v })} large />
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => go(index - 1)} disabled={index === 0}>
              <ChevronLeft className="size-4" /> Previous
            </Button>
            <Button variant="secondary" size="sm" onClick={() => update({ markedForReview: !r?.markedForReview })} aria-pressed={Boolean(r?.markedForReview)}>
              <Bookmark className={cn('size-4', r?.markedForReview && 'fill-current text-brand-600')} /> {r?.markedForReview ? 'Unmark review' : 'Mark for review'}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => update({ value: null })} disabled={!answered(r?.value)}>
              <RotateCcw className="size-4" /> Clear response
            </Button>
            <Button size="sm" className="ml-auto" onClick={() => (index < data.questions.length - 1 ? go(index + 1) : (void flush(), setConfirm(true)))}>
              {index < data.questions.length - 1 ? (
                <>
                  Save &amp; next <ChevronRight className="size-4" />
                </>
              ) : (
                'Save & finish'
              )}
            </Button>
          </div>

          <Button variant="secondary" size="sm" className="mt-6 lg:hidden" onClick={() => setPalette(true)}>
            <Grid3x3 className="size-4" /> All questions
          </Button>
        </section>

        <aside className="hidden lg:block">
          <div className="sticky top-20 rounded-[var(--radius-card)] border border-line bg-surface p-4">
            <h2 className="mb-3 text-sm font-semibold">Questions</h2>
            {Palette}
          </div>
        </aside>
      </div>

      <Modal open={palette} onClose={() => setPalette(false)} title="All questions">
        {Palette}
      </Modal>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Submit test?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Keep working
            </Button>
            <Button onClick={submit} disabled={submitting}>
              {submitting ? 'Submitting…' : 'Submit test'}
            </Button>
          </>
        }
      >
        <dl className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-leaf-50 p-3">
            <dt className="text-xs text-leaf-700">Answered</dt>
            <dd className="text-xl font-semibold text-fg">{counts.answered}</dd>
          </div>
          <div className="rounded-xl bg-white/5 p-3">
            <dt className="text-xs text-muted">Unanswered</dt>
            <dd className="text-xl font-semibold text-fg">{counts.unanswered}</dd>
          </div>
          <div className="rounded-xl bg-brand-50 p-3">
            <dt className="text-xs text-brand-700">For review</dt>
            <dd className="text-xl font-semibold text-fg">{counts.marked}</dd>
          </div>
        </dl>
        {counts.unanswered > 0 && (
          <p className="mt-4 flex gap-2 text-sm text-warn-600">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> You still have unanswered questions.
          </p>
        )}
        <p className="mt-3 text-sm text-muted">After submitting you can’t change your answers.</p>
      </Modal>
    </div>
  );
}
